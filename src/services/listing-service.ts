/**
 * Listing details service: cache lookup -> fetch -> parse -> persist -> report changes.
 */

import { createHash } from "node:crypto";
import type { AppConfig } from "../config/config.js";
import type { ScopedLogger } from "../utils/logger.js";
import type { CacheRepository } from "../storage/cache-repository.js";
import type { ListingsRepository } from "../storage/listings-repository.js";
import { type OtomotoHttpClient } from "../otomoto/client.js";
import { assertListingUrl, parseDetailHtml } from "../otomoto/parser.js";
import { type UrlBuilder } from "../otomoto/url-builder.js";
import type { CarListing, ListingDetailsResult } from "../otomoto/types.js";
import {
  ListingNotFoundError,
  SourceUnavailableError,
} from "../errors/application-errors.js";

export class ListingService {
  private readonly config: AppConfig;
  private readonly logger: ScopedLogger;
  private readonly http: OtomotoHttpClient;
  private readonly cache: CacheRepository;
  private readonly listings: ListingsRepository;
  private readonly urlBuilder: UrlBuilder;

  constructor(deps: {
    config: AppConfig;
    logger: ScopedLogger;
    http: OtomotoHttpClient;
    cache: CacheRepository;
    listings: ListingsRepository;
    urlBuilder: UrlBuilder;
  }) {
    this.config = deps.config;
    this.logger = deps.logger;
    this.http = deps.http;
    this.cache = deps.cache;
    this.listings = deps.listings;
    this.urlBuilder = deps.urlBuilder;
  }

  async getDetails(
    url: string,
    forceRefresh = false,
  ): Promise<ListingDetailsResult> {
    assertListingUrl(url);
    const canonical = this.urlBuilder.canonicalizeListingUrl(url);
    const key = `details:${createHash("sha256").update(canonical).digest("hex")}`;

    if (!forceRefresh) {
      const cached = this.cache.get<CarListing>(key);
      if (cached && !cached.expired) {
        this.logger.debug("details served from cache", {
          key,
          ageMs: cached.ageMs,
        });
        return {
          listing: cached.payload,
          cached: true,
          cacheAgeMs: cached.ageMs,
          warnings: [],
        };
      }
    }

    const response = await this.http.get(canonical);
    if (response.status === 404 || response.status === 410) {
      // The source no longer serves this page. Record the removal only for
      // listings this server has seen before; an unknown URL proves nothing.
      this.listings.markRemoved(canonical, Date.now());
      throw new ListingNotFoundError(canonical, {
        httpStatus: response.status,
        retryable: false,
      });
    }
    if (response.status === 520) {
      // 520 is Cloudflare's "origin error": the origin server failed, the
      // listing may still exist. It is a transient source failure, never
      // evidence that the listing was removed.
      throw new SourceUnavailableError(
        "Otomoto returned a transient origin error for this listing.",
        {
          httpStatus: response.status,
          url: canonical,
          retryable: true,
          reason: "origin error (HTTP 520)",
        },
      );
    }

    const { listing, warnings } = parseDetailHtml(response.body, canonical);
    const previous = this.listings.findByUrl(listing.url);
    // The repository write is atomic and throws on failure, so this result is
    // only produced after the listing has actually been persisted.
    const { changedFields } = this.listings.upsert(listing, Date.now(), {
      provenance: "detail",
    });

    if (changedFields.length > 0) {
      // A search teaser publishes fewer fields than a detail page, so the
      // first detail read of a teaser-observed listing always differs. That
      // is a richer observation, not a seller-side change, and the warning
      // must not suggest otherwise.
      warnings.push(
        previous?.provenance === "search"
          ? `The stored observation was enriched by the detail page; these fields differ from the search teaser: ${changedFields.join(", ")}.`
          : `Listing changed since the last observation: ${changedFields.join(", ")}.`,
      );
    }
    if (
      previous &&
      previous.payload.price !== undefined &&
      listing.price !== undefined
    ) {
      if (previous.payload.price !== listing.price) {
        warnings.push(
          `Price changed from ${previous.payload.price} to ${listing.price} ${listing.currency ?? ""}`.trim(),
        );
      }
    }

    this.cache.set(key, "details", listing, this.config.cacheTtlDetailsMs);
    this.logger.info("details retrieved", {
      id: listing.id,
      price: listing.price,
      warnings: warnings.length,
    });

    return {
      listing,
      cached: false,
      cacheAgeMs: null,
      warnings,
    };
  }
}
