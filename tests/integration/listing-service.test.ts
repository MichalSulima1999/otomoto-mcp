import { afterEach, describe, expect, it } from "vitest";
import { createHarness, type Harness } from "../mocks/harness.js";
import {
  detailFixture,
  realDetailFixture,
  searchFixture,
  type FakeRoute,
} from "../mocks/fake-http-client.js";
import {
  DatabaseError,
  InvalidArgumentError,
  ListingNotFoundError,
} from "../../src/errors/application-errors.js";

describe("ListingService", () => {
  let h: Harness;
  afterEach(() => h?.dispose());

  const url =
    "https://www.otomoto.pl/osobowe/oferta/toyota-corolla-IDZZZ999.html";

  it("parses a listing and returns a retrieval timestamp", async () => {
    h = createHarness([{ match: "/oferta/", body: detailFixture() }]);
    const result = await h.details.getDetails(url);
    expect(result.listing.url).toBe(url);
    expect(result.listing.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(result.listing.source).toBe("otomoto.pl");
    expect(result.cached).toBe(false);
  });

  it("rejects non-Otomoto URLs before making a request", async () => {
    h = createHarness([]);
    await expect(
      h.details.getDetails("https://example.com/listing"),
    ).rejects.toBeInstanceOf(InvalidArgumentError);
    expect(h.requests).toHaveLength(0);
  });

  it("rejects Otomoto URLs that are not listings", async () => {
    h = createHarness([]);
    await expect(
      h.details.getDetails("https://www.otomoto.pl/osobowe/bmw"),
    ).rejects.toBeInstanceOf(InvalidArgumentError);
  });

  it.each([404, 410])(
    "reports a missing listing for HTTP %s",
    async (status) => {
      h = createHarness([{ match: "/oferta/", status }]);
      await expect(h.details.getDetails(url)).rejects.toBeInstanceOf(
        ListingNotFoundError,
      );
    },
  );

  it("treats HTTP 520 as a transient source error, not a removal", async () => {
    h = createHarness([{ match: "/oferta/", status: 520 }]);

    await expect(h.details.getDetails(url)).rejects.toMatchObject({
      code: "SOURCE_UNAVAILABLE",
      details: { retryable: true },
    });

    // A transient origin error is no evidence that the listing is gone.
    const history = h.history.getHistory(url);
    expect(history.known).toBe(false);
    expect(history.events).toEqual([]);
  });

  it("keeps a known listing active after a transient origin error", async () => {
    const route: FakeRoute = { match: "/oferta/", body: detailFixture() };
    h = createHarness([route]);

    await h.details.getDetails(url);
    route.status = 520;
    route.body = "";

    await expect(h.details.getDetails(url, true)).rejects.toMatchObject({
      code: "SOURCE_UNAVAILABLE",
    });

    const history = h.history.getHistory(url);
    expect(history.status).toBe("active");
    expect(history.events.map((event) => event.kind)).toEqual(["created"]);
  });

  it("records a removal when the source stops serving a known listing", async () => {
    const route: FakeRoute = { match: "/oferta/", body: detailFixture() };
    h = createHarness([route]);

    await h.details.getDetails(url);
    route.status = 410;
    route.body = "";

    await expect(h.details.getDetails(url, true)).rejects.toBeInstanceOf(
      ListingNotFoundError,
    );

    const history = h.history.getHistory(url);
    expect(history.status).toBe("removed");
    expect(history.events.map((event) => event.kind)).toEqual([
      "created",
      "removed",
    ]);
  });

  it("reports an unknown listing as not observed by this server", () => {
    h = createHarness([]);

    const history = h.history.getHistory(url);

    expect(history.known).toBe(false);
    expect(history.status).toBe("unknown");
    expect(history.events).toEqual([]);
    expect(history.note).toContain("only what this server observed");
  });

  it("caches details and reports age", async () => {
    h = createHarness([{ match: "/oferta/", body: detailFixture() }]);
    await h.details.getDetails(url);
    const second = await h.details.getDetails(url);
    expect(second.cached).toBe(true);
    expect(second.cacheAgeMs).not.toBeNull();
    expect(h.requests).toHaveLength(1);
  });

  it("detects changed listing content between retrievals", async () => {
    let price = 78000;
    const route: FakeRoute = { match: "/oferta/", body: "" };
    route.body = detailFixture().replace(
      '"value":"78000"',
      `"value":"${price}"`,
    );
    h = createHarness([route]);

    await h.details.getDetails(url);

    price = 75000;
    route.body = detailFixture().replace(
      '"value":"78000"',
      `"value":"${price}"`,
    );

    const second = await h.details.getDetails(url, true);
    expect(second.listing.price).toBe(75000);
    expect(second.warnings.join(" ")).toMatch(/Price changed/i);
  });

  it("does not call a detail page richer than a search teaser a seller change", async () => {
    const sparseSearch = searchFixture()
      .replaceAll("IDAAA111", "IDZZZ999")
      .replaceAll('\\"id\\":\\"111\\"', '\\"id\\":\\"source-999\\"');
    h = createHarness([
      { match: "/oferta/", body: detailFixture() },
      { match: "/osobowe", body: sparseSearch },
    ]);

    await h.search.search({
      make: "Toyota",
      model: "Corolla",
      forceRefresh: true,
    });
    const stored = h.listings.findByUrl(url);
    expect(stored?.provenance).toBe("search");

    const result = await h.details.getDetails(url, true);

    expect(result.warnings.join(" ")).toContain("enriched by the detail page");
    expect(result.warnings.join(" ")).not.toContain(
      "Listing changed since the last observation",
    );
  });

  it("reports a real change between two detail observations", async () => {
    let price = 78000;
    const route: FakeRoute = { match: "/oferta/", body: "" };
    route.body = detailFixture().replace(
      '"value":"78000"',
      `"value":"${price}"`,
    );
    h = createHarness([route]);

    await h.details.getDetails(url);

    price = 75000;
    route.body = detailFixture().replace(
      '"value":"78000"',
      `"value":"${price}"`,
    );
    route.body = route.body.replace(
      "Auto zadbane",
      "Auto zadbane i serwisowane",
    );

    const second = await h.details.getDetails(url, true);

    expect(second.warnings.join(" ")).toContain(
      "Listing changed since the last observation",
    );
    expect(second.warnings.join(" ")).toMatch(/Price changed/i);
  });

  it("does not let a later sparse search erase enriched detail data", async () => {
    const sparseSearch = searchFixture()
      .replaceAll("IDAAA111", "IDZZZ999")
      .replaceAll('\\"id\\":\\"111\\"', '\\"id\\":\\"source-999\\"')
      .replace("78000", "75000");
    h = createHarness([
      { match: "/oferta/", body: detailFixture() },
      { match: "/osobowe", body: sparseSearch },
    ]);

    await h.details.getDetails(url);
    await h.search.search({
      make: "Toyota",
      model: "Corolla",
      forceRefresh: true,
    });

    const stored = h.listings.findByUrl(url);
    expect(stored?.payload.description).toContain("Auto zadbane");
    expect(stored?.payload.images.length).toBe(3);
    expect(stored?.payload.equipment.length).toBeGreaterThan(0);
    expect(stored?.payload.price).toBe(75000);
    expect(stored?.provenance).toBe("detail");
    expect(stored?.sourceId).toBe("source-999");
    const sameUrlRows = h.db
      .prepare("SELECT COUNT(*) AS c FROM listings WHERE url = ?")
      .get(url) as { c: number };
    expect(sameUrlRows.c).toBe(1);
  });

  it("does not report a persisted detail change when persistence fails", async () => {
    h = createHarness([{ match: "/oferta/", body: detailFixture() }]);
    h.db.exec(`
      CREATE TRIGGER reject_listing_insert
      BEFORE INSERT ON listings
      BEGIN
        SELECT RAISE(FAIL, 'listing write failed');
      END;
    `);

    await expect(h.details.getDetails(url)).rejects.toMatchObject({
      code: "DATABASE_FAILURE",
      details: { operation: "listings.upsert" },
    });
    await expect(h.details.getDetails(url)).rejects.toBeInstanceOf(
      DatabaseError,
    );
  });

  it("parses the real fixture without warnings", async () => {
    h = createHarness([{ match: "/oferta/", body: realDetailFixture() }]);
    const result = await h.details.getDetails(
      "https://www.otomoto.pl/osobowe/oferta/bmw-seria-3-ID6Ik9jY.html",
    );
    expect(result.warnings).toEqual([]);
    expect(result.listing.sellerType).toBe("professional");
    expect(result.listing.generation).toBe("F30/F31 (2012-2020)");
  });
});
