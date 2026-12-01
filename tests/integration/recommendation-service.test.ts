import { afterEach, describe, expect, it } from "vitest";
import { createHarness, type Harness } from "../mocks/harness.js";
import {
  detailYarisFixture,
  sourcePageFixture,
} from "../mocks/fake-http-client.js";

describe("RecommendationService", () => {
  let h: Harness;
  afterEach(() => h?.dispose());

  it("returns a shortlist with transparent criteria and a computed total", async () => {
    h = createHarness([
      { match: "/oferta/", body: detailYarisFixture() },
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);

    const result = await h.recommendations.recommend(
      { make: "Toyota", model: "Corolla" },
      { maxPrice: 20_000, minYear: 2018, limit: 3 },
    );

    expect(result.recommendations.length).toBeGreaterThan(0);
    expect(result.recommendations.length).toBeLessThanOrEqual(3);
    const first = result.recommendations[0];
    expect(first?.rank).toBe(1);
    expect(first?.score.total).not.toBeNull();
    expect(first?.score.criteria.length).toBe(6);
    for (const criterion of first?.score.criteria ?? []) {
      expect(criterion.detail.length).toBeGreaterThan(0);
      expect(criterion.weight).toBeGreaterThanOrEqual(0);
    }
    expect(result.weights.price).toBeGreaterThan(0);
    expect(result.cohort.sampleSize).toBeGreaterThan(0);
  });

  it("keeps the ranking reproducible from the reported criterion values", async () => {
    h = createHarness([
      { match: "/oferta/", body: detailYarisFixture() },
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);

    const result = await h.recommendations.recommend(
      { make: "Toyota", model: "Corolla" },
      { limit: 5 },
    );

    for (const recommendation of result.recommendations) {
      const applicable = recommendation.score.criteria.filter(
        (criterion) => criterion.score !== null,
      );
      const weight = applicable.reduce(
        (sum, criterion) => sum + criterion.weight,
        0,
      );
      const expected =
        weight === 0
          ? null
          : Math.round(
              (applicable.reduce(
                (sum, criterion) =>
                  sum + (criterion.score ?? 0) * criterion.weight,
                0,
              ) /
                weight) *
                1000,
            ) / 1000;
      expect(recommendation.score.total).toBe(expected);
    }
  });

  it("reports listings that violate the budget instead of hiding them", async () => {
    h = createHarness([
      { match: "/oferta/", body: detailYarisFixture() },
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);

    const result = await h.recommendations.recommend(
      { make: "Toyota", model: "Corolla" },
      { maxPrice: 10_002, limit: 3 },
    );

    expect(result.skipped.reasons["above-budget"]).toBeGreaterThan(0);
    expect(result.skipped.count).toBeGreaterThan(0);
    for (const recommendation of result.recommendations) {
      expect(recommendation.listing.price).toBeLessThanOrEqual(10_002);
    }
  });

  it("does not evaluate equipment without the detail page and says so", async () => {
    h = createHarness([
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);

    const result = await h.recommendations.recommend(
      { make: "Toyota", model: "Corolla" },
      { requiredEquipment: ["webasto"], enrich: false, limit: 2 },
    );

    const equipment = result.recommendations[0]?.score.criteria.find(
      (criterion) => criterion.key === "equipment",
    );
    expect(equipment?.score).toBeNull();
    expect(equipment?.detail).toContain("detail page");
    expect(result.warnings.join(" ")).toContain("enrich=false");
    expect(result.budget.detailRequests).toBe(0);
  });

  it("attaches cited model insights and a pre-purchase checklist", async () => {
    h = createHarness([
      { match: "/oferta/", body: detailYarisFixture() },
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);

    const result = await h.recommendations.recommend(
      { make: "Toyota", model: "Yaris II" },
      { limit: 2 },
    );

    const recommendation = result.recommendations[0];
    expect(recommendation).toBeDefined();
    const risks = recommendation?.risks ?? [];
    expect(risks.length).toBeGreaterThan(0);
    for (const risk of risks) {
      expect(risk.sourceUrl).toMatch(/^https:\/\//);
      expect(risk.accessedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    expect(recommendation?.inspectionChecklist.length).toBeGreaterThan(0);
  });

  it("reports an ignored weight override instead of applying it silently", async () => {
    h = createHarness([
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);

    const result = await h.recommendations.recommend(
      { make: "Toyota", model: "Corolla" },
      { limit: 2, weights: { price: -1 } },
    );

    expect(result.weights.price).toBe(0.3);
    expect(result.warnings.join(" ")).toContain("Ignored invalid criterion");
  });

  it("keeps an offer whose make cannot be verified and says so", async () => {
    h = createHarness([
      {
        match: "/osobowe",
        // The first row does not publish a make, so the preferred-make filter
        // cannot be verified for it.
        body: sourcePageFixture(1, 64, 32, {
          url: "https://www.otomoto.pl/osobowe/oferta/test-nomake-ID00.html",
          price: 10_000,
          omitMake: true,
        }),
      },
    ]);

    const result = await h.recommendations.recommend(
      { make: "Toyota", model: "Corolla" },
      { preferredMakes: ["Toyota"], limit: 1 },
    );

    const recommendation = result.recommendations[0];
    expect(recommendation).toBeDefined();
    expect(recommendation?.listing.make).toBeUndefined();
    expect(recommendation?.warnings.join(" ")).toContain(
      "preferred-make filter could not be verified",
    );
  });

  it("does not charge a shortlist served from the cache to the budget", async () => {
    h = createHarness([
      { match: "/oferta/", body: detailYarisFixture() },
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);

    const first = await h.recommendations.recommend(
      { make: "Toyota", model: "Corolla" },
      { limit: 2 },
    );
    expect(first.budget.detailRequests).toBe(2);

    const second = await h.recommendations.recommend(
      { make: "Toyota", model: "Corolla" },
      { limit: 2 },
    );

    // The second call reuses the cached search and the cached details, so no
    // source request was needed.
    expect(second.budget.detailRequests).toBe(0);
    expect(second.recommendations.length).toBeGreaterThan(0);
  });

  it("never states that a car is safe or problem-free", async () => {
    h = createHarness([
      { match: "/oferta/", body: detailYarisFixture() },
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);

    const result = await h.recommendations.recommend(
      { make: "Toyota", model: "Corolla" },
      { limit: 3 },
    );

    const text = JSON.stringify(result).toLowerCase();
    expect(text).not.toContain("problem-free");
    expect(text).not.toContain("bezawaryjny");
    expect(text).not.toContain("the best");
  });
});
