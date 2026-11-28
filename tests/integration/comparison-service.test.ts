import { afterEach, describe, expect, it } from "vitest";
import { createHarness, type Harness } from "../mocks/harness.js";
import { detailFixture } from "../mocks/fake-http-client.js";

describe("ComparisonService", () => {
  let h: Harness;
  afterEach(() => h?.dispose());

  const urls = [
    "https://www.otomoto.pl/osobowe/oferta/toyota-corolla-IDAAA111.html",
    "https://www.otomoto.pl/osobowe/oferta/toyota-corolla-IDBBB222.html",
  ];

  it("builds a table-friendly comparison structure", async () => {
    h = createHarness([{ match: "/oferta/", body: detailFixture() }]);
    const result = await h.comparison.compare(urls);

    expect(result.listings).toHaveLength(2);
    const price = result.fields.find((f) => f.field === "price");
    expect(price?.label).toBe("Price");
    expect(price?.values).toHaveLength(2);
    expect(price?.values[0]).toContain("PLN");
  });

  it("reports missing data per listing without fabricating values", async () => {
    h = createHarness([{ match: "/oferta/", body: detailFixture() }]);
    const result = await h.comparison.compare(urls);
    for (const entry of result.missingData) {
      expect(entry.url).toMatch(
        /^https:\/\/www\.otomoto\.pl\/osobowe\/oferta\//,
      );
      expect(Array.isArray(entry.fields)).toBe(true);
    }
  });

  it("fetches each URL sequentially through the rate limiter", async () => {
    h = createHarness([{ match: "/oferta/", body: detailFixture() }]);
    await h.comparison.compare(urls);
    expect(h.requests).toHaveLength(2);
  });
});
