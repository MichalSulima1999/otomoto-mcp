/**
 * Minimal promise-based concurrency gate + spacing rate limiter.
 *
 * The default policy is intentionally conservative: one request at a time with a
 * configurable minimum gap plus random jitter, so we never hammer Otomoto.
 */

export interface RateLimiterOptions {
  minIntervalMs: number;
  jitterMs: number;
  maxConcurrent: number;
  /** Injectable clock/sleep for deterministic tests. */
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

const realSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    if (ms <= 0) {
      resolve();
      return;
    }
    const timer = setTimeout(resolve, ms);
    // Do not keep the process alive just for rate limiting.
    (timer as { unref?: () => void }).unref?.();
  });

export class RateLimiter {
  private readonly minIntervalMs: number;
  private readonly jitterMs: number;
  private readonly maxConcurrent: number;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;

  private lastStart = Number.NEGATIVE_INFINITY;
  private active = 0;
  private readonly queue: Array<() => void> = [];

  constructor(options: RateLimiterOptions) {
    this.minIntervalMs = Math.max(0, options.minIntervalMs);
    this.jitterMs = Math.max(0, options.jitterMs);
    this.maxConcurrent = Math.max(1, Math.trunc(options.maxConcurrent));
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? realSleep;
  }

  get activeRequests(): number {
    return this.active;
  }

  get queuedRequests(): number {
    return this.queue.length;
  }

  /** Acquire a slot, waiting for both the concurrency limit and the minimum gap. */
  async acquire(): Promise<void> {
    if (this.active >= this.maxConcurrent) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.active += 1;

    const elapsed = this.now() - this.lastStart;
    const jitter =
      this.jitterMs > 0 ? Math.floor(Math.random() * (this.jitterMs + 1)) : 0;
    const waitMs = this.minIntervalMs + jitter - elapsed;
    if (waitMs > 0) {
      await this.sleep(waitMs);
    }
    this.lastStart = this.now();
  }

  release(): void {
    this.active = Math.max(0, this.active - 1);
    const next = this.queue.shift();
    if (next) next();
  }

  /** Runs `task` while holding a rate-limited slot. */
  async run<T>(task: () => Promise<T>): Promise<T> {
    await this.acquire();
    try {
      return await task();
    } finally {
      this.release();
    }
  }
}
