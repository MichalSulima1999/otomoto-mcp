/**
 * Shared in-memory test harness.
 *
 * Builds a full service graph backed by a temporary SQLite file and the real
 * `OtomotoHttpClient` wired to a deterministic fake `fetch`. Rate limiting is
 * disabled so suites stay fast and deterministic, while the client's real status
 * handling (403/429 blocking, 5xx retry semantics, timeouts) is exercised.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AppConfig } from "../../src/config/config.js";
import { DEFAULT_CONFIG } from "../../src/config/config.js";
import { Logger } from "../../src/utils/logger.js";
import { Database } from "../../src/storage/database.js";
import { CacheRepository } from "../../src/storage/cache-repository.js";
import { ListingsRepository } from "../../src/storage/listings-repository.js";
import { OtomotoHttpClient } from "../../src/otomoto/client.js";
import { UrlBuilder } from "../../src/otomoto/url-builder.js";
import { SearchService } from "../../src/services/search-service.js";
import { ListingService } from "../../src/services/listing-service.js";
import { ComparisonService } from "../../src/services/comparison-service.js";
import { StatisticsService } from "../../src/services/statistics-service.js";
import { ListingHistoryService } from "../../src/services/listing-history-service.js";
import { MarketPositionService } from "../../src/services/market-position-service.js";
import { EnrichmentService } from "../../src/services/enrichment-service.js";
import { ModelInsightsService } from "../../src/services/model-insights-service.js";
import { RecommendationService } from "../../src/services/recommendation-service.js";
import type { FakeRoute } from "../mocks/fake-http-client.js";

export interface Harness {
  config: AppConfig;
  logger: Logger;
  db: Database;
  cache: CacheRepository;
  listings: ListingsRepository;
  requests: string[];
  urlBuilder: UrlBuilder;
  search: SearchService;
  details: ListingService;
  comparison: ComparisonService;
  statistics: StatisticsService;
  history: ListingHistoryService;
  marketPosition: MarketPositionService;
  enrichment: EnrichmentService;
  insights: ModelInsightsService;
  recommendations: RecommendationService;
  dispose: () => void;
}

function makeFetch(routes: FakeRoute[], requests: string[]): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    requests.push(url);
    for (const route of routes) {
      if (!url.includes(route.match)) continue;
      return new Response(route.body ?? "", {
        status: route.status ?? 200,
        headers: {
          "content-type": "text/html; charset=utf-8",
          ...(route.headers ?? {}),
        },
      });
    }
    return new Response("not found", { status: 404 });
  }) as unknown as typeof fetch;
}

export function createHarness(routes: FakeRoute[]): Harness {
  const dir = mkdtempSync(join(tmpdir(), "otomoto-mcp-test-"));
  const config: AppConfig = {
    ...DEFAULT_CONFIG,
    dbPath: join(dir, "test.db"),
    minRequestIntervalMs: 0,
    requestJitterMs: 0,
    maxConcurrentRequests: 5,
    maxRetries: 0,
    cacheTtlSearchMs: 60_000,
    cacheTtlDetailsMs: 60_000,
    cacheTtlStatsMs: 60_000,
    logLevel: "ERROR",
  };

  const logger = new Logger("ERROR", () => undefined).child("test");
  const db = new Database(config);
  db.prepare("SELECT 1").get();
  const cache = new CacheRepository(db);
  const listings = new ListingsRepository(db);
  const requests: string[] = [];
  const http = new OtomotoHttpClient(
    config,
    logger.child("http"),
    makeFetch(routes, requests),
  );
  const urlBuilder = new UrlBuilder({ baseUrl: config.sourceBaseUrl });

  const search = new SearchService({
    config,
    logger: logger.child("search"),
    http,
    urlBuilder,
    cache,
    listings,
  });
  const details = new ListingService({
    config,
    logger: logger.child("details"),
    http,
    urlBuilder,
    cache,
    listings,
  });
  const comparison = new ComparisonService({
    config,
    logger: logger.child("compare"),
    http,
    urlBuilder,
    cache,
    listings,
  });
  const statistics = new StatisticsService({
    config,
    logger: logger.child("stats"),
    searchService: search,
    cache,
    listings,
  });
  const history = new ListingHistoryService({
    listings,
    logger: logger.child("history"),
  });
  const marketPosition = new MarketPositionService({
    config,
    logger: logger.child("market-position"),
    search,
    details,
    listings,
    cache,
  });
  const enrichment = new EnrichmentService({
    logger: logger.child("enrichment"),
    details,
  });
  const insights = new ModelInsightsService({
    logger: logger.child("model-insights"),
  });
  const recommendations = new RecommendationService({
    logger: logger.child("recommendations"),
    search,
    details,
    insights,
  });

  return {
    config,
    logger: logger as unknown as Logger,
    db,
    cache,
    listings,
    requests,
    urlBuilder,
    search,
    details,
    comparison,
    statistics,
    history,
    marketPosition,
    enrichment,
    insights,
    recommendations,
    dispose: () => {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
