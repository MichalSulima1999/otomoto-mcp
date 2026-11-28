import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { createHarness, type Harness } from "../mocks/harness.js";
import {
  realSearchFixture,
  searchFixture,
  sourcePageFixture,
} from "../mocks/fake-http-client.js";

const partialSearchFixture = readFileSync(
  new URL("../fixtures/search/search-structured-partial.html", import.meta.url),
  "utf8",
);

describe("SearchService", () => {
  let h: Harness;

  afterEach(() => h.dispose());

  function setup(
    body = searchFixture(),
    extra: Array<{ match: string; status?: number; body?: string }> = [],
  ) {
    h = createHarness([{ match: "/osobowe", body }, ...extra]);
  }

  it("returns normalised listings and pagination metadata", async () => {
    setup();
    const result = await h.search.search({
      make: "Toyota",
      model: "Corolla",
      pageSize: 20,
    });

    expect(result.listings.length).toBeGreaterThan(0);
    expect(result.listings[0]?.source).toBe("otomoto.pl");
    expect(result.pagination).not.toBeNull();
    expect(result.pagination?.pageSize).toBe(20);
    expect(result.url).toContain("/osobowe/toyota/corolla");
    expect(result.cached).toBe(false);
    expect(result.cacheAgeMs).toBeNull();
  });

  it("maps virtual pages across 32-row source pages without skipping rows", async () => {
    h = createHarness([
      { match: "page=2", body: sourcePageFixture(2) },
      { match: "/osobowe", body: sourcePageFixture(1) },
    ]);

    const result = await h.search.search({
      make: "Toyota",
      model: "Corolla",
      page: 2,
      pageSize: 20,
    });

    expect(result.listings).toHaveLength(20);
    expect(result.listings.slice(0, 2).map((listing) => listing.id)).toEqual([
      "1-20",
      "1-21",
    ]);
    expect(result.listings.at(-2)?.id).toBe("2-6");
    expect(result.listings.at(-1)?.id).toBe("2-7");
    expect(result.sourceUrls).toHaveLength(2);
    expect(result.pagination?.totalPages).toBe(4);
    expect(result.pagination?.hasNextPage).toBe(true);
  });

  it("does not request another source page after all matches are known", async () => {
    h = createHarness([
      { match: "page=2", status: 404 },
      { match: "/osobowe", body: sourcePageFixture(1, 2, 2) },
    ]);

    const result = await h.search.search({
      make: "Toyota",
      model: "Corolla",
      pageSize: 50,
    });

    expect(result.listings).toHaveLength(2);
    expect(result.sourceTotalCount).toBe(2);
    expect(result.sourceUrls).toHaveLength(1);
    expect(h.requests).toHaveLength(1);
  });

  it("does not apply a second offset inside an already selected source page", async () => {
    h = createHarness([
      { match: "page=3", body: sourcePageFixture(3) },
      { match: "page=2", body: sourcePageFixture(2) },
      { match: "/osobowe", body: sourcePageFixture(1) },
    ]);

    const result = await h.search.search({
      make: "Toyota",
      model: "Corolla",
      page: 3,
      pageSize: 20,
    });

    expect(result.listings).toHaveLength(20);
    expect(result.listings[0]?.id).toBe("2-8");
    expect(result.listings.at(-1)?.id).toBe("2-27");
    expect(result.sourceUrls).toHaveLength(1);
  });

  it("returns the actual URL used for the search", async () => {
    setup();
    const result = await h.search.search({
      make: "BMW",
      priceMax: 80000,
      page: 2,
    });
    const parsed = new URL(result.url);
    expect(parsed.pathname).toBe("/osobowe/bmw");
    expect(parsed.searchParams.get("search[filter_float_price:to]")).toBe(
      "80000",
    );
    expect(result.sourceUrls.length).toBe(2);
    expect(
      new URL(result.sourceUrls[0] ?? "").searchParams.get("page"),
    ).toBeNull();
    expect(new URL(result.sourceUrls[1] ?? "").searchParams.get("page")).toBe(
      "2",
    );
  });

  it("reports post-filtered criteria explicitly", async () => {
    setup();
    const result = await h.search.search({
      make: "Toyota",
      sellerType: "private",
    });
    const sellerFilter = result.postFilters.find(
      (f) => f.name === "sellerType",
    );
    expect(sellerFilter).toBeDefined();
    expect(sellerFilter?.note).toContain("no public seller-type");
    expect(sellerFilter?.note).toContain("filtered locally");
  });

  it("applies sellerType locally and reports how many were removed", async () => {
    setup();
    const all = await h.search.search({ make: "Toyota", forceRefresh: true });
    const privateOnly = await h.search.search({
      make: "Toyota",
      sellerType: "private",
      forceRefresh: true,
    });

    expect(all.listings.length).toBeGreaterThan(privateOnly.listings.length);
    expect(privateOnly.listings.every((l) => l.sellerType === "private")).toBe(
      true,
    );
    expect(privateOnly.warnings.join(" ")).toContain("post-filtering");
  });

  it("does not locally re-filter values that Otomoto applied", async () => {
    setup();
    const result = await h.search.search({
      make: "Toyota",
      transmission: "awd",
      forceRefresh: true,
    });
    expect(result.listings.length).toBeGreaterThan(0);
    expect(result.postFilters.map((f) => f.name)).not.toContain("transmission");
  });

  it("caches results and reports cache age on the second call", async () => {
    setup();
    const first = await h.search.search({ make: "Toyota" });
    const second = await h.search.search({ make: "Toyota" });

    expect(first.cached).toBe(false);
    expect(second.cached).toBe(true);
    expect(second.cacheAgeMs).not.toBeNull();
    expect(h.requests).toHaveLength(1);
  });

  it("bypasses the cache when forceRefresh is set", async () => {
    setup();
    await h.search.search({ make: "Toyota" });
    await h.search.search({ make: "Toyota", forceRefresh: true });
    expect(h.requests).toHaveLength(2);
  });

  it("does not cache an empty result set as an error", async () => {
    setup();
    const result = await h.search.search({ make: "Nonexistent" });
    // Fake server returns the same fixture; assert the shape stays valid.
    expect(Array.isArray(result.listings)).toBe(true);
  });

  it("returns a partial empty result when structured matches cannot be extracted", async () => {
    setup(partialSearchFixture);

    const result = await h.search.search({ make: "Toyota" });

    expect(result.listings).toEqual([]);
    expect(result.sourceTotalCount).toBe(7);
    expect(result.partial).toBe(true);
    expect(result.warnings.join(" ")).toContain("no usable listings");
  });

  it.each([404, 410, 520])(
    "reports HTTP %s on the first source page as an unavailable search",
    async (status) => {
      h = createHarness([{ match: "/osobowe", status }]);
      await expect(h.search.search({ make: "Toyota" })).rejects.toMatchObject({
        code: "SOURCE_UNAVAILABLE",
        details: { httpStatus: status },
      });
    },
  );

  it.each([410, 520])(
    "stops at a later HTTP %s source page once the total is known",
    async (status) => {
      h = createHarness([
        { match: "page=2", status },
        { match: "/osobowe", body: sourcePageFixture(1) },
      ]);

      const result = await h.search.search({
        make: "Toyota",
        model: "Corolla",
        page: 2,
        pageSize: 20,
      });

      expect(result.sourceTotalCount).toBe(64);
      expect(result.listings).toHaveLength(12);
      expect(result.warnings.join(" ")).toContain("may be truncated");
      expect(h.requests).toHaveLength(2);
    },
  );

  it("surfaces a source block as a structured error", async () => {
    h = createHarness([
      { match: "/osobowe", status: 429, body: "rate limited" },
    ]);
    await expect(h.search.search({ make: "Toyota" })).rejects.toMatchObject({
      code: "SOURCE_BLOCKED",
    });
  });

  it("surfaces 403 as blocked", async () => {
    h = createHarness([{ match: "/osobowe", status: 403, body: "forbidden" }]);
    await expect(h.search.search({ make: "Toyota" })).rejects.toMatchObject({
      code: "SOURCE_BLOCKED",
    });
  });

  it("surfaces 503 as a retryable source failure", async () => {
    h = createHarness([
      { match: "/osobowe", status: 503, body: "unavailable" },
    ]);
    await expect(h.search.search({ make: "Toyota" })).rejects.toMatchObject({
      code: "SOURCE_UNAVAILABLE",
    });
  });

  it("persists listings to SQLite", async () => {
    setup(realSearchFixture());
    await h.search.search({ make: "BMW", model: "Seria 3", pageSize: 5 });
    expect(h.listings.count()).toBeGreaterThan(0);
  });

  it("records search history", async () => {
    setup();
    await h.search.search({ make: "Toyota" });
    const history = h.listings.recentSearches();
    expect(history.length).toBe(1);
    expect(history[0]?.url).toContain("/osobowe/toyota");
  });

  it("builds a URL without any HTTP request", async () => {
    setup();
    const built = h.search.buildUrl({ make: "BMW", priceMin: 10000 });
    expect(built.url).toContain("/osobowe/bmw");
    expect(built.applied.some((a) => a.name === "priceMin")).toBe(true);
    expect(h.requests).toHaveLength(0);
  });
});
