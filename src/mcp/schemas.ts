/**
 * MCP tool schemas. Zod definitions are the single source of truth for both
 * runtime validation and the JSON Schema advertised to MCP clients.
 */

import { z } from "zod";
import {
  BODY_TYPES,
  CONDITIONS,
  FUEL_TYPES,
  GEARBOXES,
  SORT_BY_VALUES,
  SORT_ORDER_VALUES,
  type BodyType,
  type Condition,
  type FuelType,
  type Gearbox,
  type SellerType,
} from "../otomoto/types.js";

const pageSchema = z
  .number()
  .int()
  .min(1)
  .max(200)
  .describe("1-based page number (default 1)")
  .optional();

const pageSizeSchema = z
  .number()
  .int()
  .min(1)
  .max(50)
  .describe("Results per page, 1..50 (default 20)")
  .optional();

const forceRefreshSchema = z
  .boolean()
  .describe("Bypass the local cache and fetch fresh data from Otomoto")
  .optional();

const numeric = (label: string, min = 0) =>
  z
    .number()
    .min(min)
    .describe(`${label} (PLN / km / cm3 / HP as appropriate)`)
    .optional();

const generationSchema = z
  .string()
  .min(1)
  .optional()
  .describe(
    "Exact lowercase Otomoto generation source ID (for example gen-g20-2019) or a human label. Only gen-... source IDs are sent exactly; other values are matched locally and reported in postFilters. Requires both make and model.",
  );

const bodyTypeSchema = z
  .enum(BODY_TYPES)
  .optional()
  .describe(
    "Body type; crossover and mpv have no verified exact Otomoto enum and are post-filtered locally",
  );

export const searchOffersInputSchema = z.object({
  query: z
    .string()
    .min(1)
    .describe(
      "Free-text terms matched locally against title/make/model/version/description (post-filter)",
    )
    .optional(),
  make: z.string().min(1).describe('Vehicle make, e.g. "BMW"').optional(),
  model: z.string().min(1).describe('Vehicle model, e.g. "Seria 3"').optional(),
  generation: generationSchema,
  priceMin: numeric("Minimum price in PLN"),
  priceMax: numeric("Maximum price in PLN"),
  yearMin: z
    .number()
    .int()
    .min(1900)
    .max(2200)
    .describe("Minimum production year")
    .optional(),
  yearMax: z
    .number()
    .int()
    .min(1900)
    .max(2200)
    .describe("Maximum production year")
    .optional(),
  mileageMax: z
    .number()
    .int()
    .min(0)
    .describe("Maximum mileage in km")
    .optional(),
  fuelType: z.enum(FUEL_TYPES).describe("Fuel type").optional(),
  bodyType: bodyTypeSchema,
  transmission: z
    .enum(["fwd", "rwd", "awd", "four-wheel-drive", "other"])
    .describe("Drivetrain")
    .optional(),
  gearbox: z.enum(GEARBOXES).describe("Gearbox type").optional(),
  condition: z.enum(CONDITIONS).describe("Vehicle condition").optional(),
  powerMin: z.number().int().min(0).describe("Minimum power in HP").optional(),
  powerMax: z.number().int().min(0).describe("Maximum power in HP").optional(),
  engineCapacityMin: z
    .number()
    .int()
    .min(0)
    .describe("Minimum engine capacity in cm3")
    .optional(),
  engineCapacityMax: z
    .number()
    .int()
    .min(0)
    .describe("Maximum engine capacity in cm3")
    .optional(),
  country: z
    .string()
    .min(1)
    .describe('Country of origin, e.g. "Polska" or "Poland"')
    .optional(),
  voivodeship: z
    .string()
    .min(1)
    .describe('Polish voivodeship, e.g. "mazowieckie"')
    .optional(),
  city: z.string().min(1).describe('City, e.g. "Warszawa"').optional(),
  citySlug: z
    .string()
    .min(1)
    .describe(
      'Exact Otomoto city path segment (advanced; overrides city), e.g. "miasto_lublin"',
    )
    .optional(),
  radiusKm: z
    .number()
    .int()
    .min(1)
    .max(300)
    .describe("Search radius in km around the city (requires city)")
    .optional(),
  sellerType: z
    .enum(["private", "professional"])
    .describe("Seller type (applied locally; Otomoto has no public parameter)")
    .optional(),
  sortBy: z.enum(SORT_BY_VALUES).describe("Sort field").optional(),
  sortOrder: z
    .enum(SORT_ORDER_VALUES)
    .describe("Sort direction (default desc)")
    .optional(),
  page: pageSchema,
  pageSize: pageSizeSchema,
  forceRefresh: forceRefreshSchema,
});

