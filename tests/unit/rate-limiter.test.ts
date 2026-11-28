import { describe, expect, it } from "vitest";
import { RateLimiter } from "../../src/utils/rate-limiter.js";

function fakeClock() {
  let now = 0;
  return {
    now: () => now,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe("RateLimiter", () => {
  it("enforces the minimum interval between requests", async () => {
    const clock = fakeClock();
    const sleeps: number[] = [];
    const limiter = new RateLimiter({
      minIntervalMs: 1000,
      jitterMs: 0,
      maxConcurrent: 1,
      now: clock.now,
      sleep: async (ms) => {
        sleeps.push(ms);
        clock.advance(ms);
      },
    });

    await limiter.run(async () => undefined);
    await limiter.run(async () => undefined);

    expect(sleeps.length).toBe(1);
    expect(sleeps[0]).toBe(1000);
  });

  it("does not sleep when enough time has already elapsed", async () => {
    const clock = fakeClock();
    const sleeps: number[] = [];
    const limiter = new RateLimiter({
      minIntervalMs: 1000,
      jitterMs: 0,
      maxConcurrent: 1,
      now: clock.now,
      sleep: async (ms) => {
        sleeps.push(ms);
        clock.advance(ms);
      },
    });

    clock.advance(5000);
    await limiter.run(async () => undefined);
    expect(sleeps).toEqual([]);
  });

  it("limits concurrency", async () => {
    const clock = fakeClock();
    const limiter = new RateLimiter({
      minIntervalMs: 0,
      jitterMs: 0,
      maxConcurrent: 2,
      now: clock.now,
      sleep: async (ms) => clock.advance(ms),
    });

    let running = 0;
    let peak = 0;
    const tasks = Array.from({ length: 6 }, () =>
      limiter.run(async () => {
        running += 1;
        peak = Math.max(peak, running);
        await Promise.resolve();
        running -= 1;
      }),
    );
    await Promise.all(tasks);
    expect(peak).toBeLessThanOrEqual(2);
  });

  it("releases the slot when a task throws", async () => {
    const limiter = new RateLimiter({
      minIntervalMs: 0,
      jitterMs: 0,
      maxConcurrent: 1,
    });
    await expect(
      limiter.run(async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(limiter.activeRequests).toBe(0);
  });

  it("reports queue depth", async () => {
    const clock = fakeClock();
    const limiter = new RateLimiter({
      minIntervalMs: 1000,
      jitterMs: 0,
      maxConcurrent: 1,
      now: clock.now,
      sleep: async (ms) => clock.advance(ms),
    });
    const first = limiter.run(async () => undefined);
    const second = limiter.run(async () => undefined);
    await Promise.resolve();
    expect(limiter.queuedRequests).toBe(1);
    await Promise.all([first, second]);
    expect(limiter.queuedRequests).toBe(0);
  });
});
