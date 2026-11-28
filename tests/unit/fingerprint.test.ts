import { describe, expect, it } from "vitest";
import {
  fingerprintListing,
  diffListings,
} from "../../src/utils/fingerprint.js";
import type { CarListing } from "../../src/otomoto/types.js";

function listing(overrides: Partial<CarListing> = {}): CarListing {
  return {
    url: "https://www.otomoto.pl/osobowe/oferta/x-ID1.html",
    title: "Test",
    price: 10000,
    images: [],
    equipment: [],
    retrievedAt: new Date().toISOString(),
    source: "otomoto.pl",
    ...overrides,
  };
}

describe("fingerprintListing", () => {
  it("is stable for identical listings", () => {
    const a = listing();
    const b = listing({ retrievedAt: "2000-01-01T00:00:00.000Z" });
    expect(fingerprintListing(a)).toBe(fingerprintListing(b));
  });

  it("changes when a tracked field changes", () => {
    const base = fingerprintListing(listing());
    const changed = fingerprintListing(listing({ price: 20000 }));
    expect(changed).not.toBe(base);
  });

  it("tracks generation and history flags", () => {
    const base = fingerprintListing(
      listing({ generation: "F30", noAccident: true, imported: false }),
    );
    const changed = fingerprintListing(
      listing({ generation: "F31", noAccident: true, imported: true }),
    );
    expect(changed).not.toBe(base);
    expect(
      diffListings(
        listing({ generation: "F30", noAccident: true, imported: false }),
        listing({ generation: "F31", noAccident: true, imported: true }),
      ),
    ).toEqual(expect.arrayContaining(["generation", "imported"]));
  });

  it("produces a 64-character hex digest", () => {
    expect(fingerprintListing(listing())).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe("diffListings", () => {
  it("returns an empty array for identical listings", () => {
    expect(diffListings(listing(), listing())).toEqual([]);
  });

  it("reports changed fields", () => {
    const changed = diffListings(
      listing(),
      listing({ price: 20000, mileage: 1000 }),
    );
    expect(changed).toContain("price");
    expect(changed).toContain("mileage");
    expect(changed).not.toContain("title");
  });

  it("reports array changes such as images and equipment", () => {
    const changed = diffListings(listing(), listing({ images: ["a.jpg"] }));
    expect(changed).toContain("images");
  });
});
