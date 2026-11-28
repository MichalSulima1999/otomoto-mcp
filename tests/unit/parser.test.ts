import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  assertListingUrl,
  listingIdFromUrl,
  mapBodyType,
  mapDrivetrain,
  parseDetailHtml,
  parseSearchHtml,
} from "../../src/otomoto/parser.js";
import { ParseError } from "../../src/errors/application-errors.js";

const here = dirname(fileURLToPath(import.meta.url));
const fixture = (path: string): string =>
  readFileSync(join(here, "..", "fixtures", path), "utf8");

function searchHtmlWithNode(node: Record<string, unknown>): string {
  return searchHtmlWithNodes([node]);
}

function searchHtmlWithNodes(nodes: Array<Record<string, unknown>>): string {
  const advertSearch = {
    url: "https://www.otomoto.pl/osobowe/toyota/corolla",
    totalCount: nodes.length,
    edges: nodes.map((node) => ({ node })),
  };
  const payload = {
    props: {
      pageProps: {
        urqlState: {
          "1": { data: JSON.stringify({ advertSearch }) },
        },
      },
    },
  };
  return `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(payload)}</script>`;
}

describe("parseSearchHtml", () => {
  it("parses the structured Next.js payload from a real Otomoto search page", () => {
    const html = fixture("search-results-bmw-seria-3.html");
    const result = parseSearchHtml(
      html,
      "https://www.otomoto.pl/osobowe/bmw/seria-3",
    );

    expect(result.listings.length).toBeGreaterThan(0);
    expect(result.totalCount).toBeGreaterThan(0);
    expect(result.urlUsed).toContain("/osobowe/bmw/seria-3");

    const first = result.listings[0]!;
    expect(first.url).toMatch(
      /^https:\/\/www\.otomoto\.pl\/osobowe\/oferta\/.+\.html$/,
    );
    expect(first.price).toBeGreaterThan(0);
    expect(first.currency).toBe("PLN");
    expect(first.mileage).toBeGreaterThan(0);
    expect(first.year).toBeGreaterThan(1990);
    expect(first.images.length).toBeGreaterThan(0);
    expect(first.gearbox).toBe("automatic");
    expect(first.source).toBe("otomoto.pl");
    expect(first.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    const imported = result.listings.find(
      (listing) => listing.country === "Stany Zjednoczone",
    );
    expect(imported?.country).toBe("Stany Zjednoczone");
    expect(imported?.gearbox).toBeDefined();
  });

  it("maps applied filters from the source payload", () => {
    const result = parseSearchHtml(
      fixture("search-results-bmw-seria-3.html"),
      "https://www.otomoto.pl/osobowe/bmw/seria-3",
    );
    const makeFilter = result.appliedFilters.find(
      (f) => f.name === "filter_enum_make",
    );
    expect(makeFilter?.value).toBe("bmw");
    expect(makeFilter?.label).toBe("BMW");
  });

  it("parses synthetic valid fixture and deduplicates by canonical URL", () => {
    const result = parseSearchHtml(
      fixture("search/search-valid.html"),
      "https://example.test",
    );
    expect(result.listings).toHaveLength(2);
    const urls = result.listings.map((l) => l.url);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("deduplicates the same canonical URL even when source IDs differ", () => {
    const url =
      "https://www.otomoto.pl/osobowe/oferta/toyota-corolla-IDABC123.html";
    const html = searchHtmlWithNodes([
      { id: "source-1", url: `${url}?utm_source=search` },
      { id: "source-2", url },
    ]);

    const result = parseSearchHtml(html, "https://example.test");

    expect(result.listings).toHaveLength(1);
    expect(result.listings[0]?.url).toBe(url);
  });

  it("keeps distinct canonical URLs when source IDs are inconsistent", () => {
    const html = searchHtmlWithNodes([
      {
        id: "shared-source",
        url: "https://www.otomoto.pl/osobowe/oferta/toyota-corolla-IDABC123.html",
      },
      {
        id: "shared-source",
        url: "https://www.otomoto.pl/osobowe/oferta/toyota-corolla-IDDEF456.html",
      },
    ]);

    const result = parseSearchHtml(html, "https://example.test");

    expect(result.listings).toHaveLength(2);
  });

  it("normalises enum values from Polish labels", () => {
    const result = parseSearchHtml(
      fixture("search/search-valid.html"),
      "https://example.test",
    );
    const corolla = result.listings.find((l) => l.title?.includes("Comfort"))!;
    expect(corolla.fuelType).toBe("hybrid");
    expect(corolla.year).toBe(2021);
    expect(corolla.mileage).toBe(45000);
    expect(corolla.engineCapacity).toBe(1798);
    expect(corolla.powerHp).toBe(122);
    expect(corolla.sellerType).toBe("private");
    expect(corolla.location).toBe("Kraków");
    expect(corolla.voivodeship).toBe("Małopolskie");
  });

  it("normalises source body and permanent all-wheel labels", () => {
    expect(mapBodyType("Kompakt")).toBe("hatchback");
    expect(mapBodyType("compact")).toBe("hatchback");
    expect(mapBodyType("MPV")).toBe("mpv");
    expect(mapDrivetrain("4x4 (stały)")).toBe("awd");
    expect(mapDrivetrain("4x4 (dołączany)")).toBe("four-wheel-drive");
  });

  it("detects negotiable price labels", () => {
    const result = parseSearchHtml(
      fixture("search/search-valid.html"),
      "https://example.test",
    );
    const negotiable = result.listings.find((l) => l.price === 92000);
    expect(negotiable?.priceNegotiable).toBe(true);
  });

  it("falls back to JSON-LD when the Next.js payload is malformed", () => {
    const result = parseSearchHtml(
      fixture("search/search-malformed-json.html").replace(
        /<script id="listing-json-ld"[\s\S]*?<\/script>/,
        `<script id="listing-json-ld" type="application/ld+json">${JSON.stringify(
          {
            "@context": "https://schema.org",
            mainEntity: {
              itemListElement: [
                {
                  priceSpecification: { price: "33000", priceCurrency: "PLN" },
                  itemOffered: {
                    name: "Toyota Corolla 1.8 Hybrid Comfort",
                    brand: "Toyota",
                    fuelType: "Hybryda",
                  },
                },
              ],
            },
          },
        )}</script>`,
      ),
      "https://example.test",
    );
    expect(result.listings.length).toBeGreaterThan(0);
    expect(result.listings[0]?.url).toBe(
      "https://www.otomoto.pl/osobowe/oferta/toyota-corolla-IDAAA111.html",
    );
    expect(result.totalCount).toBeNull();
    expect(result.warnings.join(" ")).toContain("Next.js");
  });

  it("falls back to HTML cards when no structured payload exists", () => {
    const result = parseSearchHtml(
      fixture("search/search-cards-only.html"),
      "https://example.test",
    );
    expect(result.listings).toHaveLength(1);
    expect(result.totalCount).toBeNull();
    const card = result.listings[0]!;
    expect(card.title).toBe("Opel Astra 1.6");
    expect(card.mileage).toBe(180000);
    expect(card.fuelType).toBe("petrol");
    expect(card.year).toBe(2008);
    expect(card.sellerType).toBe("private");
    expect(card.location).toBe("Radom");
    expect(card.voivodeship).toBe("Małopolskie");
  });

  it("does not fabricate a price when the source has none", () => {
    const result = parseSearchHtml(
      fixture("search/search-cards-only.html"),
      "https://example.test",
    );
    expect(result.listings[0]?.price).toBeUndefined();
  });

  it("handles empty result sets", () => {
    const result = parseSearchHtml(
      fixture("search/search-empty.html"),
      "https://example.test",
    );
    expect(result.listings).toEqual([]);
    expect(result.totalCount).toBe(0);
  });

  it("returns the known total when structured matches cannot be extracted", () => {
    const result = parseSearchHtml(
      fixture("search/search-structured-partial.html"),
      "https://example.test",
    );

    expect(result.listings).toEqual([]);
    expect(result.totalCount).toBe(7);
    expect(result.warnings.join(" ")).toContain("no usable listings");
  });

  it("does not synthesize a missing search-node title from its URL", () => {
    const result = parseSearchHtml(
      searchHtmlWithNode({
        id: "123",
        url: "https://www.otomoto.pl/osobowe/oferta/toyota-corolla-IDAAA111.html",
        parameters: [],
      }),
      "https://example.test",
    );

    expect(result.listings).toHaveLength(1);
    expect(result.listings[0]?.title).toBeUndefined();
  });

  it("throws ParseError when the structure is unrecognisable", () => {
    expect(() =>
      parseSearchHtml(
        fixture("search/search-changed-structure.html"),
        "https://example.test",
      ),
    ).toThrow(ParseError);
  });
});

describe("parseDetailHtml", () => {
  const url = "https://www.otomoto.pl/osobowe/oferta/bmw-seria-3-ID6Ik9jY.html";

  it("parses the real listing page", () => {
    const { listing, warnings } = parseDetailHtml(
      fixture("detail-bmw-seria-3.html"),
      url,
    );
    expect(listing.title).toContain("BMW Seria 3");
    expect(listing.price).toBe(53600);
    expect(listing.currency).toBe("PLN");
    expect(listing.year).toBe(2018);
    expect(listing.mileage).toBe(64846);
    expect(listing.engineCapacity).toBe(1998);
    expect(listing.powerHp).toBe(184);
    expect(listing.gearbox).toBe("automatic");
    expect(listing.generation).toBe("F30/F31 (2012-2020)");
    expect(listing.sellerType).toBe("professional");
    expect(listing.sellerCountry).toBe("Polska");
    expect(listing.hasRegistration).toBe(true);
    expect(listing.registered).toBe(true);
    expect(listing.noAccident).toBe(true);
    expect(listing.damaged).toBe(false);
    expect(listing.originalOwner).toBe(true);
    expect(listing.serviceHistory).toBe(true);
    expect(listing.hasVin).toBe(true);
    expect(listing.imported).toBe(true);
    expect(listing.images.length).toBeGreaterThan(0);
    expect(listing.equipment.length).toBeGreaterThan(0);
    expect(listing.equipment[0]?.values.length).toBeGreaterThan(0);
    expect(listing.description).toBeTruthy();
    expect(warnings).toEqual([]);
  });

  it("canonicalises a detail URL carrying a query or fragment", () => {
    const original = fixture("detail-bmw-seria-3.html");
    const withQuery = original.replace(
      `"url":"${url}","images"`,
      `"url":"${url}?utm_source=x#gallery","images"`,
    );
    expect(withQuery).not.toBe(original);
    expect(parseDetailHtml(withQuery, url).listing.url).toBe(url);

    const fallback = parseDetailHtml(
      fixture("detail/detail-html-fallback.html"),
      `${url}?utm_source=x#gallery`,
    );
    expect(fallback.listing.url).toBe(url);
  });

  it("never invents a VIN when the source leaves it blank", () => {
    const { listing } = parseDetailHtml(
      fixture("detail-bmw-seria-3.html"),
      url,
    );
    expect(listing.vin).toBeUndefined();
  });

  it("parses history, emissions, country origin and import flags", () => {
    const { listing } = parseDetailHtml(
      fixture("detail/detail-valid.html"),
      "https://www.otomoto.pl/osobowe/oferta/toyota-corolla-IDZZZ999.html",
    );
    expect(listing.gearbox).toBe("automatic");
    expect(listing.colorType).toBe("Metalik");
    expect(listing.co2Emissions).toBe(139);
    expect(listing.urbanFuelConsumption).toBe(6.3);
    expect(listing.extraUrbanFuelConsumption).toBe(4.7);
    expect(listing.country).toBe("Niemcy");
    expect(listing.sellerCountry).toBe("Polska");
    expect(listing.originalOwner).toBe(true);
    expect(listing.serviceHistory).toBe(true);
    expect(listing.registered).toBe(true);
    expect(listing.hasRegistration).toBe(true);
    expect(listing.hasVin).toBe(true);
    expect(listing.imported).toBe(true);
  });

  it("uses boolean isUsedCar when no new_used detail is present", () => {
    const makeDetail = (isUsedCar: boolean): string => {
      const payload = {
        props: {
          pageProps: {
            advert: {
              id: isUsedCar ? "USED" : "NEW",
              title: "Test listing",
              url: "https://www.otomoto.pl/osobowe/oferta/test-IDBOOL.html",
              isUsedCar,
              details: [
                { key: "make", value: "Toyota" },
                { key: "model", value: "Corolla" },
              ],
              images: { photos: [] },
              equipment: [],
            },
          },
        },
      };
      return `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(payload)}</script>`;
    };

    expect(
      parseDetailHtml(makeDetail(true), "https://example.test").listing
        .condition,
    ).toBe("used");
    expect(
      parseDetailHtml(makeDetail(false), "https://example.test").listing
        .condition,
    ).toBe("new");
  });

  it("parses sparse adverts without inventing fields", () => {
    const sparseUrl =
      "https://www.otomoto.pl/osobowe/oferta/skoda-octavia-IDYYY1000.html";
    const { listing } = parseDetailHtml(
      fixture("detail/detail-sparse.html"),
      sparseUrl,
    );
    expect(listing.make).toBe("Skoda");
    expect(listing.year).toBeUndefined();
    expect(listing.price).toBeUndefined();
    expect(listing.vin).toBeUndefined();
    expect(listing.images).toEqual([]);
    expect(listing.equipment).toEqual([]);
  });

  it("falls back to HTML selectors when the JSON payload is malformed", () => {
    const fallbackUrl =
      "https://www.otomoto.pl/osobowe/oferta/opel-astra-IDFFF444.html";
    const { listing } = parseDetailHtml(
      fixture("detail/detail-html-fallback.html"),
      fallbackUrl,
    );
    expect(listing.make).toBe("Opel");
    expect(listing.model).toBe("Astra");
    expect(listing.price).toBe(32000);
    expect(listing.year).toBe(2015);
    expect(listing.mileage).toBe(160000);
    expect(listing.fuelType).toBe("petrol");
    expect(listing.transmission).toBe("fwd");
  });

  it("throws ParseError when nothing is parseable", () => {
    expect(() =>
      parseDetailHtml(fixture("detail/detail-changed.html"), url),
    ).toThrow(ParseError);
  });
});

describe("listingIdFromUrl", () => {
  it("requires the documented trailing ID token", () => {
    expect(
      listingIdFromUrl(
        "https://www.otomoto.pl/osobowe/oferta/toyota-corolla-IDAAA111.html",
      ),
    ).toBe("AAA111");
    expect(
      listingIdFromUrl("https://www.otomoto.pl/osobowe/oferta/foo-bar.html"),
    ).toBeUndefined();
  });
});

describe("assertListingUrl", () => {
  it("accepts valid Otomoto listing URLs", () => {
    expect(() =>
      assertListingUrl("https://www.otomoto.pl/osobowe/oferta/bmw-ID1.html"),
    ).not.toThrow();
  });

  it("rejects non-Otomoto domains", () => {
    expect(() =>
      assertListingUrl("https://www.olx.pl/oferta/x.html"),
    ).toThrow();
    expect(() =>
      assertListingUrl("https://otomoto.pl.evil.com/oferta/x.html"),
    ).toThrow();
  });

  it("rejects non-listing Otomoto pages", () => {
    expect(() =>
      assertListingUrl("https://www.otomoto.pl/osobowe/bmw"),
    ).toThrow();
  });

  it("rejects malformed URLs", () => {
    expect(() => assertListingUrl("not-a-url")).toThrow();
  });
});
