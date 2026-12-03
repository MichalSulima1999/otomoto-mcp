/**
 * Market position service: places one observed listing inside a cohort of
 * comparable offers from the same source.
 *
 * The service reports descriptive statistics for the observed sample only. It
 * never converts the sample into a market-wide claim, and it never invents the
 * fields it needs: a missing year, mileage or gearbox widens or disables the
 * cohort and is reported as a missing field.
 */

import { createHash } from "node:crypto";
import type { AppConfig } from "../config/config.js";
import type { ScopedLogger } from "../utils/logger.js";
import type { CacheRepository } from "../storage/cache-repository.js";
import type { ListingsRepository } from "../storage/listings-repository.js";
import type { ListingService } from "./listing-service.js";
import type { SearchService } from "./search-service.js";
import { assertListingUrl } from "../otomoto/parser.js";
import { canonicalListingUrl } from "../otomoto/listing-identity.js";
import type {
  AppliedFilter,
  CarListing,
  SearchFilters,
} from "../otomoto/types.js";

/** Upper bound for the observed cohort sample. */
const MAX_COHORT_SAMPLE = 100;
const PAGE_SIZE = 50;

export type PriceRating =
  "below_market" | "market" | "above_market" | "unknown";

export type Confidence = "low" | "medium" | "high";

export interface MarketPositionResult {
  listing: {
    url: string;
    title?: string;
    price?: number;
    currency?: string;
    year?: number;
    mileage?: number;
    make?: string;
    model?: string;
    fuelType?: string;
    gearbox?: string;
    bodyType?: string;
    transmission?: string;
    /** Where the subject listing data comes from. */
    source: "stored_observation" | "live_detail";
    observedAt: string;
  };
  cohort: {
    definition: string;
    appliedFilters: AppliedFilter[];
    sampleSize: number;
    pricedSampleSize: number;
    sourceTotalCount: number | null;
    /** Source pages fetched to build the cohort. */
    sourceRequests: number;
    missingFields: string[];
  };
  price: {
    percentile: number | null;
    median: number | null;
    q1: number | null;
    q3: number | null;
    min: number | null;
    max: number | null;
    rating: PriceRating;
  };
  confidence: Confidence;
  warnings: string[];
  retrievedAt: string;
}

export class MarketPositionService {
  constructor(
    private readonly deps: {
      config: AppConfig;
      logger: ScopedLogger;
      search: SearchService;
      details: ListingService;
      listings: ListingsRepository;
      cache: CacheRepository;
    },
  ) {}

  async compute(
    url: string,
    forceRefresh = false,
  ): Promise<MarketPositionResult> {
    assertListingUrl(url);
    const canonical = canonicalListingUrl(url);
    // Cache identity ignores `forceRefresh`: it is a request directive, not
    // part of the query. A forced computation must replace the cached entry
    // instead of creating a second one that later calls would never see.
    const key = `market-position:${createHash("sha256")
      .update(canonical)
      .digest("hex")}`;

    if (!forceRefresh) {
      const cached = this.deps.cache.get<MarketPositionResult>(key);
      if (cached && !cached.expired) {
        this.deps.logger.debug("market position served from cache", {
          key,
          ageMs: cached.ageMs,
        });
        return cached.payload;
      }
    }

    const subject = await this.resolveSubject(canonical, forceRefresh);
    const warnings: string[] = [];
    const cohort = this.buildCohort(subject.listing, warnings);

    if (!cohort.filters.make || !cohort.filters.model) {
      const result = emptyResult(
        subject,
        cohort,
        warnings.concat(
          "The listing does not expose make and model, so no comparable cohort could be built.",
        ),
      );
      this.deps.cache.set(
        key,
        "stats",
        result,
        this.deps.config.cacheTtlStatsMs,
      );
      return result;
    }

    const sample = await this.collectCohort(cohort.filters, warnings, [
      canonical,
      canonicalListingUrl(subject.listing.url),
    ]);
    const prices = sample.listings
      .map((listing) => listing.price)
      .filter((price): price is number => price !== undefined && price >= 0)
      .sort((a, b) => a - b);

    const subjectPrice = subject.listing.price;
    const percentile =
      subjectPrice === undefined || prices.length === 0
        ? null
        : prices.filter((price) => price <= subjectPrice).length /
          prices.length;

    const result: MarketPositionResult = {
      listing: {
        url: subject.listing.url,
        source: subject.source,
        observedAt: subject.listing.retrievedAt,
        ...pickFields(subject.listing),
      },
      cohort: {
        definition: cohort.definition,
        appliedFilters: sample.appliedFilters,
        sampleSize: sample.listings.length,
        pricedSampleSize: prices.length,
        sourceTotalCount: sample.sourceTotalCount,
        sourceRequests: sample.sourceRequests,
        missingFields: cohort.missingFields,
      },
      price: {
        percentile,
        median: median(prices),
        q1: quantile(prices, 0.25),
        q3: quantile(prices, 0.75),
        min: prices.length > 0 ? (prices[0] ?? null) : null,
        max: prices.length > 0 ? (prices.at(-1) ?? null) : null,
        rating: ratingFor(percentile),
      },
      confidence: confidenceFor(prices.length),
      warnings,
      retrievedAt: new Date().toISOString(),
    };

    if (prices.length < 10) {
      result.warnings.push(
        `Comparable sample is small (${prices.length} priced offer(s)); treat the percentile as indicative only.`,
      );
    }
    if (subjectPrice === undefined) {
      result.warnings.push(
        "The listing has no published price, so no price percentile could be computed.",
      );
    }
    if (subject.source === "stored_observation") {
      result.warnings.push(
        "The listing data comes from the last stored observation; use forceRefresh to re-read the source.",
      );
    }

    this.deps.cache.set(key, "stats", result, this.deps.config.cacheTtlStatsMs);
    this.deps.logger.info("market position computed", {
      url: canonical,
      sampleSize: prices.length,
      rating: result.price.rating,
    });
    return result;
  }

