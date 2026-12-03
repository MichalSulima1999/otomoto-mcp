/**
 * MCP server construction and tool registration.
 *
 * Every tool returns both `content` (human-readable summary) and `structuredContent`
 * (machine-readable JSON), so OpenCode agents can consume either.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { AppConfig } from "../config/config.js";
import { getLogger } from "../utils/logger.js";
import type { ScopedLogger } from "../utils/logger.js";
import {
  AppError,
  InternalError,
  ResponseTooLargeError,
} from "../errors/application-errors.js";
import { OtomotoHttpClient } from "../otomoto/client.js";
import { UrlBuilder } from "../otomoto/url-builder.js";
import { Database } from "../storage/database.js";
import { CacheRepository } from "../storage/cache-repository.js";
import { ListingsRepository } from "../storage/listings-repository.js";
import { SearchService } from "../services/search-service.js";
import { ListingService } from "../services/listing-service.js";
import { ComparisonService } from "../services/comparison-service.js";
import { StatisticsService } from "../services/statistics-service.js";
import { ListingHistoryService } from "../services/listing-history-service.js";
import { MarketPositionService } from "../services/market-position-service.js";
import { EnrichmentService } from "../services/enrichment-service.js";
import { ModelInsightsService } from "../services/model-insights-service.js";
import { RecommendationService } from "../services/recommendation-service.js";
import {
  compareOffersInputSchema,
  enrichOffersInputSchema,
  enrichOffersOutputSchema,
  getListingStatsInputSchema,
  getMarketPositionInputSchema,
  getMarketPositionOutputSchema,
  getModelInsightsInputSchema,
  getModelInsightsOutputSchema,
  getOfferDetailsInputSchema,
  getPriceHistoryInputSchema,
  getPriceHistoryOutputSchema,
  getSearchUrlInputSchema,
  recommendCarsInputSchema,
  recommendCarsOutputSchema,
  searchOffersInputSchema,
  type CompareOffersInput,
  type EnrichOffersInput,
  type GetListingStatsInput,
  type GetMarketPositionInput,
  type GetModelInsightsInput,
  type GetOfferDetailsInput,
  type GetPriceHistoryInput,
  type GetSearchUrlInput,
  type RecommendCarsInput,
  type SearchOffersInput,
} from "./schemas.js";
import type { CarListing, SearchFilters } from "../otomoto/types.js";

export interface ServerContext {
  config: AppConfig;
  logger: ScopedLogger;
  db: Database;
  cache: CacheRepository;
  listings: ListingsRepository;
  search: SearchService;
  details: ListingService;
  comparison: ComparisonService;
  statistics: StatisticsService;
  history: ListingHistoryService;
  marketPosition: MarketPositionService;
  enrichment: EnrichmentService;
  insights: ModelInsightsService;
  recommendations: RecommendationService;
  urlBuilder: UrlBuilder;
}

export function createContext(
  config: AppConfig,
  logger: ScopedLogger = getLogger().child("otomoto"),
): ServerContext {
  const db = new Database(config);
  // Force connection + migrations at startup so failures surface immediately.
  db.prepare("SELECT 1").get();
  const cache = new CacheRepository(db);
  const listings = new ListingsRepository(db);
  const http = new OtomotoHttpClient(config, logger.child("http"));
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
    logger,
    db,
    cache,
    listings,
    search,
    details,
    comparison,
    statistics,
    history,
    marketPosition,
    enrichment,
    insights,
    recommendations,
    urlBuilder,
  };
}

/** The filter fields shared by every search-like tool. */
type SearchFilterFields = Omit<GetSearchUrlInput, "page" | "pageSize">;

function toSearchUrlFilters(input: SearchFilterFields): SearchFilters {
  return {
    query: input.query,
    make: input.make,
    model: input.model,
    generation: input.generation,
    priceMin: input.priceMin,
    priceMax: input.priceMax,
    yearMin: input.yearMin,
    yearMax: input.yearMax,
    mileageMax: input.mileageMax,
    fuelType: input.fuelType,
    bodyType: input.bodyType,
    transmission: input.transmission,
    gearbox: input.gearbox,
    condition: input.condition,
    powerMin: input.powerMin,
    powerMax: input.powerMax,
    engineCapacityMin: input.engineCapacityMin,
    engineCapacityMax: input.engineCapacityMax,
    country: input.country,
    voivodeship: input.voivodeship,
    city: input.city,
    citySlug: input.citySlug,
    radiusKm: input.radiusKm,
    sellerType: input.sellerType,
    sortBy: input.sortBy,
    sortOrder: input.sortOrder,
  };
}

