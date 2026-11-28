/**
 * HTTP client for Otomoto.
 *
 * Responsibilities:
 * - Build requests with a configurable User-Agent and Accept-Language.
 * - Enforce a conservative global rate limit (concurrency + spacing).
 * - Retry only transient failures with exponential backoff, honouring Retry-After.
 * - Abort on timeout.
 * - Distinguish "blocked" (403/429/CAPTCHA) from "unavailable" (5xx/network).
 */

import type { AppConfig } from "../config/config.js";
import type { ScopedLogger } from "../utils/logger.js";
import { RateLimiter } from "../utils/rate-limiter.js";
import { parseRetryAfter, RetryableError, withRetry } from "../utils/retry.js";
import {
  SourceBlockedError,
  SourceTimeoutError,
  SourceUnavailableError,
} from "../errors/application-errors.js";

export interface FetchOptions {
  /** Extra query/header tweaks; kept for future use. */
  signal?: AbortSignal;
}

/** Injectable fetch implementation, primarily for deterministic tests. */
export type FetchLike = typeof fetch;

export interface HttpResponse {
  status: number;
  ok: boolean;
  url: string;
  body: string;
  headers: Headers;
}

const IMMEDIATE_BLOCKED_STATUS = new Set([401, 403, 407]);
const NO_PAGE_STATUS = new Set([404, 410, 520]);
const MAX_RETRY_AFTER_MS = 30_000;
const CHALLENGE_MARKERS = [
  "captcha-delivery.com",
  "dd_cookie_test",
  "datadome",
  "cf-chl-",
  "Just a moment",
  "Access denied",
  "Podejrzana aktywność",
];

/** Injectable sleep used to keep retry tests deterministic and fast. */
export type Sleep = (ms: number) => Promise<void>;

class TransientHttpError extends RetryableError {
  constructor(
    readonly httpStatus: number,
    message: string,
    retryAfterMs?: number,
  ) {
    super(message, { retryAfterMs });
  }
}

export class OtomotoHttpClient {
  private readonly limiter: RateLimiter;
  private readonly logger: ScopedLogger;
  private readonly config: AppConfig;
  private readonly fetchImpl: FetchLike;
  private readonly sleep?: Sleep;

  constructor(
    config: AppConfig,
    logger: ScopedLogger,
    fetchImpl: FetchLike = fetch,
    sleep?: Sleep,
  ) {
    this.config = config;
    this.logger = logger;
    this.fetchImpl = fetchImpl;
    this.sleep = sleep;
    this.limiter = new RateLimiter({
      minIntervalMs: config.minRequestIntervalMs,
      jitterMs: config.requestJitterMs,
      maxConcurrent: config.maxConcurrentRequests,
    });
  }

  async get(url: string, options: FetchOptions = {}): Promise<HttpResponse> {
    const startedAt = Date.now();
    let result: HttpResponse;

    try {
      result = await withRetry(
        // The limiter wraps a single physical attempt, not the retry loop, so
        // every retry also respects the configured spacing and concurrency.
        () => this.limiter.run(() => this.attempt(url, options)),
        {
          maxRetries: this.config.maxRetries,
          baseDelayMs: Math.min(
            4_000,
            Math.max(250, this.config.minRequestIntervalMs),
          ),
          maxDelayMs: MAX_RETRY_AFTER_MS,
          sleep: this.sleep,
          isRetryable: (error) =>
            error instanceof RetryableError ||
            error instanceof SourceTimeoutError,
          getRetryAfterMs: (error) =>
            error instanceof TransientHttpError
              ? error.retryAfterMs
              : undefined,
          onRetry: (attempt, error, delayMs) => {
            this.logger.warn("retrying request", {
              url: this.redactUrl(url),
              attempt,
              delayMs,
              reason: error instanceof Error ? error.message : "unknown",
            });
            return true;
          },
        },
      );
    } catch (error) {
      if (
        error instanceof SourceBlockedError ||
        error instanceof SourceTimeoutError ||
        error instanceof SourceUnavailableError
      ) {
        throw error;
      }

      if (error instanceof TransientHttpError) {
        if (error.httpStatus === 429) {
          throw new SourceBlockedError("Otomoto rate limited the request.", {
            httpStatus: error.httpStatus,
            url: this.redactUrl(url),
            retryable: false,
            reason: this.describeBlock(error.httpStatus),
          });
        }
        throw new SourceUnavailableError("Otomoto returned a server error.", {
          httpStatus: error.httpStatus,
          url: this.redactUrl(url),
          retryable: true,
          reason: `server error (HTTP ${error.httpStatus})`,
        });
      }

      if (error instanceof RetryableError) {
        throw new SourceUnavailableError(
          "Otomoto request failed at the network layer.",
          {
            url: this.redactUrl(url),
            retryable: true,
            reason: "network error",
          },
        );
      }

      throw error;
    }

    this.logger.debug("request completed", {
      url: this.redactUrl(url),
      status: result.status,
      bytes: result.body.length,
      durationMs: Date.now() - startedAt,
    });

    return result;
  }

