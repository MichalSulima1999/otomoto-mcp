/**
 * Stable content fingerprint used to detect changed listings between retrievals.
 * Uses SHA-256 over a canonical, ordered subset of the meaningful fields.
 */

import { createHash } from "node:crypto";
import type { CarListing } from "../otomoto/types.js";

/** The canonical list of fields used for change detection. */
export const TRACKED_LISTING_FIELDS = [
  "title",
  "price",
  "currency",
  "priceNegotiable",
  "make",
  "model",
  "generation",
  "version",
  "year",
  "mileage",
  "fuelType",
  "engineCapacity",
  "powerHp",
  "transmission",
  "gearbox",
  "bodyType",
  "color",
  "colorType",
  "doors",
  "seats",
  "vin",
  "hasVin",
  "registration",
  "hasRegistration",
  "registered",
  "firstRegistration",
  "condition",
  "sellerType",
  "sellerName",
  "location",
  "voivodeship",
  "country",
  "sellerCountry",
  "description",
  "images",
  "equipment",
  "accidentInformation",
  "noAccident",
  "damaged",
  "originalOwner",
  "serviceHistory",
  "co2Emissions",
  "urbanFuelConsumption",
  "extraUrbanFuelConsumption",
  "imported",
  "verified",
  "listingCreatedAt",
  "listingUpdatedAt",
] as const satisfies ReadonlyArray<keyof CarListing>;

export type TRACKED_LISTING_FIELDS = (typeof TRACKED_LISTING_FIELDS)[number];

export function fingerprintListing(listing: CarListing): string {
  const canonical = TRACKED_LISTING_FIELDS.map((key) => {
    const value = listing[key];
    if (value === undefined) return `${key}=`;
    if (Array.isArray(value)) {
      return `${key}=${JSON.stringify(value.map(stableValue))}`;
    }
    return `${key}=${stableValue(value)}`;
  }).join("|");

  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

function stableValue(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "object") {
    return JSON.stringify(
      value,
      Object.keys(value as Record<string, unknown>).sort(),
    );
  }
  return String(value);
}

/** Which top-level fields differ between two listings. */
export function diffListings(
  previous: CarListing,
  current: CarListing,
): string[] {
  const changed: string[] = [];
  for (const key of TRACKED_LISTING_FIELDS) {
    const a = previous[key];
    const b = current[key];
    if (JSON.stringify(a ?? null) !== JSON.stringify(b ?? null)) {
      changed.push(key);
    }
  }
  return changed;
}
