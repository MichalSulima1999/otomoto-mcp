/**
 * Retry with exponential backoff and Retry-After support.
 */

export interface RetryOptions {
  maxRetries: number;
  baseDelayMs: number;
  /** Injectable sleep for deterministic tests. */
  sleep?: (ms: number) => Promise<void>;
  /** Returns true when the error is transient and worth retrying. */
  isRetryable?: (error: unknown) => boolean;
  /** Called before each retry; return false to stop retrying. */
  onRetry?: (
    attempt: number,
    error: unknown,
    delayMs: number,
  ) => boolean | void;
  /** Extracts a server-provided retry delay in ms (e.g. Retry-After). */
  getRetryAfterMs?: (error: unknown) => number | undefined;
  /** Max backoff cap. */
  maxDelayMs?: number;
  /** Randomisation factor (0..1). */
  jitterRatio?: number;
}

const realSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    if (ms <= 0) {
      resolve();
      return;
    }
    const timer = setTimeout(resolve, ms);
    (timer as { unref?: () => void }).unref?.();
  });

const DEFAULT_MAX_DELAY_MS = 60_000;

export class RetryableError extends Error {
  readonly retryAfterMs?: number;
  readonly cause_: unknown;

  constructor(
    message: string,
    options: { retryAfterMs?: number; cause?: unknown } = {},
  ) {
    super(message);
    this.name = "RetryableError";
    this.retryAfterMs = options.retryAfterMs;
    this.cause_ = options.cause;
  }
}

/** Extracts a server-provided retry delay in ms (e.g. Retry-After). */
export function retryAfterFromError(error: unknown): number | undefined {
  return error instanceof RetryableError ? error.retryAfterMs : undefined;
}

export function computeBackoff(
  attempt: number,
  baseDelayMs: number,
  maxDelayMs = DEFAULT_MAX_DELAY_MS,
  jitterRatio = 0.25,
): number {
  const exponential = baseDelayMs * 2 ** attempt;
  const capped = Math.min(exponential, maxDelayMs);
  if (jitterRatio <= 0) return Math.round(capped);
  const jitter = capped * jitterRatio * Math.random();
  return Math.round(capped + jitter);
}

export async function withRetry<T>(
  task: () => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  const {
    maxRetries,
    baseDelayMs,
    sleep = realSleep,
    isRetryable = () => true,
    onRetry,
    getRetryAfterMs,
    maxDelayMs = DEFAULT_MAX_DELAY_MS,
    jitterRatio = 0.25,
  } = options;

  let attempt = 0;
  let lastError: unknown;

  for (;;) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      const retryable = isRetryable(error);
      if (!retryable || attempt >= maxRetries) break;

      const retryAfter = getRetryAfterMs?.(error) ?? retryAfterFromError(error);
      const delay =
        retryAfter !== undefined && retryAfter >= 0
          ? retryAfter
          : computeBackoff(attempt, baseDelayMs, maxDelayMs, jitterRatio);

      const decision = onRetry?.(attempt + 1, error, delay);
      if (decision === false) break;

      attempt += 1;
      await sleep(delay);
    }
  }

  throw lastError;
}

/** Parses a Retry-After header value (seconds or HTTP-date) into milliseconds. */
export function parseRetryAfter(
  value: string | null | undefined,
  now = Date.now(),
): number | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    if (!Number.isFinite(seconds) || seconds < 0) return undefined;
    return seconds * 1000;
  }
  // Reject values that merely look date-like but are not valid HTTP dates.
  if (!/^[A-Za-z]{3},/.test(trimmed)) return undefined;
  const dateMs = Date.parse(trimmed);
  if (Number.isNaN(dateMs)) return undefined;
  return Math.max(0, dateMs - now);
}
