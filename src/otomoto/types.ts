/**
 * Normalised listing domain model.
 *
 * Design rules:
 * - Every field is optional when the source does not provide it.
 * - Missing is `undefined`, never `null` and never `0`.
 * - Enums are used where the source has a controlled vocabulary.
 * - Values are normalised to SI-ish units: km, cm3, HP (KM), PLN.
 * - No VIN, generation or specification is ever inferred.
 */

import { z } from "zod";

export const FUEL_TYPES = [
  "petrol",
  "diesel",
  "lpg",
  "cng",
  "electric",
  "hybrid",
  "plugin-hybrid",
  "hydrogen",
  "other",
] as const;
export type FuelType = (typeof FUEL_TYPES)[number];

export const GEARBOXES = ["manual", "automatic", "other"] as const;
export type Gearbox = (typeof GEARBOXES)[number];

export const BODY_TYPES = [
  "sedan",
  "hatchback",
  "kombi",
  "suv",
  "crossover",
  "minivan",
  "mpv",
  "coupe",
  "cabriolet",
  "pickup",
  "van",
  "offroad",
  "other",
] as const;
export type BodyType = (typeof BODY_TYPES)[number];

export const DRIVETRAINS = [
  "fwd",
  "rwd",
  "awd",
  "four-wheel-drive",
  "other",
] as const;
export type Drivetrain = (typeof DRIVETRAINS)[number];

export const SELLER_TYPES = ["private", "professional"] as const;
export type SellerType = (typeof SELLER_TYPES)[number];

export const CONDITIONS = ["new", "used"] as const;
export type Condition = (typeof CONDITIONS)[number];

export const CURRENCIES = ["PLN", "EUR", "USD", "GBP", "CHF", "CZK"] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Otomoto's public search pages contain 32 source rows. */
export const OTOMOTO_SOURCE_PAGE_SIZE = 32;

export const EQUIPMENT_GROUPS = [
  "audio_and_computing",
  "comfort_and_addons",
  "electronics_and_driver_assistance",
  "performance_and_tuning",
  "security",
  "other",
] as const;

export interface EquipmentGroup {
  key: string;
  label: string;
  values: string[];
}

export interface CarListing {
  id?: string;
  url: string;
  title?: string;
  price?: number;
  currency?: Currency;
  priceNegotiable?: boolean;
  make?: string;
  model?: string;
  generation?: string;
  version?: string;
  year?: number;
  mileage?: number;
  fuelType?: FuelType;
  engineCapacity?: number;
  powerHp?: number;
  transmission?: Drivetrain;
  gearbox?: Gearbox;
  bodyType?: BodyType;
  color?: string;
  colorType?: string;
  doors?: number;
  seats?: number;
  vin?: string;
  hasVin?: boolean;
  registration?: string;
  hasRegistration?: boolean;
  registered?: boolean;
  firstRegistration?: string;
  condition?: Condition;
  sellerType?: SellerType;
  sellerName?: string;
  location?: string;
  voivodeship?: string;
  /** Country of vehicle origin, e.g. "Niemcy" (not the seller's country). */
  country?: string;
  sellerCountry?: string;
  description?: string;
  images: string[];
  equipment: EquipmentGroup[];
  accidentInformation?: string;
  noAccident?: boolean;
  damaged?: boolean;
  originalOwner?: boolean;
  serviceHistory?: boolean;
  co2Emissions?: number;
  urbanFuelConsumption?: number;
  extraUrbanFuelConsumption?: number;
  imported?: boolean;
  verified?: boolean;
  listingCreatedAt?: string;
  listingUpdatedAt?: string;
  retrievedAt: string;
  source: string;
}

