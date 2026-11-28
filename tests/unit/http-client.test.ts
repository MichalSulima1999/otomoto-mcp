import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../src/config/config.js";
import { Logger } from "../../src/utils/logger.js";
import {
  OtomotoHttpClient,
  type FetchLike,
  type Sleep,
} from "../../src/otomoto/client.js";

const url = "https://www.otomoto.pl/osobowe/toyota/corolla";

function makeClient(
  fetchImpl: FetchLike,
  maxRetries = 2,
  sleep: Sleep = async () => undefined,
): OtomotoHttpClient {
  const config = {
    ...DEFAULT_CONFIG,
    timeoutMs: 1_000,
    minRequestIntervalMs: 0,
    requestJitterMs: 0,
    maxConcurrentRequests: 1,
    maxRetries,
  };
  const logger = new Logger("ERROR", () => undefined).child("test");
  return new OtomotoHttpClient(config, logger.child("http"), fetchImpl, sleep);
}

describe("OtomotoHttpClient retries", () => {
  it("retries a transient 5xx response and returns the recovery response", async () => {
    let attempts = 0;
    const fetchImpl: FetchLike = async () => {
      attempts += 1;
      return new Response(attempts === 1 ? "busy" : "ok", {
        status: attempts === 1 ? 503 : 200,
      });
    };

    const result = await makeClient(fetchImpl).get(url);

    expect(result.status).toBe(200);
    expect(result.body).toBe("ok");
    expect(attempts).toBe(2);
  });

  it("honours Retry-After on a 503 response", async () => {
    const delays: number[] = [];
    let attempts = 0;
    const fetchImpl: FetchLike = async () => {
      attempts += 1;
      return attempts === 1
        ? new Response("busy", {
            status: 503,
            headers: { "retry-after": "3" },
          })
        : new Response("ok", { status: 200 });
    };

    await makeClient(fetchImpl, 1, async (ms) => {
      delays.push(ms);
    }).get(url);

    expect(attempts).toBe(2);
    expect(delays).toEqual([3_000]);
  });

  it("retries a 429 response and honours Retry-After", async () => {
    const delays: number[] = [];
    let attempts = 0;
    const fetchImpl: FetchLike = async () => {
      attempts += 1;
      return attempts === 1
        ? new Response("rate limited", {
            status: 429,
            headers: { "retry-after": "2" },
          })
        : new Response("ok", { status: 200 });
    };

    await makeClient(fetchImpl, 1, async (ms) => {
      delays.push(ms);
    }).get(url);

    expect(attempts).toBe(2);
    expect(delays).toEqual([2_000]);
  });

  it("bounds an excessively long Retry-After delay", async () => {
    const delays: number[] = [];
    let attempts = 0;
    const fetchImpl: FetchLike = async () => {
      attempts += 1;
      return attempts === 1
        ? new Response("rate limited", {
            status: 429,
            headers: { "retry-after": "999999" },
          })
        : new Response("ok", { status: 200 });
    };

    await makeClient(fetchImpl, 1, async (ms) => {
      delays.push(ms);
    }).get(url);

    expect(attempts).toBe(2);
    expect(delays).toEqual([30_000]);
  });

  it("retries timeouts and reports SOURCE_TIMEOUT after exhaustion", async () => {
    let attempts = 0;
    const fetchImpl: FetchLike = async () => {
      attempts += 1;
      const error = new Error("timed out");
      error.name = "AbortError";
      throw error;
    };

    await expect(makeClient(fetchImpl).get(url)).rejects.toMatchObject({
      code: "SOURCE_TIMEOUT",
    });
    expect(attempts).toBe(3);
  });

  it("retries an HTTP 408 and reports SOURCE_TIMEOUT after exhaustion", async () => {
    let attempts = 0;
    const fetchImpl: FetchLike = async () => {
      attempts += 1;
      return new Response("request timeout", { status: 408 });
    };

    await expect(makeClient(fetchImpl).get(url)).rejects.toMatchObject({
      code: "SOURCE_TIMEOUT",
      details: { httpStatus: 408 },
    });
    expect(attempts).toBe(3);
  });

  it("retries network errors and reports SOURCE_UNAVAILABLE after exhaustion", async () => {
    let attempts = 0;
    const fetchImpl: FetchLike = async () => {
      attempts += 1;
      throw new TypeError("network unavailable");
    };

    await expect(makeClient(fetchImpl).get(url)).rejects.toMatchObject({
      code: "SOURCE_UNAVAILABLE",
    });
    expect(attempts).toBe(3);
  });

  it("reports SOURCE_UNAVAILABLE after transient 5xx responses are exhausted", async () => {
    let attempts = 0;
    const fetchImpl: FetchLike = async () => {
      attempts += 1;
      return new Response("unavailable", { status: 503 });
    };

    await expect(makeClient(fetchImpl).get(url)).rejects.toMatchObject({
      code: "SOURCE_UNAVAILABLE",
      details: { httpStatus: 503 },
    });
    expect(attempts).toBe(3);
  });

  it("spaces every physical retry attempt through the rate limiter", async () => {
    const starts: number[] = [];
    let attempts = 0;
    const fetchImpl: FetchLike = async () => {
      starts.push(Date.now());
      attempts += 1;
      return attempts === 1
        ? new Response("busy", { status: 503 })
        : new Response("ok", { status: 200 });
    };
    const config = {
      ...DEFAULT_CONFIG,
      timeoutMs: 1_000,
      minRequestIntervalMs: 150,
      requestJitterMs: 0,
      maxConcurrentRequests: 1,
      maxRetries: 1,
    };
    const logger = new Logger("ERROR", () => undefined).child("test");
    // Retry backoff is a no-op so the measured gap can only come from the limiter.
    const client = new OtomotoHttpClient(
      config,
      logger.child("http"),
      fetchImpl,
      async () => undefined,
    );

    const result = await client.get(url);

    expect(result.status).toBe(200);
    expect(starts).toHaveLength(2);
    expect(starts[1]! - starts[0]!).toBeGreaterThanOrEqual(120);
  });

  it("reports SOURCE_BLOCKED after 429 responses are exhausted", async () => {
    let attempts = 0;
    const fetchImpl: FetchLike = async () => {
      attempts += 1;
      return new Response("rate limited", { status: 429 });
    };

    await expect(makeClient(fetchImpl).get(url)).rejects.toMatchObject({
      code: "SOURCE_BLOCKED",
      details: { httpStatus: 429 },
    });
    expect(attempts).toBe(3);
  });
});