  /**
   * Reads the subject listing from the store, or from the source when needed.
   *
   * A detail read served from the local cache is still a stored observation,
   * not a live one, and is labelled as such.
   */
  private async resolveSubject(
    canonical: string,
    forceRefresh: boolean,
  ): Promise<{
    listing: CarListing;
    source: "stored_observation" | "live_detail";
  }> {
    const stored = this.deps.listings.findByUrl(canonical);
    if (stored && !forceRefresh) {
      return { listing: stored.payload, source: "stored_observation" };
    }
    const details = await this.deps.details.getDetails(canonical, forceRefresh);
    return {
      listing: details.listing,
      source: details.cached ? "stored_observation" : "live_detail",
    };
  }

  /** Derives the comparable cohort from the subject listing. */
  private buildCohort(
    listing: CarListing,
    warnings: string[],
  ): {
    filters: SearchFilters;
    definition: string;
    missingFields: string[];
  } {
    const filters: SearchFilters = {};
    const missingFields: string[] = [];

    if (listing.make) filters.make = listing.make;
    else missingFields.push("make");
    if (listing.model) filters.model = listing.model;
    else missingFields.push("model");

    if (listing.year !== undefined) {
      filters.yearMin = listing.year - 1;
      filters.yearMax = listing.year + 1;
    } else {
      missingFields.push("year");
    }

    if (listing.mileage !== undefined && listing.mileage > 0) {
      // Otomoto exposes a mileage upper bound only, so the cohort widens the
      // mileage band instead of pretending a two-sided filter exists.
      filters.mileageMax = Math.round((listing.mileage * 1.3) / 1000) * 1000;
    } else {
      missingFields.push("mileage");
    }

    if (listing.fuelType) filters.fuelType = listing.fuelType;
    else missingFields.push("fuelType");
    if (listing.gearbox) filters.gearbox = listing.gearbox;
    else missingFields.push("gearbox");
    if (listing.bodyType) filters.bodyType = listing.bodyType;
    else missingFields.push("bodyType");
    if (listing.transmission) filters.transmission = listing.transmission;
    else missingFields.push("transmission");

    if (missingFields.length > 0) {
      warnings.push(
        `Comparable cohort is broader because the listing does not expose: ${missingFields.join(", ")}.`,
      );
    }

    const definition = describeCohort(filters, missingFields);
    return { filters, definition, missingFields };
  }

  /**
   * Collects up to MAX_COHORT_SAMPLE comparable offers.
   *
   * The subject listing is never part of its own cohort: a listing that the
   * source returns for the same URL is skipped and reported.
   */
  private async collectCohort(
    filters: SearchFilters,
    warnings: string[],
    excludeUrls: string[],
  ): Promise<{
    listings: CarListing[];
    sourceTotalCount: number | null;
    appliedFilters: AppliedFilter[];
    sourceRequests: number;
  }> {
    const listings: CarListing[] = [];
    const excluded = new Set(excludeUrls);
    let sourceTotalCount: number | null = null;
    let appliedFilters: AppliedFilter[] = [];
    let sourceRequests = 0;
    let excludedSubject = 0;

    for (
      let page = 1;
      page <= Math.ceil(MAX_COHORT_SAMPLE / PAGE_SIZE);
      page++
    ) {
      const result = await this.deps.search.search({
        ...filters,
        page,
        pageSize: PAGE_SIZE,
      });
      sourceRequests += result.sourceUrls.length;
      if (sourceTotalCount === null) sourceTotalCount = result.sourceTotalCount;
      if (appliedFilters.length === 0) {
        appliedFilters = result.appliedFilters;
      }
      if (result.postFilters.length > 0) {
        warnings.push(
          `Cohort filters applied locally: ${result.postFilters.map((filter) => filter.name).join(", ")}.`,
        );
      }
      for (const listing of result.listings) {
        if (listings.length >= MAX_COHORT_SAMPLE) break;
        if (excluded.has(canonicalListingUrl(listing.url))) {
          excludedSubject += 1;
          continue;
        }
        if (!listings.some((existing) => existing.url === listing.url)) {
          listings.push(listing);
        }
      }
      if (!result.pagination?.hasNextPage) break;
    }

    if (excludedSubject > 0) {
      warnings.push(
        `The listing itself was excluded from the comparable sample (${excludedSubject} occurrence(s) in the source results).`,
      );
    }

    return { listings, sourceTotalCount, appliedFilters, sourceRequests };
  }
}

