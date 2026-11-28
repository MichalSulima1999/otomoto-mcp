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
import { AppError, InternalError } from "../errors/application-errors.js";
import { OtomotoHttpClient } from "../otomoto/client.js";
import { UrlBuilder } from "../otomoto/url-builder.js";
import { Database } from "../storage/database.js";
import { CacheRepository } from "../storage/cache-repository.js";
import { ListingsRepository } from "../storage/listings-repository.js";
import { SearchService } from "../services/search-service.js";
import { ListingService } from "../services/listing-service.js";
import { ComparisonService } from "../services/comparison-service.js";
import { StatisticsService } from "../services/statistics-service.js";
import {
  compareOffersInputSchema,
  getListingStatsInputSchema,
  getOfferDetailsInputSchema,
  getSearchUrlInputSchema,
  searchOffersInputSchema,
  type CompareOffersInput,
  type GetListingStatsInput,
  type GetOfferDetailsInput,
  type GetSearchUrlInput,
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
    urlBuilder,
  };
}

function toSearchUrlFilters(input: GetSearchUrlInput): SearchFilters {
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
    page: input.page,
    pageSize: input.pageSize,
  };
}

function toSearchFilters(input: SearchOffersInput): SearchFilters {
  return {
    ...toSearchUrlFilters(input),
    forceRefresh: input.forceRefresh,
  };
}

function ok(
  structured: Record<string, unknown>,
  summary: string,
): CallToolResult {
  return {
    content: [{ type: "text", text: summary }],
    structuredContent: structured,
    isError: false,
  };
}

function fail(error: unknown, operation: string): CallToolResult {
  if (error instanceof AppError) {
    const structured = {
      ok: false,
      operation,
      source: "Otomoto",
      code: error.code,
      message: error.message,
      retryable: error.details.retryable ?? false,
      ...error.details,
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
        return ok({ ok: true, stats }, formatStatsSummary(stats));
      } catch (error) {
        return fail(error, "get_listing_stats");
      }
    },
  );

  return server;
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

export function registerAllTools(server: McpServer, ctx: ServerContext): void {
  // Tools are registered in buildServer; this helper exists to make the entry point explicit
  // and to keep a single place for future extensions.
  if (Object.keys(ctx).length === 0) {
    throw new InternalError("Server context is empty.");
  }
}

export { z };
