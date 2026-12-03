import { afterEach, describe, expect, it } from "vitest";
import { createHarness, type Harness } from "../mocks/harness.js";
import { sourcePageFixture, detailFixture } from "../mocks/fake-http-client.js";
import type { CarListing } from "../../src/otomoto/types.js";

const subjectUrl =
  "https://www.otomoto.pl/osobowe/oferta/toyota-corolla-IDMKT1.html";

function subjectListing(overrides: Partial<CarListing> = {}): CarListing {
  return {
    id: "subject-1",
    url: subjectUrl,
    title: "Toyota Corolla",
    price: 10_005,
    currency: "PLN",
    make: "Toyota",
    model: "Corolla",
    year: 2020,
    mileage: 100_000,
    fuelType: "petrol",
    gearbox: "manual",
    bodyType: "hatchback",
    transmission: "fwd",
    images: [],
    equipment: [],
    retrievedAt: "2026-01-01T00:00:00.000Z",
    source: "otomoto.pl",
    ...overrides,
  };
}

describe("MarketPositionService", () => {
  let h: Harness;
  afterEach(() => h?.dispose());

  it("places a listing inside a comparable cohort", async () => {
    h = createHarness([
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);
    h.listings.upsert(subjectListing(), 1_000);

    const result = await h.marketPosition.compute(subjectUrl);

    expect(result.cohort.sampleSize).toBe(32);
    expect(result.cohort.pricedSampleSize).toBe(32);
    expect(result.cohort.sourceTotalCount).toBe(64);
    expect(result.cohort.sourceRequests).toBeGreaterThan(0);
    expect(result.cohort.missingFields).toEqual([]);
    // Six cohort offers cost 10 000-10 005 PLN, so the subject sits at the
    // 6/32 price percentile of the observed sample.
    expect(result.price.percentile).toBeCloseTo(6 / 32, 5);
    expect(result.price.rating).toBe("below_market");
    // The sample is 10 000..10 031 PLN, so the median is the mean of the two
    // middle observations (10 015 and 10 016), rounded to whole PLN.
    expect(result.price.median).toBe(10_016);
    expect(result.confidence).toBe("high");
    expect(result.listing.source).toBe("stored_observation");
  });

  it("excludes the listing itself from its own comparable cohort", async () => {
    h = createHarness([
      {
        match: "/osobowe",
        // The first source row is the subject listing itself, at the same
        // price the stored observation carries.
        body: sourcePageFixture(1, 64, 32, { url: subjectUrl, price: 10_005 }),
      },
    ]);
    h.listings.upsert(subjectListing(), 1_000);

    const result = await h.marketPosition.compute(subjectUrl);

    expect(result.cohort.sampleSize).toBe(31);
    expect(result.cohort.pricedSampleSize).toBe(31);
    // Without the exclusion the subject price would be counted twice and the
    // percentile would be 6/32 instead of 5/31.
    expect(result.price.percentile).toBeCloseTo(5 / 31, 5);
    expect(result.warnings.join(" ")).toContain("excluded from the comparable");
  });

  it("reports a missing cohort explicitly when make and model are unknown", async () => {
    h = createHarness([
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);
    h.listings.upsert(
      subjectListing({ make: undefined, model: undefined }),
      1_000,
    );

    const result = await h.marketPosition.compute(subjectUrl);

    expect(result.cohort.sampleSize).toBe(0);
    expect(result.price.rating).toBe("unknown");
    expect(result.price.percentile).toBeNull();
    expect(result.cohort.missingFields).toContain("make");
    expect(result.warnings.join(" ")).toContain("make and model");
    expect(h.requests).toHaveLength(0);
  });

  it("warns when the comparable sample is too small to be conclusive", async () => {
    h = createHarness([
      { match: "/osobowe", body: sourcePageFixture(1, 4, 3) },
    ]);
    h.listings.upsert(subjectListing(), 1_000);

    const result = await h.marketPosition.compute(subjectUrl);

    expect(result.cohort.pricedSampleSize).toBe(3);
    expect(result.confidence).toBe("low");
    expect(result.warnings.join(" ")).toContain("small");
  });

  it("uses the live listing when the caller asks for a fresh observation", async () => {
    h = createHarness([
      { match: "/oferta/", body: detailFixture() },
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);
    h.listings.upsert(subjectListing({ price: 10_005 }), 1_000);

    const result = await h.marketPosition.compute(subjectUrl, true);

    expect(result.listing.source).toBe("live_detail");
  });

  it("caches the result and reuses it for the same listing", async () => {
    h = createHarness([
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);
    h.listings.upsert(subjectListing(), 1_000);

    await h.marketPosition.compute(subjectUrl);
    const requests = h.requests.length;
    const second = await h.marketPosition.compute(subjectUrl);

    expect(second.retrievedAt).toBeTruthy();
    expect(h.requests.length).toBe(requests);
  });

  it("replaces the cached result after a forced refresh", async () => {
    h = createHarness([
      { match: "/oferta/", body: detailFixture() },
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);
    h.listings.upsert(subjectListing(), 1_000);

    const first = await h.marketPosition.compute(subjectUrl);
    expect(first.listing.source).toBe("stored_observation");

    const fresh = await h.marketPosition.compute(subjectUrl, true);
    expect(fresh.listing.source).toBe("live_detail");

    const requestsAfterRefresh = h.requests.length;
    const afterRefresh = await h.marketPosition.compute(subjectUrl);

    // The forced computation replaced the cached entry, so the next call
    // serves it instead of the older stored observation.
    expect(afterRefresh.listing.source).toBe("live_detail");
    expect(h.requests.length).toBe(requestsAfterRefresh);
  });

  it("labels a detail read served from the cache as a stored observation", async () => {
    h = createHarness([
      { match: "/oferta/", body: detailFixture() },
      { match: "/osobowe", body: sourcePageFixture(1, 64, 32) },
    ]);

    // The detail page is read once and cached, but the listing itself is not
    // stored, so the market position has to read the detail page.
    await h.details.getDetails(subjectUrl);
    h.listings.markRemoved(subjectUrl);
    h.db.prepare("DELETE FROM listings WHERE url = ?").run(subjectUrl);

    const result = await h.marketPosition.compute(subjectUrl);

    // The cached detail is not a live observation.
    expect(result.listing.source).toBe("stored_observation");
  });
});
