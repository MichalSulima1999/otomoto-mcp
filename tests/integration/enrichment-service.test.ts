import { afterEach, describe, expect, it } from "vitest";
import { createHarness, type Harness } from "../mocks/harness.js";
import { detailFixture } from "../mocks/fake-http-client.js";

const firstUrl =
  "https://www.otomoto.pl/osobowe/oferta/toyota-yaris-IDFIRST.html";
const secondUrl =
  "https://www.otomoto.pl/osobowe/oferta/honda-jazz-IDSECOND.html";

describe("EnrichmentService", () => {
  let h: Harness;
  afterEach(() => h?.dispose());

  it("resolves every URL and reports the request budget", async () => {
    h = createHarness([{ match: "/oferta/", body: detailFixture() }]);

    const result = await h.enrichment.enrich([firstUrl, secondUrl]);

    expect(result.succeeded).toBe(2);
    expect(result.failed).toBe(0);
    expect(result.budget.requested).toBe(2);
    expect(result.budget.detailRequests).toBe(2);
    expect(result.budget.maxUrls).toBe(10);
    expect(result.results[0]?.ok).toBe(true);
  });

  it("keeps a failing URL from failing the whole batch", async () => {
    h = createHarness([{ match: "IDFIRST", body: detailFixture() }]);

    const result = await h.enrichment.enrich([
      firstUrl,
      "https://www.otomoto.pl/osobowe/oferta/missing-IDGONE.html",
    ]);

    expect(result.succeeded).toBe(1);
    expect(result.failed).toBe(1);
    const failure = result.results[1];
    expect(failure?.ok).toBe(false);
    if (failure?.ok === false) {
      expect(failure.code).toBe("LISTING_NOT_FOUND");
      expect(failure.retryable).toBe(false);
    }
    expect(result.warnings.join(" ")).toContain("could not be resolved");
  });

  it("rejects a batch that exceeds the URL budget", async () => {
    h = createHarness([]);

    const urls = Array.from(
      { length: 11 },
      (_, index) =>
        `https://www.otomoto.pl/osobowe/oferta/offer-${index}-ID${index}.html`,
    );

    await expect(h.enrichment.enrich(urls)).rejects.toMatchObject({
      code: "INVALID_ARGUMENT",
    });
    expect(h.requests).toHaveLength(0);
  });

  it("rejects a URL that does not belong to Otomoto", async () => {
    h = createHarness([{ match: "IDFIRST", body: detailFixture() }]);

    const result = await h.enrichment.enrich([
      firstUrl,
      "https://example.com/oferta/other.html",
    ]);

    expect(result.succeeded).toBe(1);
    expect(result.failed).toBe(1);
    const failure = result.results[1];
    if (failure?.ok === false) {
      expect(failure.code).toBe("INVALID_ARGUMENT");
    }
    // The URL was rejected locally, so no source request was spent on it.
    expect(result.budget.detailRequests).toBe(1);
    expect(h.requests).toHaveLength(1);
  });

  it("does not charge a listing served from the cache to the budget", async () => {
    h = createHarness([{ match: "/oferta/", body: detailFixture() }]);

    await h.enrichment.enrich([firstUrl]);
    const requestsAfterFirst = h.requests.length;

    const result = await h.enrichment.enrich([firstUrl, secondUrl]);

    // The first URL is a cache hit, so only the second one costs a request.
    expect(result.results[0]?.cached).toBe(true);
    expect(result.budget.detailRequests).toBe(1);
    expect(h.requests.length).toBe(requestsAfterFirst + 1);
  });
});