function toSearchFilters(input: SearchOffersInput): SearchFilters {
  return {
    ...toSearchUrlFilters(input),
    page: input.page,
    pageSize: input.pageSize,
    forceRefresh: input.forceRefresh,
  };
}

/**
 * Hard cap on the size of one structured tool response. A response above the
 * limit is replaced by a structured error instead of being truncated, so the
 * caller never receives a half-parsed payload.
 */
const DEFAULT_MAX_RESPONSE_BYTES = 2_000_000;

function ok(
  structured: Record<string, unknown>,
  summary: string,
  operation: string,
  maxBytes = DEFAULT_MAX_RESPONSE_BYTES,
): CallToolResult {
  const serialized = JSON.stringify(structured);
  const bytes = Buffer.byteLength(serialized, "utf8");
  if (bytes > maxBytes) {
    return fail(
      new ResponseTooLargeError(
        `The response exceeds the ${maxBytes}-byte limit (${bytes} bytes). Narrow the request.`,
        { bytes, limit: maxBytes },
      ),
      operation,
    );
  }
  return {
    content: [{ type: "text", text: summary }],
    structuredContent: structured,
    isError: false,
  };
}

function fail(error: unknown, operation: string): CallToolResult {
  if (error instanceof AppError) {
    const structured = {
      // The details are spread first: a detail key must never overwrite the
      // canonical code, message or retryable flag.
      ...error.details,
      ok: false,
      operation,
      source: "Otomoto",
      code: error.code,
      message: error.message,
      retryable: error.details.retryable ?? false,
    };
    return {
      content: [
        { type: "text", text: `${operation} failed: ${error.message}` },
      ],
      structuredContent: structured,
      isError: true,
    };
  }

  const message = error instanceof Error ? error.message : String(error);
  return {
    content: [{ type: "text", text: `${operation} failed: ${message}` }],
    structuredContent: {
      ok: false,
      operation,
      source: "Otomoto",
      code: "INTERNAL",
      message,
      retryable: false,
    },
    isError: true,
  };
}

/**
 * The public MCP tool catalogue. Kept in one place so diagnostics and
 * documentation cannot drift from the registered tools.
 */
export const TOOL_NAMES = [
  "search_offers",
  "get_offer_details",
  "compare_offers",
  "get_search_url",
  "get_listing_stats",
  "get_price_history",
  "get_market_position",
  "enrich_offers",
  "get_model_insights",
  "recommend_cars",
] as const;