describe("OtomotoHttpClient terminal responses", () => {
  it.each([401, 403, 407])(
    "does not retry an immediate HTTP %s block",
    async (status) => {
      let attempts = 0;
      const fetchImpl: FetchLike = async () => {
        attempts += 1;
        return new Response("blocked", { status });
      };

      await expect(makeClient(fetchImpl).get(url)).rejects.toMatchObject({
        code: "SOURCE_BLOCKED",
        details: { httpStatus: status },
      });
      expect(attempts).toBe(1);
    },
  );

  it("does not retry an anti-bot challenge page", async () => {
    let attempts = 0;
    const fetchImpl: FetchLike = async () => {
      attempts += 1;
      return new Response("<html><body>Just a moment...</body></html>", {
        status: 200,
      });
    };

    await expect(makeClient(fetchImpl).get(url)).rejects.toMatchObject({
      code: "SOURCE_BLOCKED",
    });
    expect(attempts).toBe(1);
  });

  it.each([404, 410, 520])(
    "does not retry an ordinary HTTP %s page response",
    async (status) => {
      let attempts = 0;
      const fetchImpl: FetchLike = async () => {
        attempts += 1;
        return new Response("ordinary page", { status });
      };

      const result = await makeClient(fetchImpl).get(url);

      expect(result.status).toBe(status);
      expect(attempts).toBe(1);
    },
  );
});
