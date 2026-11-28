/**
 * Search service: cache lookup -> source pages -> parse -> post-filter ->
 * persist. The public page/pageSize pair is virtual; Otomoto source pages
 * contain 32 rows and are fetched as needed to satisfy the requested window.
 */

import type { AppConfig } from "../config/config.js";
import type { ScopedLogger } from "../utils/logger.js";
import { createHash } from "node:crypto";
import type { CacheRepository } from "../storage/cache-repository.js";
import type { ListingsRepository } from "../storage/listings-repository.js";
import { type OtomotoHttpClient } from "../otomoto/client.js";
import {
  type UrlBuilder,
  type BuiltSearchUrl,
} from "../otomoto/url-builder.js";
import {
  applyPostFilters,
  parseSearchHtml,
  type PostFilterCriteria,
} from "../otomoto/parser.js";
import {
  OTOMOTO_SOURCE_PAGE_SIZE,
  type CarListing,
  type PaginationInfo,
  type SearchFilters,
  type SearchResult,
} from "../otomoto/types.js";
import { SourceUnavailableError } from "../errors/application-errors.js";
import { canonicalListingUrl } from "../otomoto/listing-identity.js";

export interface SearchServiceDeps {
  config: AppConfig;
  logger: ScopedLogger;
  http: OtomotoHttpClient;
  urlBuilder: UrlBuilder;
  cache: CacheRepository;
  listings: ListingsRepository;
}

function cacheKeyFor(filters: SearchFilters): string {
  const canonical = JSON.stringify(sortFilters(filters));
  return `search:${createHash("sha256").update(canonical).digest("hex")}`;
}

function sortFilters(filters: SearchFilters): SearchFilters {
  const entries = Object.entries(filters).filter(
    ([key, value]) =>
      value !== undefined && key !== "forceRefresh" && key !== "sourcePage",
  ) as Array<[string, unknown]>;
  entries.sort(([a], [b]) => a.localeCompare(b));
  return Object.fromEntries(entries) as SearchFilters;
}

export class SearchService {
  private readonly config: AppConfig;
  private readonly logger: ScopedLogger;
  private readonly http: OtomotoHttpClient;
  private readonly urlBuilder: UrlBuilder;
  private readonly cache: CacheRepository;
  private readonly listings: ListingsRepository;

  constructor(deps: SearchServiceDeps) {
    this.config = deps.config;
    this.logger = deps.logger;
    this.http = deps.http;
    this.urlBuilder = deps.urlBuilder;
    this.cache = deps.cache;
    this.listings = deps.listings;
  }

