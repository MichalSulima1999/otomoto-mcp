/**
 * Comparison service: retrieves 2..10 listings sequentially (respecting the shared
 * rate limiter) and builds a table-friendly comparison structure. No scores.
 */

import type { AppConfig } from "../config/config.js";
import type { ScopedLogger } from "../utils/logger.js";
import type { CacheRepository } from "../storage/cache-repository.js";
import type { ListingsRepository } from "../storage/listings-repository.js";
import type { UrlBuilder } from "../otomoto/url-builder.js";
import type { OtomotoHttpClient } from "../otomoto/client.js";
import { ListingService } from "./listing-service.js";
import type {
  CarListing,
  ComparisonResult,
  OfferComparison,
} from "../otomoto/types.js";

interface ComparisonFieldSpec {
  key: keyof CarListing;
  label: string;
  format?: (listing: CarListing) => string | number | null;
}

const FIELDS: ComparisonFieldSpec[] = [
  {
    key: "price",
    label: "Price",
    format: (l) => (l.price !== undefined ? formatPrice(l) : null),
  },
  { key: "year", label: "Year" },
  {
    key: "mileage",
    label: "Mileage",
    format: (l) => (l.mileage !== undefined ? `${l.mileage} km` : null),
  },
  {
    key: "engineCapacity",
    label: "Engine",
    format: (l) =>
      l.engineCapacity !== undefined ? `${l.engineCapacity} cm3` : null,
  },
  {
    key: "powerHp",
    label: "Power",
    format: (l) => (l.powerHp !== undefined ? `${l.powerHp} HP` : null),
  },
  { key: "transmission", label: "Transmission (drivetrain)" },
  { key: "gearbox", label: "Gearbox" },
  { key: "fuelType", label: "Fuel" },
  { key: "bodyType", label: "Body type" },
  { key: "location", label: "Location" },
  {
    key: "equipment",
    label: "Equipment",
    format: (l) => summarizeEquipment(l),
  },
  { key: "sellerType", label: "Seller type" },
];

export class ComparisonService {
  private readonly config: AppConfig;
  private readonly logger: ScopedLogger;
  private readonly http: OtomotoHttpClient;
  private readonly cache: CacheRepository;
  private readonly listings: ListingsRepository;
  private readonly urlBuilder: UrlBuilder;
  private readonly listingService: ListingService;

  constructor(deps: {
    config: AppConfig;
    logger: ScopedLogger;
    http: OtomotoHttpClient;
    cache: CacheRepository;
    listings: ListingsRepository;
    urlBuilder: UrlBuilder;
  }) {
    this.config = deps.config;
    this.logger = deps.logger;
    this.http = deps.http;
    this.cache = deps.cache;
    this.listings = deps.listings;
    this.urlBuilder = deps.urlBuilder;
    this.listingService = new ListingService(deps);
  }

  async compare(
    urls: string[],
    forceRefresh = false,
  ): Promise<ComparisonResult> {
    const results: CarListing[] = [];
    const missing: Array<{ url: string; fields: string[] }> = [];

    for (const url of urls) {
      const details = await this.listingService.getDetails(url, forceRefresh);
      results.push(details.listing);
    }

    const fields: OfferComparison[] = FIELDS.map((spec) => {
      const values: Array<string | number | null> = [];
      const missingIndexes: number[] = [];
      results.forEach((listing, index) => {
        const raw = listing[spec.key];
        let value: string | number | null;
        if (spec.format) value = spec.format(listing);
        else if (raw === undefined) value = null;
        else if (typeof raw === "string" || typeof raw === "number")
          value = raw;
        else value = JSON.stringify(raw);
        values.push(value);
        if (value === null || value === "") missingIndexes.push(index);
      });
      return {
        field: String(spec.key),
        label: spec.label,
        values,
        missingIndexes,
      };
    });

    for (const [index, listing] of results.entries()) {
      const missingFields = fields
        .filter((f) => f.missingIndexes.includes(index))
        .map((f) => f.label);
      if (missingFields.length > 0) {
        missing.push({ url: listing.url, fields: missingFields });
      }
    }

    this.logger.info("comparison built", {
      count: results.length,
      missing: missing.length,
    });

    return {
      listings: results.map((l) => ({ url: l.url, title: l.title, id: l.id })),
      fields,
      missingData: missing,
      retrievedAt: new Date().toISOString(),
    };
  }
}

function formatPrice(listing: CarListing): string {
  const amount = listing.price?.toLocaleString("pl-PL");
  return listing.currency ? `${amount} ${listing.currency}` : String(amount);
}

function summarizeEquipment(listing: CarListing): string | null {
  if (listing.equipment.length === 0) return null;
  const total = listing.equipment.reduce((sum, g) => sum + g.values.length, 0);
  if (total === 0) return null;
  return `${total} items across ${listing.equipment.length} groups`;
}
