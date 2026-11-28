import { describe, expect, it } from "vitest";
import { UrlBuilder } from "../../src/otomoto/url-builder.js";
import { searchOffersInputSchema } from "../../src/mcp/schemas.js";

const builder = new UrlBuilder({ baseUrl: "https://www.otomoto.pl" });

describe("UrlBuilder", () => {
  it("builds a bare category URL", () => {
    const built = builder.build({});
    expect(built.url).toBe("https://www.otomoto.pl/osobowe");
    expect(built.applied).toEqual([]);
    expect(built.postFiltered).toEqual([]);
  });

  it("uses ordered path segments for make and model", () => {
    const built = builder.build({ make: "BMW", model: "Seria 3" });
    expect(built.url).toBe("https://www.otomoto.pl/osobowe/bmw/seria-3");
    expect(built.applied).toEqual([
      { name: "make", value: "BMW" },
      { name: "model", value: "Seria 3" },
    ]);
  });

  it("slugifies Polish diacritics in make/model", () => {
    const built = builder.build({ make: "Škoda", model: "Superb" });
    expect(built.url).toBe("https://www.otomoto.pl/osobowe/skoda/superb");
  });

  it("maps numeric filters to search[] parameters", () => {
    const built = builder.build({
      priceMin: 40000,
      priceMax: 90000,
      yearMin: 2015,
      yearMax: 2021,
      mileageMax: 150000,
      powerMin: 100,
      powerMax: 250,
      engineCapacityMin: 1400,
      engineCapacityMax: 2500,
    });
    const url = new URL(built.url);
    expect(url.searchParams.get("search[filter_float_price:from]")).toBe(
      "40000",
    );
    expect(url.searchParams.get("search[filter_float_price:to]")).toBe("90000");
    expect(url.searchParams.get("search[filter_float_year:from]")).toBe("2015");
    expect(url.searchParams.get("search[filter_float_year:to]")).toBe("2021");
    expect(url.searchParams.get("search[filter_float_mileage:to]")).toBe(
      "150000",
    );
    expect(url.searchParams.get("search[filter_float_engine_power:from]")).toBe(
      "100",
    );
    expect(url.searchParams.get("search[filter_float_engine_power:to]")).toBe(
      "250",
    );
    expect(
      url.searchParams.get("search[filter_float_engine_capacity:from]"),
    ).toBe("1400");
    expect(
      url.searchParams.get("search[filter_float_engine_capacity:to]"),
    ).toBe("2500");
  });

  it("maps enum filters", () => {
    const built = builder.build({
      fuelType: "diesel",
      bodyType: "suv",
      transmission: "awd",
    });
    const url = new URL(built.url);
    expect(url.searchParams.get("search[filter_enum_fuel_type]")).toBe(
      "diesel",
    );
    expect(url.searchParams.get("search[filter_enum_body_type]")).toBe("suv");
    expect(url.searchParams.get("search[filter_enum_transmission]")).toBe(
      "all-wheel-permanent",
    );
  });

  it("reports body aliases without an exact source enum as local post-filters", () => {
    for (const bodyType of ["crossover", "mpv"] as const) {
      const built = builder.build({ bodyType });
      const url = new URL(built.url);

      expect(url.searchParams.has("search[filter_enum_body_type]")).toBe(false);
      expect(built.applied).not.toContainEqual(
        expect.objectContaining({ name: "bodyType" }),
      );
      expect(built.postFiltered).toContainEqual(
        expect.objectContaining({
          name: "bodyType",
          value: bodyType,
          note: expect.stringContaining("no exact public body-type enum"),
        }),
      );
    }
  });

  it("maps friendly fuel/body/gearbox values to public Otomoto enums", () => {
    const built = builder.build({
      fuelType: "lpg",
      bodyType: "kombi",
      gearbox: "automatic",
      condition: "used",
      transmission: "four-wheel-drive",
    });
    const url = new URL(built.url);
    expect(url.searchParams.get("search[filter_enum_fuel_type]")).toBe(
      "petrol-lpg",
    );
    expect(url.searchParams.get("search[filter_enum_body_type]")).toBe("combi");
    expect(url.searchParams.get("search[filter_enum_gearbox]")).toBe(
      "automatic",
    );
    expect(url.searchParams.get("search[new_used]")).toBe("used");
    expect(url.searchParams.getAll("search[filter_enum_transmission]")).toEqual(
      ["all-wheel-auto", "all-wheel-lock", "all-wheel-permanent"],
    );
  });

  it("uses the source ID for country of origin", () => {
    const built = builder.build({ country: "Polska" });
    expect(
      new URL(built.url).searchParams.get("search[filter_enum_country_origin]"),
    ).toBe("pl");
    expect(
      new URL(builder.build({ country: "Włochy" }).url).searchParams.get(
        "search[filter_enum_country_origin]",
      ),
    ).toBe("i");
  });

  it("rejects an unknown country instead of silently sending a bad slug", () => {
    expect(() => builder.build({ country: "Atlantis" })).toThrow(
      /Unsupported country/,
    );
  });

  it("reports unsupported enum values as local post-filters", () => {
    const built = builder.build({
      fuelType: "other",
      bodyType: "pickup",
      transmission: "other",
      gearbox: "other",
    });
    expect(built.postFiltered.map((f) => f.name)).toEqual([
      "fuelType",
      "bodyType",
      "transmission",
      "gearbox",
    ]);
    expect(built.url).not.toContain("filter_enum_fuel_type");
    expect(built.url).not.toContain("filter_enum_gearbox");
  });

  it("maps sortBy/sortOrder to search[order]", () => {
    const cases: Array<[string, string]> = [
      ["price:asc", "filter_float_price:asc"],
      ["price:desc", "filter_float_price:desc"],
      ["newest:desc", "created_at_first:desc"],
      ["mileage:asc", "filter_float_mileage:asc"],
      ["power:desc", "filter_float_engine_power:desc"],
    ];
    for (const [input, expected] of cases) {
      const built = builder.build({
        sortBy: input.split(":")[0] as "price",
        sortOrder: input.split(":")[1] as "asc",
      });
      expect(new URL(built.url).searchParams.get("search[order]")).toBe(
        expected,
      );
    }
  });

  it("defaults sortOrder to desc", () => {
    const built = builder.build({ sortBy: "price" });
    expect(new URL(built.url).searchParams.get("search[order]")).toBe(
      "filter_float_price:desc",
    );
  });

  it("adds page only when greater than 1", () => {
    expect(
      new URL(builder.build({ page: 1 }).url).searchParams.has("page"),
    ).toBe(false);
    expect(
      new URL(builder.build({ page: 3 }).url).searchParams.get("page"),
    ).toBe("3");
  });

  it("places region and city in the path", () => {
    const region = builder.build({ voivodeship: "mazowieckie" });
    expect(region.url).toBe("https://www.otomoto.pl/osobowe/mazowieckie");

    const city = builder.build({ city: "Warszawa" });
    expect(city.url).toBe("https://www.otomoto.pl/osobowe/warszawa");

    const both = builder.build({
      make: "bmw",
      model: "seria-3",
      voivodeship: "mazowieckie",
    });
    expect(both.url).toBe(
      "https://www.otomoto.pl/osobowe/bmw/seria-3/mazowieckie",
    );
  });

  it("maps Lublin to its canonical city path and adds a radius", () => {
    const built = builder.build({
      make: "Mazda",
      model: "MX-5",
      priceMax: 30000,
      city: "Lublin",
      radiusKm: 100,
    });
    const url = new URL(built.url);
    expect(url.pathname).toBe("/osobowe/mazda/mx-5/miasto_lublin");
    expect(url.searchParams.get("search[filter_float_price:to]")).toBe("30000");
    expect(url.searchParams.get("search[dist]")).toBe("100");
    expect(built.applied).toContainEqual({ name: "city", value: "Lublin" });
    expect(built.applied).toContainEqual({ name: "radiusKm", value: "100" });
  });

  it("uses an exact citySlug for radius searches", () => {
    const built = builder.build({
      citySlug: "miasto_lublin",
      radiusKm: 100,
    });
    expect(new URL(built.url).pathname).toBe("/osobowe/miasto_lublin");
    expect(new URL(built.url).searchParams.get("search[dist]")).toBe("100");
  });

  it("rejects a radius without a city", () => {
    expect(() => builder.build({ radiusKm: 100 })).toThrow(/requires city/);
  });

  it("rejects a city combined with a voivodeship", () => {
    expect(() =>
      builder.build({ city: "Lublin", voivodeship: "lubelskie" }),
    ).toThrow(/either city.*voivodeship/);
  });

  it("rejects an invalid citySlug", () => {
    expect(() => builder.build({ citySlug: "../other" })).toThrow(/citySlug/);
  });

  it("reports sellerType and query as local post-filters", () => {
    const built = builder.build({ sellerType: "private", query: "touring" });
    expect(built.postFiltered.map((f) => f.name)).toEqual([
      "sellerType",
      "query",
    ]);
    expect(built.postFiltered[0]?.note).toContain("no public seller-type");
    expect(built.url).not.toContain("seller_type");
  });

  it("requires make and model for generation", () => {
    expect(() => builder.build({ generation: "gen-g20-2019" })).toThrow(
      /requires both make and model/,
    );
    expect(() =>
      builder.build({ make: "bmw", generation: "G20 (2019-)" }),
    ).toThrow(/requires both make and model/);
    expect(() =>
      builder.build({ model: "seria-3", generation: "G20 (2019-)" }),
    ).toThrow(/requires both make and model/);
  });

  it("sends an explicit Otomoto generation source ID exactly", () => {
    const built = builder.build({
      make: "bmw",
      model: "seria-3",
      generation: "gen-g20-2019",
    });
    const url = new URL(built.url);

    expect(url.searchParams.get("search[filter_enum_generation]")).toBe(
      "gen-g20-2019",
    );
    expect(built.applied).toContainEqual({
      name: "generation",
      value: "gen-g20-2019",
    });
    expect(built.postFiltered).not.toContainEqual(
      expect.objectContaining({ name: "generation" }),
    );
  });

  it("routes a human generation label to local post-filter reporting", () => {
    const built = builder.build({
      make: "bmw",
      model: "seria-3",
      generation: "G20/G21 (2019-)",
    });
    const url = new URL(built.url);

    expect(url.searchParams.has("search[filter_enum_generation]")).toBe(false);
    expect(built.applied).not.toContainEqual(
      expect.objectContaining({ name: "generation" }),
    );
    expect(built.postFiltered).toContainEqual(
      expect.objectContaining({
        name: "generation",
        value: "G20/G21 (2019-)",
        note: expect.stringContaining("matched locally"),
      }),
    );
  });

  it("describes exact generation IDs and local labels in the MCP schema", () => {
    const description = searchOffersInputSchema.shape.generation.description;
    expect(description).toContain("gen-g20-2019");
    expect(description).toContain("matched locally");
    expect(description).toContain("Requires both make and model");
  });

  it("validates listing URLs", () => {
    expect(
      builder.isListingUrl(
        "https://www.otomoto.pl/osobowe/oferta/bmw-seria-3-ID6Ik9jY.html",
      ),
    ).toBe(true);
    expect(
      builder.isListingUrl("https://otomoto.pl/osobowe/oferta/x-ID1.html"),
    ).toBe(true);
    expect(builder.isListingUrl("https://www.otomoto.pl/osobowe/bmw")).toBe(
      false,
    );
    expect(
      builder.isListingUrl("https://evil.example/osobowe/oferta/x-ID1.html"),
    ).toBe(false);
    expect(builder.isListingUrl("not a url")).toBe(false);
    expect(
      builder.isListingUrl(
        "https://otomoto.pl.evil.com/osobowe/oferta/x-ID1.html",
      ),
    ).toBe(false);
  });

  it("canonicalises listing URLs by dropping query strings", () => {
    expect(
      builder.canonicalizeListingUrl(
        "https://www.otomoto.pl/osobowe/oferta/bmw-ID1.html?utm_source=x#frag",
      ),
    ).toBe("https://www.otomoto.pl/osobowe/oferta/bmw-ID1.html");
  });
});
