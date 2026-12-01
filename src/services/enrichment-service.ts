/**
 * Enrichment service: fetches full details for a shortlist of offers in one
 * call.
 *
 * Each URL is resolved independently: one failing listing never fails the
 * whole batch, and the caller receives a structured error for that URL. The
 * service reuses the existing detail path, so the rate limiter, retry policy
 * and provenance rules are exactly the ones used by `get_offer_details`.
 */

import type { ScopedLogger } from "../utils/logger.js";
import type { ListingService } from "./listing-service.js";
import {
  AppError,
  InvalidArgumentError,
} from "../errors/application-errors.js";
import { canonicalListingUrl } from "../otomoto/listing-identity.js";
import { assertListingUrl } from "../otomoto/parser.js";
import type { CarListing } from "../otomoto/types.js";

/** Hard ceiling on the number of listings one call may resolve. */
export const MAX_ENRICH_URLS = 10;

export interface EnrichedListing {
  url: string;
  ok: true;
  listing: CarListing;
  cached: boolean;
  cacheAgeMs: number | null;
  warnings: string[];
}

export interface EnrichmentFailure {
  url: string;
  ok: false;
  code: string;
  message: string;
  retryable: boolean;
  httpStatus?: number;
}

export interface EnrichmentResult {
  results: Array<EnrichedListing | EnrichmentFailure>;
  succeeded: number;
  failed: number;
  budget: {
    maxUrls: number;
    requested: number;
    detailRequests: number;
  };
  warnings: string[];
  retrievedAt: string;
}

export class EnrichmentService {
  constructor(
    private readonly deps: {
      logger: ScopedLogger;
      details: ListingService;
    },
  ) {}

  async enrich(
    urls: string[],
    forceRefresh = false,
  ): Promise<EnrichmentResult> {
    if (urls.length > MAX_ENRICH_URLS) {
      throw new InvalidArgumentError(
        `A single enrichment call accepts at most ${MAX_ENRICH_URLS} listing URLs.`,
        { requested: urls.length, maxUrls: MAX_ENRICH_URLS },
      );
    }

    const results: Array<EnrichedListing | EnrichmentFailure> = [];
    let detailRequests = 0;

    for (const url of urls) {
      const canonical = canonicalListingUrl(url);
      try {
        assertListingUrl(url);
        // The request budget counts source requests, so an URL rejected locally
        // does not consume it.
        detailRequests += 1;
        const details = await this.deps.details.getDetails(
          canonical,
          forceRefresh,
        );
        results.push({
          url: canonical,
          ok: true,
          listing: details.listing,
          cached: details.cached,
          cacheAgeMs: details.cacheAgeMs,
          warnings: details.warnings,
        });
      } catch (error) {
        results.push(toFailure(canonical, error));
      }
    }

    const succeeded = results.filter((result) => result.ok).length;
    const failed = results.length - succeeded;
    const warnings: string[] = [];
    if (failed > 0) {
      warnings.push(
        `${failed} of ${results.length} listing(s) could not be resolved; the remaining listings are complete.`,
      );
    }

    this.deps.logger.info("enrichment completed", {
      requested: urls.length,
      succeeded,
      failed,
    });

    return {
      results,
      succeeded,
      failed,
      budget: {
        maxUrls: MAX_ENRICH_URLS,
        requested: urls.length,
        detailRequests,
      },
      warnings,
      retrievedAt: new Date().toISOString(),
    };
  }
}

function toFailure(url: string, error: unknown): EnrichmentFailure {
  if (error instanceof AppError) {
    const failure: EnrichmentFailure = {
      url,
      ok: false,
      code: error.code,
      message: error.message,
      retryable: error.details.retryable ?? false,
    };
    const httpStatus = error.details.httpStatus;
    if (typeof httpStatus === "number") failure.httpStatus = httpStatus;
    return failure;
  }
  return {
    url,
    ok: false,
    code: "INTERNAL",
    message: error instanceof Error ? error.message : String(error),
    retryable: false,
  };
}