export function buildServer(ctx: ServerContext): McpServer {
  const server = new McpServer({
    name: "otomoto-mcp",
    version: "1.0.0",
  });

  server.registerTool(
    "search_offers",
    {
      title: "Search Otomoto offers",
      description:
        "Search publicly listed cars on Otomoto.pl. Returns normalised listings with prices in PLN, mileage in km, " +
        "engine capacity in cm3 and power in HP. Filters that Otomoto exposes publicly are applied server-side; " +
        "city/radius, virtual pagination, sellerType and free-text query are supported. Local filters are reported.",
      inputSchema: searchOffersInputSchema.shape,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (args: SearchOffersInput) => {
      try {
        const result = await ctx.search.search(toSearchFilters(args));
        return ok(
          {
            ok: true,
            listings: result.listings,
            pagination: result.pagination,
            url: result.url,
            sourceUrls: result.sourceUrls,
            appliedFilters: result.appliedFilters,
            requestedFilters: result.requestedFilters,
            sourceAppliedFilters: result.sourceAppliedFilters,
            postFilters: result.postFilters,
            sourceTotalCount: result.sourceTotalCount,
            partial: result.partial,
            warnings: result.warnings,
            retrievedAt: result.retrievedAt,
            cached: result.cached,
            cacheAgeMs: result.cacheAgeMs,
          },
          formatSearchSummary(result),
          "search_offers",
          ctx.config.maxResponseBytes,
        );
      } catch (error) {
        return fail(error, "search_offers");
      }
    },
  );

  server.registerTool(
    "get_offer_details",
    {
      title: "Get Otomoto offer details",
      description:
        "Fetch and normalise a single public Otomoto listing by its URL. Returns full specifications, description, " +
        "image URLs, equipment and public seller information. Never invents VINs, generations or missing fields.",
      inputSchema: getOfferDetailsInputSchema.shape,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (args: GetOfferDetailsInput) => {
      try {
        const result = await ctx.details.getDetails(
          args.url,
          args.forceRefresh ?? false,
        );
        return ok(
          {
            ok: true,
            listing: result.listing,
            cached: result.cached,
            cacheAgeMs: result.cacheAgeMs,
            warnings: result.warnings,
          },
          formatDetailsSummary(result.listing, result.cached),
          "get_offer_details",
          ctx.config.maxResponseBytes,
        );
      } catch (error) {
        return fail(error, "get_offer_details");
      }
    },
  );

  server.registerTool(
    "compare_offers",
    {
      title: "Compare Otomoto offers",
      description:
        "Retrieve 2-10 Otomoto listings and produce a table-friendly comparison of price, year, mileage, engine, " +
        "power, transmission, fuel, body type, location, equipment and seller type. Missing data is reported, " +
        "never fabricated, and no scores are invented.",
      inputSchema: compareOffersInputSchema.shape,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (args: CompareOffersInput) => {
      try {
        const result = await ctx.comparison.compare(
          args.urls,
          args.forceRefresh ?? false,
        );
        return ok(
          {
            ok: true,
            listings: result.listings,
            fields: result.fields,
            missingData: result.missingData,
            retrievedAt: result.retrievedAt,
          },
          formatComparisonSummary(result),
          "compare_offers",
          ctx.config.maxResponseBytes,
        );
      } catch (error) {
        return fail(error, "compare_offers");
      }
    },
  );

  server.registerTool(
    "get_search_url",
    {
      title: "Build an Otomoto search URL",
      description:
        "Convert the same filters used by search_offers into a valid public Otomoto search URL, together with a " +
        "readable summary of applied and locally post-filtered criteria. Performs no network request.",
      inputSchema: getSearchUrlInputSchema.shape,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (input: GetSearchUrlInput) => {
      try {
        const filters = toSearchUrlFilters(input);
        const built = ctx.urlBuilder.buildVirtualUrls(filters);
        const first = built[0];
        if (!first) {
          throw new Error("Could not construct an Otomoto search URL.");
        }
        const urls = built.map((entry) => entry.url);
        return ok(
          {
            ok: true,
            url: first.url,
            urls,
            sourcePages: built.map((entry) => entry.sourcePage),
            appliedFilters: first.applied,
            postFilters: first.postFiltered,
          },
          `Search URL${urls.length > 1 ? `s (${urls.length} source pages)` : ""}: ${urls.join(", ")}\nApplied filters: ${
            first.applied.length > 0
              ? first.applied.map((f) => `${f.name}=${f.value}`).join(", ")
              : "none"
          }${first.postFiltered.length > 0 ? `\nPost-filtered locally: ${first.postFiltered.map((f) => f.name).join(", ")}` : ""}`,
          "get_search_url",
          ctx.config.maxResponseBytes,
        );
      } catch (error) {
        return fail(error, "get_search_url");
      }
    },
  );

  server.registerTool(
    "get_listing_stats",
    {
      title: "Get listing statistics for an observed sample",
      description:
        "Retrieve listings for a make/model/year range and compute descriptive statistics (min, max, median, " +
        "average price, median mileage, average price per year). Results describe the observed sample only and " +
        "must not be read as the whole Polish market.",
      inputSchema: getListingStatsInputSchema.shape,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (input: GetListingStatsInput) => {
      try {
        const filters: SearchFilters = {
          make: input.make,
          model: input.model,
          yearMin: input.yearMin,
          yearMax: input.yearMax,
          priceMin: input.priceMin,
          priceMax: input.priceMax,
          mileageMax: input.mileageMax,
          fuelType: input.fuelType,
          bodyType: input.bodyType,
          transmission: input.transmission,
          gearbox: input.gearbox,
          condition: input.condition,
          powerMin: input.powerMin,
          powerMax: input.powerMax,
          engineCapacityMin: input.engineCapacityMin,
          engineCapacityMax: input.engineCapacityMax,
          country: input.country,
          voivodeship: input.voivodeship,
          city: input.city,
          citySlug: input.citySlug,
          radiusKm: input.radiusKm,
          sellerType: input.sellerType,
          forceRefresh: input.forceRefresh,
        };
        const stats = await ctx.statistics.compute(
          filters,
          input.maxListings ?? 50,
        );
        return ok(
          { ok: true, stats },
          formatStatsSummary(stats),
          "get_listing_stats",
          ctx.config.maxResponseBytes,
        );
      } catch (error) {
        return fail(error, "get_listing_stats");
      }
    },
  );

  server.registerTool(
    "get_price_history",
    {
      title: "Get observed price history for an offer",
      description:
        "Return the lifecycle this server observed for one Otomoto listing: creation, price changes, detail changes, " +
        "removal and relisting. Event timestamps are server-side observation times and cover only listings this " +
        "server has fetched before.",
      inputSchema: getPriceHistoryInputSchema.shape,
      outputSchema: getPriceHistoryOutputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (args: GetPriceHistoryInput) => {
      try {
        const result = ctx.history.getHistory(args.url);
        return ok(
          {
            ok: true,
            url: result.url,
            known: result.known,
            status: result.status,
            currentPrice: result.currentPrice,
            currency: result.currency,
            firstSeenAt: result.firstSeenAt,
            lastSeenAt: result.lastSeenAt,
            priceChanges: result.priceChanges,
            events: result.events,
            note: result.note,
          },
          formatHistorySummary(result),
          "get_price_history",
          ctx.config.maxResponseBytes,
        );
      } catch (error) {
        return fail(error, "get_price_history");
      }
    },
  );

  server.registerTool(
    "get_market_position",
    {
      title: "Place an offer inside a comparable cohort",
      description:
        "Compare one Otomoto listing with a cohort of comparable offers (same make and model, nearby years, mileage " +
        "band, fuel, gearbox and body) and report the price percentile, median and quartiles. The result describes the " +
        "observed sample only, reports the cohort definition and warns when the sample is small.",
      inputSchema: getMarketPositionInputSchema.shape,
      outputSchema: getMarketPositionOutputSchema,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (args: GetMarketPositionInput) => {
      try {
        const result = await ctx.marketPosition.compute(
          args.url,
          args.forceRefresh ?? false,
        );
        return ok(
          {
            ok: true,
            listing: result.listing,
            cohort: result.cohort,
            price: result.price,
            confidence: result.confidence,
            warnings: result.warnings,
            retrievedAt: result.retrievedAt,
          },
          formatMarketPositionSummary(result),
          "get_market_position",
          ctx.config.maxResponseBytes,
        );
      } catch (error) {
        return fail(error, "get_market_position");
      }
    },
  );

  server.registerTool(
    "enrich_offers",
    {
      title: "Enrich a shortlist of offers",
      description:
        "Resolve 2-10 Otomoto listings in one call and return the full detail data for each: specifications, " +
        "equipment, photos, seller information and published damage flags. One failing URL does not fail the " +
        "batch — it returns a structured error for that URL.",
      inputSchema: enrichOffersInputSchema.shape,
      outputSchema: enrichOffersOutputSchema,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (args: EnrichOffersInput) => {
      try {
        const result = await ctx.enrichment.enrich(
          args.urls,
          args.forceRefresh ?? false,
        );
        return ok(
          {
            ok: true,
            results: result.results,
            succeeded: result.succeeded,
            failed: result.failed,
            budget: result.budget,
            warnings: result.warnings,
            retrievedAt: result.retrievedAt,
          },
          formatEnrichmentSummary(result),
          "enrich_offers",
          ctx.config.maxResponseBytes,
        );
      } catch (error) {
        return fail(error, "enrich_offers");
      }
    },
  );

  server.registerTool(
    "get_model_insights",
    {
      title: "Get cited insights about a model",
      description:
        "Return dated, cited knowledge about a make/model from the curated, offline corpus: reliability, typical " +
        "faults, running costs and owner sentiment, each with its source, publisher and date. Community entries are " +
        "opinions about a generation, never a statement about the condition of one listing. No score is produced.",
      inputSchema: getModelInsightsInputSchema.shape,
      outputSchema: getModelInsightsOutputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (args: GetModelInsightsInput) => {
      try {
        const result = ctx.insights.query({
          make: args.make,
          model: args.model,
          ...(args.generation !== undefined
            ? { generation: args.generation }
            : {}),
          ...(args.engine !== undefined ? { engine: args.engine } : {}),
        });
        return ok(
          {
            ok: true,
            query: result.query,
            matched: result.matched,
            insights: result.insights,
            sources: result.sources,
            coverage: result.coverage,
            note: result.note,
            warnings: result.warnings,
          },
          formatInsightsSummary(result),
          "get_model_insights",
          ctx.config.maxResponseBytes,
        );
      } catch (error) {
        return fail(error, "get_model_insights");
      }
    },
  );

  server.registerTool(
    "recommend_cars",
    {
      title: "Recommend offers with transparent reasons",
      description:
        "Search the market with the given filters and return a shortlist of offers. Every ranking is transparent: " +
        "each criterion reports its own value, weight and source, and the applied weights are echoed back. Model " +
        "risks come from the cited knowledge base and are labelled as opinions about a generation. The tool never " +
        "calls a car safe, problem-free or the best option.",
      inputSchema: recommendCarsInputSchema.shape,
      outputSchema: recommendCarsOutputSchema,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (args: RecommendCarsInput) => {
      try {
        const result = await ctx.recommendations.recommend(
          args.filters === undefined ? {} : toSearchUrlFilters(args.filters),
          args.preferences ?? {},
          args.forceRefresh ?? false,
        );
        return ok(
          {
            ok: true,
            recommendations: result.recommendations,
            cohort: result.cohort,
            preferences: result.preferences,
            weights: result.weights,
            skipped: result.skipped,
            budget: result.budget,
            warnings: result.warnings,
            retrievedAt: result.retrievedAt,
          },
          formatRecommendationsSummary(result),
          "recommend_cars",
          ctx.config.maxResponseBytes,
        );
      } catch (error) {
        return fail(error, "recommend_cars");
      }
    },
  );

  registerHealthResource(server, ctx);

  return server;
}

/** Reports the corpus directory relative to the project root when possible. */
function relativeCorpusDirectory(directory: string): string {
  const normalised = directory.replace(/\\/g, "/");
  const marker = "/data/model-insights";
  const index = normalised.lastIndexOf(marker);
  if (index === -1) return directory;
  return normalised.slice(index + 1);
}

/** Exposes server state, cache size and configured limits as a resource. */
function registerHealthResource(server: McpServer, ctx: ServerContext): void {
  server.registerResource(
    "health",
    "otomoto://health",
    {
      title: "Otomoto MCP server health",
      description:
        "Server version, observed listing count, cache size, knowledge-base state and the configured source limits.",
      mimeType: "application/json",
    },
    async (uri) => {
      const lastObservation = ctx.listings.lastObservationAt();
      const corpus = ctx.insights.status();
      const payload = {
        status: "ok",
        server: { name: "otomoto-mcp", version: "1.0.0" },
        source: { baseUrl: ctx.config.sourceBaseUrl },
        database: {
          listings: ctx.listings.count(),
          lastObservationAt:
            lastObservation === null
              ? null
              : new Date(lastObservation).toISOString(),
        },
        cache: { entries: ctx.cache.count() },
        knowledge: {
          // The corpus location is reported relative to the project root, so
          // the resource does not leak the absolute filesystem layout.
          directory: relativeCorpusDirectory(corpus.directory),
          records: corpus.records.length,
          loadErrors: corpus.errors.length,
          loadedAt: corpus.loadedAt,
        },
        limits: {
          timeoutMs: ctx.config.timeoutMs,
          minRequestIntervalMs: ctx.config.minRequestIntervalMs,
          requestJitterMs: ctx.config.requestJitterMs,
          maxConcurrentRequests: ctx.config.maxConcurrentRequests,
          maxRetries: ctx.config.maxRetries,
          maxListingsPerRequest: ctx.config.maxListingsPerRequest,
          maxResponseBytes: ctx.config.maxResponseBytes,
          cacheTtlSearchMs: ctx.config.cacheTtlSearchMs,
          cacheTtlDetailsMs: ctx.config.cacheTtlDetailsMs,
          cacheTtlStatsMs: ctx.config.cacheTtlStatsMs,
        },
      };
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(payload, null, 2),
          },
        ],
      };
    },
  );
}

function formatSearchSummary(result: {
  listings: unknown[];
  pagination: unknown;
  sourceTotalCount: number | null;
  postFilters: Array<{ name: string }>;
  cached: boolean;
  url: string;
}): string {
  const lines: string[] = [];
  lines.push(
    `Found ${result.listings.length} listing(s)${result.cached ? " (from cache)" : ""}.`,
  );
  if (result.sourceTotalCount !== null)
    lines.push(`Source reports ${result.sourceTotalCount} total matches.`);
  lines.push(`URL: ${result.url}`);
  if (result.postFilters.length > 0) {
    lines.push(
      `Locally post-filtered: ${result.postFilters.map((f) => f.name).join(", ")}`,
    );
  }
  return lines.join("\n");
}

function formatDetailsSummary(listing: CarListing, cached: boolean): string {
  const parts: string[] = [];
  parts.push(
    `${String(listing.title ?? "Listing")}${cached ? " (from cache)" : ""}`,
  );
  if (listing.price !== undefined) {
    parts.push(
      `Price: ${Number(listing.price).toLocaleString("pl-PL")} ${String(listing.currency ?? "PLN")}`,
    );
  }
  const facts = [
    "year",
    "mileage",
    "engineCapacity",
    "powerHp",
    "fuelType",
    "transmission",
    "gearbox",
    "bodyType",
    "condition",
    "country",
  ] as const;
  const factText = facts
    .map((key) => {
      const value = listing[key];
      if (value === undefined) return null;
      if (key === "mileage")
        return `${Number(value).toLocaleString("pl-PL")} km`;
      if (key === "engineCapacity") return `${value} cm3`;
      if (key === "powerHp") return `${value} HP`;
      return `${key}: ${String(value)}`;
    })
    .filter((v): v is string => v !== null);
  if (factText.length > 0) parts.push(factText.join(" | "));
  if (listing.url) parts.push(String(listing.url));
  return parts.join("\n");
}

function formatComparisonSummary(result: {
  listings: Array<{ url: string; title?: string }>;
  missingData: Array<{ url: string; fields: string[] }>;
}): string {
  const lines: string[] = [`Comparing ${result.listings.length} offers.`];
  for (const listing of result.listings) {
    lines.push(`- ${listing.title ?? listing.url}`);
  }
  if (result.missingData.length > 0) {
    lines.push("Missing data:");
    for (const entry of result.missingData) {
      lines.push(`- ${entry.url}: ${entry.fields.join(", ")}`);
    }
  }
  return lines.join("\n");
}

function formatStatsSummary(stats: {
  sampleSize: number;
  sourceTotalCount: number | null;
  medianPrice: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  sampleTooSmall: boolean;
  note: string;
}): string {
  const pln = (value: number | null): string =>
    value === null ? "n/a" : `${Math.round(value).toLocaleString("pl-PL")} PLN`;
  return [
    `Observed sample: ${stats.sampleSize} listing(s)${stats.sourceTotalCount !== null ? ` of ${stats.sourceTotalCount} reported` : ""}.`,
    `Price min / median / max: ${pln(stats.minPrice)} / ${pln(stats.medianPrice)} / ${pln(stats.maxPrice)}`,
    stats.note,
    stats.sampleTooSmall ? "Sample is too small for reliable conclusions." : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function formatHistorySummary(result: {
  url: string;
  known: boolean;
  status: string;
  currentPrice?: number;
  priceChanges: number;
  events: Array<{ kind: string; observedAt: number }>;
}): string {
  if (!result.known) {
    return `No observations for ${result.url}: this server has never fetched this listing.`;
  }
  const lines = [
    `Listing ${result.url} is ${result.status}.`,
    result.currentPrice !== undefined
      ? `Current observed price: ${result.currentPrice.toLocaleString("pl-PL")} PLN.`
      : "No published price in the last observation.",
    `Observed events: ${result.events.length} (price changes: ${result.priceChanges}).`,
  ];
  for (const event of result.events) {
    lines.push(`- ${new Date(event.observedAt).toISOString()}: ${event.kind}`);
  }
  return lines.join("\n");
}

function formatMarketPositionSummary(result: {
  listing: { url: string; price?: number };
  cohort: { definition: string; sampleSize: number; pricedSampleSize: number };
  price: {
    percentile: number | null;
    median: number | null;
    rating: string;
  };
  confidence: string;
  warnings: string[];
}): string {
  const pln = (value: number | null): string =>
    value === null ? "n/a" : `${Math.round(value).toLocaleString("pl-PL")} PLN`;
  const percentile =
    result.price.percentile === null
      ? "n/a"
      : `${Math.round(result.price.percentile * 100)}%`;
  const lines = [
    `Cohort: ${result.cohort.definition}`,
    `Observed comparable offers: ${result.cohort.sampleSize} (priced: ${result.cohort.pricedSampleSize}).`,
    `Price percentile: ${percentile} | cohort median: ${pln(result.price.median)}`,
    `Rating: ${result.price.rating} (confidence: ${result.confidence})`,
  ];
  for (const warning of result.warnings) lines.push(`- ${warning}`);
  return lines.join("\n");
}

function formatEnrichmentSummary(result: {
  succeeded: number;
  failed: number;
  results: Array<
    | { url: string; ok: true; listing: { title?: string } }
    | { url: string; ok: false; code: string; message: string }
  >;
}): string {
  const lines = [
    `Resolved ${result.succeeded} listing(s); ${result.failed} failed.`,
  ];
  for (const entry of result.results) {
    lines.push(
      entry.ok
        ? `- ${entry.url}: ${entry.listing.title ?? "listing"}`
        : `- ${entry.url}: failed (${entry.code}) ${entry.message}`,
    );
  }
  return lines.join("\n");
}

function formatInsightsSummary(result: {
  query: { make: string; model: string };
  matched: number;
  insights: Array<{
    category: string;
    claim: string;
    publisher: string;
    sourceUrl: string;
    publishedAt?: string;
    accessedAt: string;
  }>;
  warnings: string[];
}): string {
  const lines = [
    `${result.matched} insight(s) for ${result.query.make} ${result.query.model}.`,
  ];
  for (const insight of result.insights) {
    const date = insight.publishedAt ?? `accessed ${insight.accessedAt}`;
    lines.push(
      `- [${insight.category}] ${insight.claim} (${insight.publisher}, ${date}) ${insight.sourceUrl}`,
    );
  }
  for (const warning of result.warnings) lines.push(`- ${warning}`);
  return lines.join("\n");
}

function formatRecommendationsSummary(result: {
  recommendations: Array<{
    rank: number;
    listing: { title?: string; url: string; price?: number };
    score: { total: number | null };
    reasons: string[];
    risks: Array<{
      category: string;
      claim: string;
      publisher: string;
      accessedAt: string;
      sourceUrl: string;
    }>;
    inspectionChecklist: string[];
    warnings: string[];
  }>;
  cohort: {
    sampleSize: number;
    pricedSampleSize: number;
    medianPrice: number | null;
  };
  warnings: string[];
}): string {
  const pln = (value: number | null): string =>
    value === null ? "n/a" : `${Math.round(value).toLocaleString("pl-PL")} PLN`;
  const lines = [
    `Observed cohort: ${result.cohort.sampleSize} listing(s) (priced: ${result.cohort.pricedSampleSize}), median ${pln(result.cohort.medianPrice)}.`,
  ];
  for (const recommendation of result.recommendations) {
    const score =
      recommendation.score.total === null
        ? "no score"
        : `score ${recommendation.score.total}`;
    lines.push(
      `${recommendation.rank}. ${recommendation.listing.title ?? recommendation.listing.url} — ${score}`,
    );
    for (const reason of recommendation.reasons) lines.push(`   - ${reason}`);
    for (const risk of recommendation.risks) {
      lines.push(
        `   ! [${risk.category}] ${risk.claim} (${risk.publisher}, ${risk.accessedAt}) ${risk.sourceUrl}`,
      );
    }
    for (const point of recommendation.inspectionChecklist) {
      lines.push(`   ? ${point}`);
    }
    for (const warning of recommendation.warnings) {
      lines.push(`   - ${warning}`);
    }
  }
  for (const warning of result.warnings) lines.push(`- ${warning}`);
  return lines.join("\n");
}

export function registerAllTools(server: McpServer, ctx: ServerContext): void {
  // Tools are registered in buildServer; this helper exists to make the entry point explicit
  // and to keep a single place for future extensions.
  if (Object.keys(ctx).length === 0) {
    throw new InternalError("Server context is empty.");
  }
}

export { z };
