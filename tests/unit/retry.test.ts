import { describe, expect, it } from "vitest";
import {
  computeBackoff,
  parseRetryAfter,
  RetryableError,
  withRetry,
} from "../../src/utils/retry.js";

describe("withRetry", () => {
  it("returns the result on first success", async () => {
    const result = await withRetry(async () => "ok", {
      maxRetries: 2,
      baseDelayMs: 1,
      sleep: async () => undefined,
    });
    expect(result).toBe("ok");
  });

  it("retries retryable errors and eventually succeeds", async () => {
    let attempts = 0;
    const result = await withRetry(
      async () => {
        attempts += 1;
        if (attempts < 3) throw new RetryableError("transient");
        return "recovered";
      },
      { maxRetries: 3, baseDelayMs: 1, sleep: async () => undefined },
    );
    expect(result).toBe("recovered");
    expect(attempts).toBe(3);
  });

  it("gives up after maxRetries and rethrows", async () => {
    let attempts = 0;
    await expect(
      withRetry(
        async () => {
          attempts += 1;
          throw new RetryableError("always fails");
        },
        { maxRetries: 2, baseDelayMs: 1, sleep: async () => undefined },
      ),
    ).rejects.toThrow("always fails");
    expect(attempts).toBe(3);
  });

  it("does not retry non-retryable errors", async () => {
    let attempts = 0;
    await expect(
      withRetry(
        async () => {
          attempts += 1;
          throw new Error("fatal");
        },
        {
          maxRetries: 5,
          baseDelayMs: 1,
          sleep: async () => undefined,
          isRetryable: () => false,
        },
      ),
    ).rejects.toThrow("fatal");
    expect(attempts).toBe(1);
  });

  it("honours Retry-After from the error", async () => {
    const delays: number[] = [];
    let attempts = 0;
    await withRetry(
      async () => {
        attempts += 1;
        if (attempts === 1)
          throw new RetryableError("rate limited", { retryAfterMs: 1234 });
        return "ok";
      },
      {
        maxRetries: 2,
        baseDelayMs: 10,
        sleep: async (ms) => {
          delays.push(ms);
        },
      },
    );
    expect(delays).toEqual([1234]);
  });

  it("can be aborted via onRetry returning false", async () => {
    let attempts = 0;
    await expect(
      withRetry(
        async () => {
          attempts += 1;
          throw new RetryableError("nope");
        },
        {
          maxRetries: 5,
          baseDelayMs: 1,
          sleep: async () => undefined,
          onRetry: () => false,
        },
      ),
    ).rejects.toThrow("nope");
    expect(attempts).toBe(1);
  });
});

describe("computeBackoff", () => {
  it("grows exponentially", () => {
    expect(computeBackoff(0, 100, 10000, 0)).toBe(100);
    expect(computeBackoff(1, 100, 10000, 0)).toBe(200);
    expect(computeBackoff(2, 100, 10000, 0)).toBe(400);
  });
  it("caps at maxDelayMs", () => {
    expect(computeBackoff(10, 100, 1000, 0)).toBe(1000);
  });
});

describe("parseRetryAfter", () => {
  it("parses delta-seconds", () => {
    expect(parseRetryAfter("12")).toBe(12000);
    expect(parseRetryAfter("0")).toBe(0);
  });
  it("parses HTTP dates", () => {
    const now = Date.parse("2026-01-01T00:00:00Z");
    expect(parseRetryAfter("Thu, 01 Jan 2026 00:00:10 GMT", now)).toBe(10000);
  });
  it("returns undefined for missing or invalid values", () => {
    expect(parseRetryAfter(null)).toBeUndefined();
    expect(parseRetryAfter("soon")).toBeUndefined();
    expect(parseRetryAfter("-5")).toBeUndefined();
  });
});
