import { describe, expect, it } from "vitest";
import { applyPostFilters } from "../../src/otomoto/parser.js";
import type { CarListing } from "../../src/otomoto/types.js";

function listing(
  overrides: Partial<CarListing> & Pick<CarListing, "title">,
): CarListing {
  return {
    url: `https://www.otomoto.pl/osobowe/oferta/${overrides.title.replace(/\s+/g, "-")}-ID1.html`,
    images: [],
    equipment: [],
    retrievedAt: new Date().toISOString(),
    source: "otomoto.pl",
    ...overrides,
  };
}

describe("applyPostFilters", () => {
  const samples = [
    listing({
      title: "BMW Seria 3 Touring",
      sellerType: "professional",
      make: "BMW",
    }),
    listing({ title: "BMW Seria 5", sellerType: "private", make: "BMW" }),
    listing({
      title: "Audi A4 Avant",
      sellerType: "professional",
      make: "Audi",
    }),
    listing({ title: "Ford Focus", sellerType: undefined, make: "Ford" }),
  ];

  it("filters by seller type", () => {
    const result = applyPostFilters(samples, { sellerType: "private" });
    expect(result.listings).toHaveLength(1);
    expect(result.listings[0]?.title).toBe("BMW Seria 5");
    expect(result.removed).toBe(3);
  });

  it("filters by free-text query across public listing fields", () => {
    const result = applyPostFilters(samples, { query: "touring" });
    expect(result.listings.map((l) => l.title)).toEqual([
      "BMW Seria 3 Touring",
    ]);
  });

  it("combines sellerType and query", () => {
    const result = applyPostFilters(samples, {
      sellerType: "professional",
      query: "bmw",
    });
    expect(result.listings.map((l) => l.title)).toEqual([
      "BMW Seria 3 Touring",
    ]);
  });

  it("filters by unsupported enum dimensions", () => {
    const samples = [
      listing({ title: "A", gearbox: "automatic", bodyType: "suv" }),
      listing({ title: "B", gearbox: "manual", bodyType: "suv" }),
      listing({ title: "C", gearbox: "manual", bodyType: "kombi" }),
    ];
    const gearbox = applyPostFilters(samples, { gearbox: "manual" });
    expect(gearbox.listings.map((l) => l.title)).toEqual(["B", "C"]);
    const body = applyPostFilters(samples, { bodyType: "suv" });
    expect(body.listings.map((l) => l.title)).toEqual(["A", "B"]);
  });

  it("matches generation labels conservatively at token boundaries", () => {
    const generations = [
      listing({ title: "F30", generation: "F30" }),
      listing({ title: "F300", generation: "F300" }),
      listing({ title: "F30 range", generation: "F30/F31 (2012-2020)" }),
      listing({ title: "Year", generation: "2019" }),
      listing({ title: "Long year", generation: "20199" }),
    ];

    expect(
      applyPostFilters(generations, { generation: "F30" }).listings.map(
        (listing) => listing.title,
      ),
    ).toEqual(["F30", "F30 range"]);
    expect(
      applyPostFilters(generations, { generation: "2019" }).listings.map(
        (listing) => listing.title,
      ),
    ).toEqual(["Year"]);
  });

  it("supports bare Roman-numeral generation labels", () => {
    const generations = [
      listing({ title: "Fabia I", generation: "I" }),
      listing({ title: "Fabia I range", generation: "I (1999-2007)" }),
      listing({ title: "Fabia II", generation: "II" }),
    ];

    expect(
      applyPostFilters(generations, { generation: "I" }).listings.map(
        (listing) => listing.title,
      ),
    ).toEqual(["Fabia I", "Fabia I range"]);
  });

  it("treats slash-separated generation labels as explicit alternatives", () => {
    const generations = [
      listing({ title: "F30", generation: "F30" }),
      listing({ title: "F31", generation: "F31" }),
      listing({ title: "F32", generation: "F32" }),
    ];

    expect(
      applyPostFilters(generations, { generation: "F30/F31" }).listings.map(
        (listing) => listing.title,
      ),
    ).toEqual(["F30", "F31"]);
  });

  it("leaves listings untouched when no filters are given", () => {
    const result = applyPostFilters(samples, {});
    expect(result.listings).toHaveLength(4);
    expect(result.removed).toBe(0);
  });

  it("handles a query with no matches", () => {
    const result = applyPostFilters(samples, { query: "porsche" });
    expect(result.listings).toHaveLength(0);
    expect(result.removed).toBe(4);
  });
});