export type SearchOffersInput = z.infer<typeof searchOffersInputSchema>;

export const getOfferDetailsInputSchema = z.object({
  url: z
    .string()
    .url()
    .describe(
      "Full Otomoto listing URL, e.g. https://www.otomoto.pl/osobowe/oferta/....html",
    ),
  forceRefresh: forceRefreshSchema,
});

export type GetOfferDetailsInput = z.infer<typeof getOfferDetailsInputSchema>;

export const compareOffersInputSchema = z.object({
  urls: z
    .array(z.string().url())
    .min(2)
    .max(10)
    .describe("Between 2 and 10 Otomoto listing URLs"),
  forceRefresh: forceRefreshSchema,
});

export type CompareOffersInput = z.infer<typeof compareOffersInputSchema>;

export const getSearchUrlInputSchema = z
  .object({
    query: z.string().min(1).optional(),
    make: z.string().min(1).optional(),
    model: z.string().min(1).optional(),
    generation: generationSchema,
    priceMin: z.number().min(0).optional(),
    priceMax: z.number().min(0).optional(),
    yearMin: z.number().int().min(1900).max(2200).optional(),
    yearMax: z.number().int().min(1900).max(2200).optional(),
    mileageMax: z.number().int().min(0).optional(),
    fuelType: z.enum(FUEL_TYPES).optional(),
    bodyType: bodyTypeSchema,
    transmission: z
      .enum(["fwd", "rwd", "awd", "four-wheel-drive", "other"])
      .optional(),
    gearbox: z.enum(GEARBOXES).optional(),
    condition: z.enum(CONDITIONS).optional(),
    powerMin: z.number().int().min(0).optional(),
    powerMax: z.number().int().min(0).optional(),
    engineCapacityMin: z.number().int().min(0).optional(),
    engineCapacityMax: z.number().int().min(0).optional(),
    country: z.string().min(1).optional(),
    voivodeship: z.string().min(1).optional(),
    city: z.string().min(1).optional(),
    citySlug: z.string().min(1).optional(),
    radiusKm: z.number().int().min(1).max(300).optional(),
    sellerType: z.enum(["private", "professional"]).optional(),
    sortBy: z.enum(SORT_BY_VALUES).optional(),
    sortOrder: z.enum(SORT_ORDER_VALUES).optional(),
    page: pageSchema,
    pageSize: pageSizeSchema,
  })
  .describe("Same filters as search_offers; this tool does not fetch anything");

export type GetSearchUrlInput = z.infer<typeof getSearchUrlInputSchema>;

export const getListingStatsInputSchema = z.object({
  make: z.string().min(1).optional(),
  model: z.string().min(1).optional(),
  yearMin: z.number().int().min(1900).max(2200).optional(),
  yearMax: z.number().int().min(1900).max(2200).optional(),
  priceMin: z.number().min(0).optional(),
  priceMax: z.number().min(0).optional(),
  mileageMax: z.number().int().min(0).optional(),
  fuelType: z.enum(FUEL_TYPES).optional(),
  bodyType: bodyTypeSchema,
  transmission: z
    .enum(["fwd", "rwd", "awd", "four-wheel-drive", "other"])
    .optional(),
  gearbox: z.enum(GEARBOXES).optional(),
  condition: z.enum(CONDITIONS).optional(),
  powerMin: z.number().int().min(0).optional(),
  powerMax: z.number().int().min(0).optional(),
  engineCapacityMin: z.number().int().min(0).optional(),
  engineCapacityMax: z.number().int().min(0).optional(),
  country: z.string().min(1).optional(),
  voivodeship: z.string().min(1).optional(),
  city: z.string().min(1).optional(),
  citySlug: z.string().min(1).optional(),
  radiusKm: z.number().int().min(1).max(300).optional(),
  sellerType: z.enum(["private", "professional"]).optional(),
  maxListings: z
    .number()
    .int()
    .min(5)
    .max(200)
    .describe("Size of the observed sample (default 50)")
    .optional(),
  forceRefresh: forceRefreshSchema,
});

export type GetListingStatsInput = z.infer<typeof getListingStatsInputSchema>;

/** Convenience mapping used by the search service. */
export type SearchFiltersInput = {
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
  transmission?: "fwd" | "rwd" | "awd" | "four-wheel-drive" | "other";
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
  sortBy?: (typeof SORT_BY_VALUES)[number];
  sortOrder?: (typeof SORT_ORDER_VALUES)[number];
  page?: number;
  pageSize?: number;
  forceRefresh?: boolean;
};

export type GearboxFilter = Gearbox;
export { GEARBOXES };
