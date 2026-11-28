import { afterEach, describe, expect, it } from "vitest";
import { createHarness, type Harness } from "../mocks/harness.js";
import { searchFixture, sourcePageFixture } from "../mocks/fake-http-client.js";

describe("StatisticsService", () => {
  let h: Harness;
  afterEach(() => h?.dispose());

  it("computes statistics from the observed sample and labels it clearly", async () => {
    h = createHarness([{ match: "/osobowe", body: searchFixture() }]);
    const stats = await h.statistics.compute(
      { make: "Toyota", model: "Corolla" },
      50,
    );

    expect(stats.sampleSize).toBeGreaterThan(0);
    expect(stats.sourceTotalCount).toBe(1234);
    expect(stats.note).toContain("observed sample");
    expect(stats.note).toContain("not as the entire Polish market");
  });

  it("collects the requested sample across multiple 32-row source pages", async () => {
    h = createHarness([
      { match: "page=2", body: sourcePageFixture(2) },
      { match: "/osobowe", body: sourcePageFixture(1) },
    ]);
    const stats = await h.statistics.compute(
      { make: "Toyota", model: "Corolla" },
      50,
    );

    expect(stats.sampleSize).toBe(50);
    expect(h.requests).toHaveLength(2);
  });

  it("caches statistics for the default TTL", async () => {
    h = createHarness([{ match: "/osobowe", body: searchFixture() }]);
    await h.statistics.compute({ make: "Toyota" }, 20);
    const calls = h.requests.length;
    await h.statistics.compute({ make: "Toyota" }, 20);
    expect(h.requests.length).toBe(calls);
  });

  it("does not let forceRefresh create a separate cache entry", async () => {
    h = createHarness([{ match: "/osobowe", body: searchFixture() }]);
    const forced = await h.statistics.compute(
      { make: "Toyota", forceRefresh: true },
      20,
    );
    const requests = h.requests.length;

    const normal = await h.statistics.compute({ make: "Toyota" }, 20);

    expect(normal.retrievedAt).toBe(forced.retrievedAt);
    expect(h.requests.length).toBe(requests);
  });
});