  async search(filters: SearchFilters): Promise<SearchResult> {
    const page = Math.max(1, Math.trunc(filters.page ?? 1));
    const pageSize = Math.max(
      1,
      Math.min(Math.trunc(filters.pageSize ?? 20), 50),
    );
    const sourceBuilds = this.urlBuilder.buildVirtualUrls({
      ...filters,
      page,
      pageSize,
    });
    const firstBuild = sourceBuilds[0];
    if (!firstBuild) {
      throw new SourceUnavailableError(
        "Could not construct an Otomoto search URL.",
        { retryable: false, reason: "empty source-page range" },
      );
    }

    const requestedFilters = firstBuild.applied;
    const postFiltered = firstBuild.postFiltered;
    const key = cacheKeyFor({ ...filters, page, pageSize });

    if (!filters.forceRefresh) {
      const cached = this.cache.get<SearchResult>(key);
      if (cached && !cached.expired) {
        this.logger.debug("search served from cache", {
          key,
          ageMs: cached.ageMs,
        });
        return {
          ...cached.payload,
          cached: true,
          cacheAgeMs: cached.ageMs,
        };
      }
    }

    const localFilters = this.localFilters(filters, postFiltered);
    const desiredStart = (page - 1) * pageSize;
    const desiredEnd = desiredStart + pageSize;
    const warnings: string[] = [];
    const windowed: CarListing[] = [];
    const fetchedUrls: string[] = [];
    const sourceAppliedFilters: SearchResult["sourceAppliedFilters"] = [];
    let sourceTotal: number | null = null;
    let removed = 0;
    let observedListings = 0;
    let parsedEmptySource = false;

    for (const built of sourceBuilds) {
      const response = await this.http.get(built.url);
      if (
        response.status === 404 ||
        response.status === 410 ||
        response.status === 520
      ) {
        // A source page beyond the published result set can legitimately be
        // absent. If an earlier page established the total, treat it as the
        // end of the result set rather than failing the whole search. Report
        // the degradation because the returned window may be shorter.
        if (sourceTotal !== null) {
          warnings.push(
            `Otomoto returned no page (HTTP ${response.status}) for a requested source page; results may be truncated.`,
          );
          break;
        }
        throw new SourceUnavailableError(
          "Otomoto returned no page for this search.",
          {
            httpStatus: response.status,
            url: built.url,
            retryable: false,
            reason: "search URL rejected by the source",
          },
        );
      }

      const parsed = parseSearchHtml(response.body, built.url);
      fetchedUrls.push(built.url);
      warnings.push(...parsed.warnings);
      observedListings += parsed.listings.length;
      if (parsed.listings.length === 0) parsedEmptySource = true;
      if (sourceTotal === null) sourceTotal = parsed.totalCount;
      if (sourceAppliedFilters.length === 0) {
        sourceAppliedFilters.push(...parsed.appliedFilters);
      }

      const sourceStart =
        ((built.sourcePage ?? 1) - 1) * OTOMOTO_SOURCE_PAGE_SIZE;
      const sourceCoverage = sourceStart + parsed.listings.length;

      // Select the source-page slice that belongs to the virtual window before
      // applying local filters. This prevents a post-filter from shifting the
      // next virtual page onto the wrong source rows.
      const relativeStart = Math.max(0, desiredStart - sourceStart);
      const relativeEnd = Math.max(0, desiredEnd - sourceStart);
      const relevant = parsed.listings.slice(relativeStart, relativeEnd);
      const filtered = applyPostFilters(relevant, localFilters);
      removed += filtered.removed;
      windowed.push(...filtered.listings);

      // Persist every source row we observed. The repository is provenance-aware
      // and will not let a sparse search row erase an enriched detail record.
      for (const listing of parsed.listings) {
        this.listings.upsert(listing, Date.now(), { provenance: "search" });
      }

      // Stop once the requested window is covered or the source has reported
      // that all matching rows have been observed. This avoids requesting a
      // needless page such as `?page=2` for a two-result search.
      if (desiredEnd <= sourceCoverage) break;
      if (sourceTotal !== null && sourceTotal <= sourceCoverage) break;
      if (sourceTotal !== null && desiredStart >= sourceTotal) break;
    }

    if (removed > 0) {
      warnings.push(`${removed} listing(s) removed by local post-filtering.`);
    }

    const totalResults = sourceTotal ?? windowed.length;
    const totalPages = Math.ceil(totalResults / pageSize);
    const pagination: PaginationInfo | null =
      sourceTotal === null
        ? null
        : {
            page,
            pageSize,
            totalResults,
            totalPages,
            hasNextPage: page < totalPages,
          };

    this.listings.recordSearch(
      firstBuild.url,
      JSON.stringify(sortFilters(filters)),
      windowed.length,
    );

    const result: SearchResult = {
      listings: dedupe(windowed),
      pagination,
      url: firstBuild.url,
      sourceUrls: fetchedUrls,
      appliedFilters: dedupeFilters([
        ...requestedFilters,
        ...sourceAppliedFilters,
      ]),
      requestedFilters,
      sourceAppliedFilters,
      postFilters: postFiltered,
      sourceTotalCount: sourceTotal,
      partial:
        parsedEmptySource &&
        observedListings === 0 &&
        sourceTotal !== null &&
        sourceTotal > 0,
      warnings,
      retrievedAt: new Date().toISOString(),
      cached: false,
      cacheAgeMs: null,
    };

    this.cache.set(key, "search", result, this.config.cacheTtlSearchMs);
    this.logger.info("search completed", {
      url: firstBuild.url,
      sourcePages: sourceBuilds.length,
      parsed: observedListings,
      returned: result.listings.length,
      total: sourceTotal,
    });
    return result;
  }

  /** Builds the first source URL for a virtual page without fetching anything. */
  buildUrl(filters: SearchFilters): BuiltSearchUrl {
    const built = this.urlBuilder.buildVirtualUrls(filters);
    return (
      built[0] ?? {
        url: this.urlBuilder.build(filters).url,
        applied: [],
        postFiltered: [],
      }
    );
  }

  private localFilters(
    filters: SearchFilters,
    postFiltered: BuiltSearchUrl["postFiltered"],
  ): PostFilterCriteria {
    const localFilters: PostFilterCriteria = {
      sellerType: filters.sellerType,
      query: filters.query,
    };
    for (const postFilter of postFiltered) {
      if (postFilter.name === "fuelType")
        localFilters.fuelType = filters.fuelType;
      else if (postFilter.name === "bodyType")
        localFilters.bodyType = filters.bodyType;
      else if (postFilter.name === "transmission")
        localFilters.transmission = filters.transmission;
      else if (postFilter.name === "gearbox")
        localFilters.gearbox = filters.gearbox;
      else if (postFilter.name === "condition")
        localFilters.condition = filters.condition;
      else if (postFilter.name === "generation")
        localFilters.generation = filters.generation;
    }
    return localFilters;
  }
}

function dedupe(listings: CarListing[]): CarListing[] {
  const seen = new Set<string>();
  const out: CarListing[] = [];
  for (const listing of listings) {
    const key = canonicalListingUrl(listing.url);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(listing);
  }
  return out;
}

function dedupeFilters(
  filters: Array<{
    name: string;
    value: string;
    label?: string;
  }>,
): Array<{ name: string; value: string; label?: string }> {
  const seen = new Set<string>();
  const out: Array<{ name: string; value: string; label?: string }> = [];
  for (const filter of filters) {
    const key = `${filter.name}:${filter.value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(filter);
  }
  return out;
}
