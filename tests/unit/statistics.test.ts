import { describe, expect, it } from "vitest";
import { calculateStats } from "../../src/services/statistics-service.js";
import type { CarListing } from "../../src/otomoto/types.js";

function listing(overrides: Partial<CarListing>): CarListing {
  return {
    url: "https://www.otomoto.pl/osobowe/oferta/x-ID1.html",
    images: [],
    equipment: [],
    retrievedAt: new Date().toISOString(),
    source: "otomoto.pl",
    ...overrides,
  };
}

describe("calculateStats", () => {
  const samples = [
    listing({ price: 40000, mileage: 100000, year: 2010 }),
    listing({ price: 60000, mileage: 80000, year: 2015 }),
    listing({ price: 80000, mileage: 60000, year: 2018 }),
    listing({ price: 100000, mileage: 40000, year: 2020 }),
    listing({ price: 120000, mileage: 20000, year: 2022 }),
  ];

  it("computes min, max, median and average price", () => {
    const stats = calculateStats(samples, 500, []);
    expect(stats.minPrice).toBe(40000);
    expect(stats.maxPrice).toBe(120000);
    expect(stats.medianPrice).toBe(80000);
    expect(stats.averagePrice).toBe(80000);
    expect(stats.medianMileage).toBe(60000);
    expect(stats.sampleSize).toBe(5);
    expect(stats.sourceTotalCount).toBe(500);
  });

  it("excludes invalid prices from calculations", () => {
    const stats = calculateStats(
      [
        listing({ price: 50000 }),
        listing({ price: undefined }),
        listing({ price: undefined }),
      ],
      100,
      [],
    );
    expect(stats.minPrice).toBe(50000);
    expect(stats.maxPrice).toBe(50000);
    expect(stats.excludedInvalid).toBe(2);
  });

  it("handles an empty sample", () => {
    const stats = calculateStats([], 0, []);
    expect(stats.sampleSize).toBe(0);
    expect(stats.minPrice).toBeNull();
    expect(stats.medianPrice).toBeNull();
    expect(stats.averagePrice).toBeNull();
    expect(stats.sampleTooSmall).toBe(true);
  });

  it("flags a small sample and explains the limitation", () => {
    const stats = calculateStats(samples.slice(0, 3), 50, []);
    expect(stats.sampleTooSmall).toBe(true);
    expect(stats.note).toContain("observed sample");
    expect(stats.note.toLowerCase()).toContain("small");
  });

  it("computes median for an even number of samples", () => {
    const stats = calculateStats(
      [listing({ price: 10 }), listing({ price: 20 })],
      2,
      [],
    );
    expect(stats.medianPrice).toBe(15);
  });

  it("computes average price per year of age", () => {
    const currentYear = new Date().getUTCFullYear();
    const stats = calculateStats(
      [listing({ price: 60000, year: currentYear - 5 })],
      1,
      [],
    );
    expect(stats.averagePricePerYear).toBe(12000);
  });
});