export const carListingSchema = z.object({
  id: z.string().optional(),
  url: z.string().url(),
  title: z.string().optional(),
  price: z.number().nonnegative().optional(),
  currency: z.enum(CURRENCIES).optional(),
  priceNegotiable: z.boolean().optional(),
  make: z.string().optional(),
  model: z.string().optional(),
  generation: z.string().optional(),
  version: z.string().optional(),
  year: z.number().int().min(1900).max(2200).optional(),
  mileage: z.number().int().nonnegative().optional(),
  fuelType: z.enum(FUEL_TYPES).optional(),
  engineCapacity: z.number().int().nonnegative().optional(),
  powerHp: z.number().int().nonnegative().optional(),
  transmission: z.enum(DRIVETRAINS).optional(),
  gearbox: z.enum(GEARBOXES).optional(),
  bodyType: z.enum(BODY_TYPES).optional(),
  color: z.string().optional(),
  colorType: z.string().optional(),
  doors: z.number().int().nonnegative().optional(),
  seats: z.number().int().nonnegative().optional(),
  vin: z.string().optional(),
  hasVin: z.boolean().optional(),
  registration: z.string().optional(),
  hasRegistration: z.boolean().optional(),
  registered: z.boolean().optional(),
  firstRegistration: z.string().optional(),
  condition: z.enum(CONDITIONS).optional(),
  sellerType: z.enum(SELLER_TYPES).optional(),
  sellerName: z.string().optional(),
  location: z.string().optional(),
  voivodeship: z.string().optional(),
  country: z.string().optional(),
  sellerCountry: z.string().optional(),
  description: z.string().optional(),
  images: z.array(z.string()).default([]),
  equipment: z
    .array(
      z.object({
        key: z.string(),
        label: z.string(),
        values: z.array(z.string()),
      }),
    )
    .default([]),
  accidentInformation: z.string().optional(),
  noAccident: z.boolean().optional(),
  damaged: z.boolean().optional(),
  originalOwner: z.boolean().optional(),
  serviceHistory: z.boolean().optional(),
  co2Emissions: z.number().nonnegative().optional(),
  urbanFuelConsumption: z.number().nonnegative().optional(),
  extraUrbanFuelConsumption: z.number().nonnegative().optional(),
  imported: z.boolean().optional(),
  verified: z.boolean().optional(),
  listingCreatedAt: z.string().optional(),
  listingUpdatedAt: z.string().optional(),
  retrievedAt: z.string(),
  source: z.string(),
});

export type ParsedListing = z.infer<typeof carListingSchema>;

export interface SearchFilters {
  query?: string;
  make?: string;
  model?: string;
  generation?: string;
  priceMin?: number;
  priceMax?: number;
  yearMin?: number;
  yearMax?: number;
  mileageMax?: number;
  fuelType?: FuelType;
  bodyType?: BodyType;
  transmission?: Drivetrain;
  gearbox?: Gearbox;
  condition?: Condition;
  powerMin?: number;
  powerMax?: number;
  engineCapacityMin?: number;
  engineCapacityMax?: number;
  country?: string;
  voivodeship?: string;
  city?: string;
  citySlug?: string;
  radiusKm?: number;
  sellerType?: SellerType;
  sortBy?: SortBy;
  sortOrder?: SortOrder;
  page?: number;
  pageSize?: number;
  /** Internal source-page override used by the virtual pagination adapter. */
  sourcePage?: number;
  forceRefresh?: boolean;
}

export const SORT_BY_VALUES = [
  "relevance",
  "newest",
  "featured",
  "price",
  "mileage",
  "power",
] as const;
export type SortBy = (typeof SORT_BY_VALUES)[number];

export const SORT_ORDER_VALUES = ["asc", "desc"] as const;
export type SortOrder = (typeof SORT_ORDER_VALUES)[number];

export interface PaginationInfo {
  page: number;
  pageSize: number;
  totalResults: number;
  totalPages: number;
  hasNextPage: boolean;
}

export interface SearchResult {
  listings: CarListing[];
  pagination: PaginationInfo | null;
  url: string;
  sourceUrls: string[];
  appliedFilters: AppliedFilter[];
  requestedFilters: AppliedFilter[];
  sourceAppliedFilters: AppliedFilter[];
  postFilters: PostFilter[];
  sourceTotalCount: number | null;
  partial: boolean;
  warnings: string[];
  retrievedAt: string;
  cached: boolean;
  cacheAgeMs: number | null;
}

export interface AppliedFilter {
  name: string;
  value: string;
  label?: string;
}

export interface PostFilter {
  name: string;
  value: string;
  note: string;
}

export interface ListingDetailsResult {
  listing: CarListing;
  cached: boolean;
  cacheAgeMs: number | null;
  warnings: string[];
}

export interface OfferComparison {
  field: string;
  label: string;
  values: Array<string | number | null>;
  missingIndexes: number[];
}

export interface ComparisonResult {
  listings: Array<{ url: string; title?: string; id?: string }>;
  fields: OfferComparison[];
  missingData: Array<{ url: string; fields: string[] }>;
  retrievedAt: string;
}

export interface ListingStats {
  sampleSize: number;
  sourceTotalCount: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  medianPrice: number | null;
  averagePrice: number | null;
  medianMileage: number | null;
  averagePricePerYear: number | null;
  excludedInvalid: number;
  sampleTooSmall: boolean;
  note: string;
  retrievedAt: string;
  filters: AppliedFilter[];
}