  /** Performs one bounded attempt and classifies its HTTP response. */
  private async attempt(
    url: string,
    options: FetchOptions,
  ): Promise<HttpResponse> {
    const response = await this.send(url, options);

    // Challenge pages and explicit access denials are terminal even when the
    // HTTP status would otherwise be retryable.
    if (
      IMMEDIATE_BLOCKED_STATUS.has(response.status) ||
      this.looksLikeChallenge(response.body)
    ) {
      throw new SourceBlockedError("Otomoto blocked the request.", {
        httpStatus: response.status,
        url: this.redactUrl(url),
        retryable: false,
        reason: this.describeBlock(response.status),
      });
    }

    if (response.status === 408) {
      throw new SourceTimeoutError("Otomoto request timed out.", {
        httpStatus: response.status,
        url: this.redactUrl(url),
        retryable: true,
        reason: `timeout (HTTP ${response.status})`,
      });
    }

    if (response.status === 429) {
      throw new TransientHttpError(
        response.status,
        "Otomoto rate limited the request.",
        boundedRetryAfterMs(response.headers),
      );
    }

    if (isTransientServerStatus(response.status)) {
      throw new TransientHttpError(
        response.status,
        "Otomoto returned a transient server error.",
        boundedRetryAfterMs(response.headers),
      );
    }

    if (NO_PAGE_STATUS.has(response.status)) {
      // Let callers decide how to interpret "no such page" (search vs.
      // listing). These statuses are ordinary page responses, not retries.
      return response;
    }

    if (!response.ok) {
      throw new SourceUnavailableError("Otomoto rejected the request.", {
        httpStatus: response.status,
        url: this.redactUrl(url),
        retryable: false,
        reason: `HTTP ${response.status}`,
      });
    }

    return response;
  }

  private async send(
    url: string,
    options: FetchOptions,
  ): Promise<HttpResponse> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs);
    timeout.unref?.();
    if (options.signal) {
      if (options.signal.aborted) controller.abort();
      else
        options.signal.addEventListener("abort", () => controller.abort(), {
          once: true,
        });
    }

    try {
      const response = await this.fetchImpl(url, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "user-agent": this.config.userAgent,
          accept:
            "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "accept-language": "pl-PL,pl;q=0.9,en;q=0.6",
          "cache-control": "no-cache",
        },
      });

      const body = await response.text();
      return {
        status: response.status,
        ok: response.ok,
        url: response.url || url,
        body,
        headers: response.headers,
      };
    } catch (error) {
      if (isAbortError(error)) {
        throw new SourceTimeoutError("Otomoto request timed out.", {
          url: this.redactUrl(url),
          retryable: true,
          reason: `timeout after ${this.config.timeoutMs} ms`,
        });
      }
      const retryAfter = undefined;
      throw new RetryableError("Otomoto request failed at the network layer.", {
        cause: error,
        retryAfterMs: retryAfter,
      });
    } finally {
      clearTimeout(timeout);
    }
  }

  private looksLikeChallenge(body: string): boolean {
    if (body.length < 2_000) {
      const lower = body.toLowerCase();
      return CHALLENGE_MARKERS.some((marker) =>
        lower.includes(marker.toLowerCase()),
      );
    }
    return false;
  }

  private describeBlock(status: number): string {
    if (status === 429) return "rate limited (HTTP 429)";
    if (status === 403) return "forbidden (HTTP 403)";
    if (status === 401 || status === 407)
      return `authentication required (HTTP ${status})`;
    return `blocked by anti-bot protection (HTTP ${status})`;
  }

  private redactUrl(url: string): string {
    try {
      const parsed = new URL(url);
      return `${parsed.pathname}${parsed.search}`;
    } catch {
      return "<invalid-url>";
    }
  }
}

function isTransientServerStatus(status: number): boolean {
  return status >= 500 && status !== 520;
}

function boundedRetryAfterMs(headers: Headers): number | undefined {
  const retryAfterMs = getRetryAfterMsFromHeaders(headers);
  return retryAfterMs === undefined
    ? undefined
    : Math.min(retryAfterMs, MAX_RETRY_AFTER_MS);
}

function isAbortError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "AbortError" ||
      error.name === "TimeoutError" ||
      error.name === "DOMException")
  );
}

export function getRetryAfterMsFromHeaders(
  headers: Headers,
  now = Date.now(),
): number | undefined {
  return parseRetryAfter(headers.get("retry-after"), now);
}
