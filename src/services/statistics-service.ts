/**
 * Statistics service: retrieves an observed sample via the search service and
 * computes descriptive statistics. Clearly labelled as sample statistics.
 */

import { createHash } from "node:crypto";
import type { AppConfig } from "../config/config.js";
import type { ScopedLogger } from "../utils/logger.js";
import type { CacheRepository } from "../storage/cache-repository.js";
import type { ListingsRepository } from "../storage/listings-repository.js";
import type { SearchService } from "./search-service.js";
import type {
  CarListing,
  ListingStats,
  SearchFilters,
} from "../otomoto/types.js";

export class StatisticsService {
  private readonly config: AppConfig;
  private readonly logger: ScopedLogger;
  private readonly searchService: SearchService;
  private readonly cache: CacheRepository;
  private readonly listings: ListingsRepository;

  constructor(deps: {
    config: AppConfig;
    logger: ScopedLogger;
    searchService: SearchService;
    cache: CacheRepository;
    listings: ListingsRepository;
  }) {
    this.config = deps.config;
    this.logger = deps.logger;
    this.searchService = deps.searchService;
    this.cache = deps.cache;
    this.listings = deps.listings;
  }

  async compute(
    filters: SearchFilters,
    maxListings: number,
  ): Promise<ListingStats> {
    const key = statsCacheKey(filters, maxListings);

    if (!filters.forceRefresh) {
      const cached = this.cache.get<ListingStats>(key);
      if (cached && !cached.expired) {
        this.logger.debug("stats served from cache", {
          key,
          ageMs: cached.ageMs,
        });
        return cached.payload;
      }
    }

    const limit = Math.max(
      1,
      Math.min(maxListings, this.config.maxListingsPerRequest),
    );
    const pageSize = Math.min(limit, 50);
    const pages = Math.ceil(limit / pageSize);

    const collected: CarListing[] = [];
    let sourceTotal: number | null = null;
    let appliedFilters: Array<{ name: string; value: string; label?: string }> =
      [];

    for (let page = 1; page <= pages; page += 1) {
      const result = await this.searchService.search({
        ...filters,
        page,
        pageSize,
      });
      if (sourceTotal === null) sourceTotal = result.sourceTotalCount;
      if (appliedFilters.length === 0) appliedFilters = result.appliedFilters;
      collected.push(...result.listings);
      if (!result.pagination?.hasNextPage) break;
    }

    const stats = calculateStats(
      collected.slice(0, limit),
      sourceTotal,
      appliedFilters,
    );
    this.cache.set(key, "stats", stats, this.config.cacheTtlStatsMs);
    this.logger.info("stats computed", {
      sampleSize: stats.sampleSize,
      sourceTotal,
    });
    return stats;
  }
}

/**
 * Cache identity ignores `forceRefresh`: it is a request directive, not part of
 * the statistical query, and must not create a duplicate cache entry.
 */
function statsCacheKey(filters: SearchFilters, maxListings: number): string {
  const entries = Object.entries(filters)
    .filter(([name, value]) => name !== "forceRefresh" && value !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `stats:${createHash("sha256")
    .update(
      JSON.stringify({ filters: Object.fromEntries(entries), maxListings }),
    )
    .digest("hex")}`;
}

export function calculateStats(
  listings: CarListing[],
  sourceTotal: number | null,
  appliedFilters: Array<{ name: string; value: string; label?: string }>,
): ListingStats {
  const prices: number[] = [];
  const mileages: number[] = [];
  let excludedInvalid = 0;

  for (const listing of listings) {
    if (listing.price !== undefined && listing.price >= 0)
      prices.push(listing.price);
    else excludedInvalid += 1;
    if (listing.mileage !== undefined && listing.mileage >= 0)
      mileages.push(listing.mileage);
  }

  const pricePerYear: number[] = [];
  for (const listing of listings) {
    if (listing.price !== undefined && listing.year !== undefined) {
      const age = Math.max(1, new Date().getUTCFullYear() - listing.year);
      pricePerYear.push(listing.price / age);
    }
  }

  const sortedPrices = [...prices].sort((a, b) => a - b);
  const sortedMileages = [...mileages].sort((a, b) => a - b);
  const sampleSize = listings.length;
  const sampleTooSmall = sampleSize < 5;

  return {
    sampleSize,
    sourceTotalCount: sourceTotal,
    minPrice: sortedPrices.length > 0 ? sortedPrices[0]! : null,
    maxPrice:
      sortedPrices.length > 0 ? sortedPrices[sortedPrices.length - 1]! : null,
    medianPrice: median(sortedPrices),
    averagePrice: average(prices),
    medianMileage: median(sortedMileages),
    averagePricePerYear: average(pricePerYear),
    excludedInvalid,
    sampleTooSmall,
    note: sampleTooSmall
      ? `Statistics computed from a small observed sample (${sampleSize} listings); treat these numbers as indicative only and not as the entire Polish market.`
      : `Statistics computed from an observed sample of ${sampleSize} listings, not the entire Polish market.`,
    retrievedAt: new Date().toISOString(),
    filters: appliedFilters,
  };
}

function median(sorted: number[]): number | null {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Math.round(sum / values.length);
}