function pickFields(
  listing: CarListing,
): Partial<MarketPositionResult["listing"]> {
  const picked: Partial<MarketPositionResult["listing"]> = {};
  if (listing.title !== undefined) picked.title = listing.title;
  if (listing.price !== undefined) picked.price = listing.price;
  if (listing.currency !== undefined) picked.currency = listing.currency;
  if (listing.year !== undefined) picked.year = listing.year;
  if (listing.mileage !== undefined) picked.mileage = listing.mileage;
  if (listing.make !== undefined) picked.make = listing.make;
  if (listing.model !== undefined) picked.model = listing.model;
  if (listing.fuelType !== undefined) picked.fuelType = listing.fuelType;
  if (listing.gearbox !== undefined) picked.gearbox = listing.gearbox;
  if (listing.bodyType !== undefined) picked.bodyType = listing.bodyType;
  if (listing.transmission !== undefined)
    picked.transmission = listing.transmission;
  return picked;
}

function emptyResult(
  subject: {
    listing: CarListing;
    source: "stored_observation" | "live_detail";
  },
  cohort: {
    definition: string;
    missingFields: string[];
  },
  warnings: string[],
): MarketPositionResult {
  return {
    listing: {
      url: subject.listing.url,
      source: subject.source,
      observedAt: subject.listing.retrievedAt,
      ...pickFields(subject.listing),
    },
    cohort: {
      definition: cohort.definition,
      appliedFilters: [],
      sampleSize: 0,
      pricedSampleSize: 0,
      sourceTotalCount: null,
      sourceRequests: 0,
      missingFields: cohort.missingFields,
    },
    price: {
      percentile: null,
      median: null,
      q1: null,
      q3: null,
      min: null,
      max: null,
      rating: "unknown",
    },
    confidence: "low",
    warnings,
    retrievedAt: new Date().toISOString(),
  };
}

function describeCohort(
  filters: SearchFilters,
  missingFields: string[],
): string {
  const parts: string[] = [];
  if (filters.make) parts.push(filters.make);
  if (filters.model) parts.push(filters.model);
  if (filters.yearMin !== undefined && filters.yearMax !== undefined) {
    parts.push(`${filters.yearMin}-${filters.yearMax}`);
  }
  if (filters.mileageMax !== undefined) {
    parts.push(`do ${filters.mileageMax.toLocaleString("pl-PL")} km`);
  }
  if (filters.fuelType) parts.push(filters.fuelType);
  if (filters.gearbox) parts.push(filters.gearbox);
  if (filters.bodyType) parts.push(filters.bodyType);
  if (filters.transmission) parts.push(filters.transmission);
  if (parts.length === 0) return "brak porównywalnej grupy";
  const suffix =
    missingFields.length > 0 ? ` (brak: ${missingFields.join(", ")})` : "";
  return `${parts.join(", ")}${suffix}`;
}

function median(sorted: number[]): number | null {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? null;
  return Math.round(((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2);
}

/** Linear-interpolation quantile over a sorted sample. */
function quantile(sorted: number[], q: number): number | null {
  if (sorted.length === 0) return null;
  if (sorted.length === 1) return sorted[0] ?? null;
  const position = (sorted.length - 1) * q;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  const lowerValue = sorted[lower] ?? 0;
  const upperValue = sorted[upper] ?? lowerValue;
  return Math.round(
    lowerValue + (upperValue - lowerValue) * (position - lower),
  );
}

function ratingFor(percentile: number | null): PriceRating {
  if (percentile === null) return "unknown";
  if (percentile <= 0.25) return "below_market";
  if (percentile >= 0.75) return "above_market";
  return "market";
}

function confidenceFor(pricedSample: number): Confidence {
  if (pricedSample < 10) return "low";
  if (pricedSample < 30) return "medium";
  return "high";
}
