import { afterEach, describe, expect, it } from "vitest";
import { createHarness, type Harness } from "../mocks/harness.js";
import {
  detailFixture,
  detailYarisFixture,
  sourcePageFixture,
} from "../mocks/fake-http-client.js";

interface FixtureDetail {
  key: string;
  value: string;
}

interface FixtureAdvert {
  images: { photos: unknown[] };
  equipment: Array<{ key: string; label: string; values: unknown[] }>;
  details: FixtureDetail[];
  parametersDict: Record<string, unknown>;
}

/**
 * Rewrites the detail fixture: the parts listed in `drop` are removed, so the
 * parsed listing publishes nothing about them.
 */
function detailFixtureWithout(
  drop: {
    details?: string[];
    parameters?: string[];
    photos?: boolean;
    equipment?: boolean;
  } = {},
): string {
  const html = detailFixture();
  const match = html.match(
    /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/,
  );
  if (!match?.[1]) throw new Error("the detail fixture has no payload");
  const payload = JSON.parse(match[1]) as {
    props: { pageProps: { advert: FixtureAdvert } };
  };
  const advert = payload.props.pageProps.advert;
  if (drop.photos) advert.images.photos = [];
  if (drop.equipment) advert.equipment = [];
  if (drop.details) {
    advert.details = advert.details.filter(
      (detail) => !drop.details?.includes(detail.key),
    );
  }
  if (drop.parameters) {
    for (const key of drop.parameters) delete advert.parametersDict[key];
  }
  return html.replace(match[1], JSON.stringify(payload));
}

/** A detail page that publishes a single equipment value. */
function detailFixtureWithEquipment(values: string[]): string {
  const html = detailFixture();
  const match = html.match(
    /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/,
  );
  if (!match?.[1]) throw new Error("the detail fixture has no payload");
  const payload = JSON.parse(match[1]) as {
    props: {
      pageProps: {
        advert: {
          equipment: Array<{
            key: string;
            label: string;
            values: Array<{ key: string; label: string }>;
          }>;
        };
      };
    };
  };
  payload.props.pageProps.advert.equipment = [
    {
      key: "audio",
      label: "Audio",
      values: values.map((value, index) => ({
        key: `v${index}`,
        label: value,
      })),
    },
  ];
  return html.replace(match[1], JSON.stringify(payload));
}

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

  it("does not score equipment that the listing does not publish", async () => {
    h = createHarness([
      {
        match: "/oferta/",
        // The page publishes no equipment entries at all.
        body: detailFixtureWithout({ equipment: true }),
      },
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);

    const result = await h.recommendations.recommend(
      { make: "Toyota", model: "Corolla" },
      { requiredEquipment: ["ESP"], limit: 1 },
    );

    const equipment = result.recommendations[0]?.score.criteria.find(
      (criterion) => criterion.key === "equipment",
    );
    // A missing equipment list is not evidence that the car lacks the item.
    expect(equipment?.score).toBeNull();
    expect(equipment?.detail).toContain("publishes no equipment");
  });

  it("does not score documentation that the listing does not publish", async () => {
    h = createHarness([
      {
        match: "/oferta/",
        // The page publishes no documentation fields at all.
        body: detailFixtureWithout({
          photos: true,
          details: [
            "vin",
            "service_record",
            "has_registration",
            "no_accident",
            "damaged",
          ],
          parameters: ["has_vin"],
        }),
      },
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);

    const result = await h.recommendations.recommend(
      { make: "Toyota", model: "Corolla" },
      { limit: 1 },
    );

    const documentation = result.recommendations[0]?.score.criteria.find(
      (criterion) => criterion.key === "documentation",
    );
    expect(documentation?.score).toBeNull();
    expect(documentation?.detail).toContain("no documentation fields");
  });

  it("scores only the documentation signals the listing publishes", async () => {
    h = createHarness([
      {
        match: "/oferta/",
        // The page publishes the accident information and the photos, but
        // says nothing about the VIN, the registration or the service book.
        body: detailFixtureWithout({
          details: ["vin", "service_record", "has_registration"],
          parameters: ["has_vin"],
        }),
      },
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);

    const result = await h.recommendations.recommend(
      { make: "Toyota", model: "Corolla" },
      { limit: 1 },
    );

    const documentation = result.recommendations[0]?.score.criteria.find(
      (criterion) => criterion.key === "documentation",
    );
    // Two of the five signals are published and both are present; the three
    // unpublished ones do not count as missing documentation.
    expect(documentation?.score).toBe(1);
    expect(documentation?.detail).toContain("2/2");
    expect(documentation?.detail).toContain("not published");
  });

  it("matches equipment on whole words only", async () => {
    h = createHarness([
      {
        match: "/oferta/",
        body: detailFixtureWithEquipment(["Radiotelefon"]),
      },
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);

    const result = await h.recommendations.recommend(
      { make: "Toyota", model: "Corolla" },
      { requiredEquipment: ["radio"], limit: 1 },
    );

    const equipment = result.recommendations[0]?.score.criteria.find(
      (criterion) => criterion.key === "equipment",
    );
    // "radio" is only a prefix of "radiotelefon", so it is not published.
    expect(equipment?.score).toBe(0);
    expect(equipment?.detail).toContain("radio");
  });

  it("does not charge a cached search to the request budget", async () => {
    h = createHarness([
      { match: "/oferta/", body: detailYarisFixture() },
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);

    const first = await h.recommendations.recommend(
      { make: "Toyota", model: "Corolla" },
      { limit: 1 },
    );
    expect(first.budget.searchRequests).toBeGreaterThan(0);

    const second = await h.recommendations.recommend(
      { make: "Toyota", model: "Corolla" },
      { limit: 1 },
    );

    // The second call was served from the cache, so no source request was made.
    expect(second.budget.searchRequests).toBe(0);
  });

  it("reports the offers dropped because the shortlist was already full", async () => {
    h = createHarness([
      { match: "/oferta/", body: detailYarisFixture() },
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);

    const result = await h.recommendations.recommend(
      { make: "Toyota", model: "Corolla" },
      { limit: 2 },
    );

    expect(result.recommendations).toHaveLength(2);
    expect(result.skipped.droppedByCut).toBe(30);
  });

  it("reports a preference that overrode a search filter", async () => {
    h = createHarness([
      { match: "/oferta/", body: detailYarisFixture() },
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);

    const result = await h.recommendations.recommend(
      { make: "Toyota", model: "Corolla", priceMax: 20_000 },
      { maxPrice: 12_000, limit: 2 },
    );

    expect(result.warnings.join(" ")).toContain("priceMax");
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
