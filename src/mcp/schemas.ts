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
  carListingSchema,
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

export const getPriceHistoryInputSchema = z.object({
  url: z
    .string()
    .url()
    .describe(
      "Full Otomoto listing URL, e.g. https://www.otomoto.pl/osobowe/oferta/....html",
    ),
});

export type GetPriceHistoryInput = z.infer<typeof getPriceHistoryInputSchema>;

export const getMarketPositionInputSchema = z.object({
  url: z
    .string()
    .url()
    .describe("Full Otomoto listing URL to place inside a comparable cohort"),
  forceRefresh: forceRefreshSchema,
});

export type GetMarketPositionInput = z.infer<
  typeof getMarketPositionInputSchema
>;

/** Output shape advertised for `get_price_history`. */
export const getPriceHistoryOutputSchema = {
  ok: z.literal(true),
  url: z.string(),
  known: z.boolean(),
  status: z.enum(["active", "removed", "unknown"]),
  currentPrice: z.number().optional(),
  currency: z.string().optional(),
  firstSeenAt: z.number().nullable(),
  lastSeenAt: z.number().nullable(),
  priceChanges: z.number(),
  events: z.array(
    z.object({
      kind: z.enum([
        "created",
        "price_changed",
        "details_changed",
        "removed",
        "relisted",
        "unknown",
      ]),
      observedAt: z.number(),
      price: z.number().optional(),
      currency: z.string().optional(),
      fromPrice: z.number().optional(),
      toPrice: z.number().optional(),
      changedFields: z.array(z.string()).optional(),
    }),
  ),
  note: z.string(),
};

/** Output shape advertised for `get_market_position`. */
export const getMarketPositionOutputSchema = {
  ok: z.literal(true),
  listing: z.object({
    url: z.string(),
    title: z.string().optional(),
    price: z.number().optional(),
    currency: z.string().optional(),
    year: z.number().optional(),
    mileage: z.number().optional(),
    make: z.string().optional(),
    model: z.string().optional(),
    fuelType: z.string().optional(),
    gearbox: z.string().optional(),
    bodyType: z.string().optional(),
    transmission: z.string().optional(),
    source: z.enum(["stored_observation", "live_detail"]),
    observedAt: z.string(),
  }),
  cohort: z.object({
    definition: z.string(),
    appliedFilters: z.array(
      z.object({
        name: z.string(),
        value: z.string(),
        label: z.string().optional(),
      }),
    ),
    sampleSize: z.number(),
    pricedSampleSize: z.number(),
    sourceTotalCount: z.number().nullable(),
    sourceRequests: z.number(),
    missingFields: z.array(z.string()),
  }),
  price: z.object({
    percentile: z.number().nullable(),
    median: z.number().nullable(),
    q1: z.number().nullable(),
    q3: z.number().nullable(),
    min: z.number().nullable(),
    max: z.number().nullable(),
    rating: z.enum(["below_market", "market", "above_market", "unknown"]),
  }),
  confidence: z.enum(["low", "medium", "high"]),
  warnings: z.array(z.string()),
  retrievedAt: z.string(),
};

export const enrichOffersInputSchema = z.object({
  urls: z
    .array(z.string().url())
    .min(2)
    .max(10)
    .describe("Between 2 and 10 Otomoto listing URLs to resolve in one call"),
  forceRefresh: forceRefreshSchema,
});

export type EnrichOffersInput = z.infer<typeof enrichOffersInputSchema>;

export const getModelInsightsInputSchema = z.object({
  make: z.string().min(1).describe('Vehicle make, e.g. "Toyota"'),
  model: z
    .string()
    .min(1)
    .describe(
      'Vehicle model, e.g. "Yaris II" (a generation prefix also matches)',
    ),
  generation: z
    .string()
    .min(1)
    .optional()
    .describe('Optional generation, e.g. "II" or "MK6"'),
  engine: z
    .string()
    .min(1)
    .optional()
    .describe('Optional engine, e.g. "1.3 VVT-i"'),
});

export type GetModelInsightsInput = z.infer<typeof getModelInsightsInputSchema>;

const recommendationFiltersSchema = searchOffersInputSchema.omit({
  page: true,
  pageSize: true,
  forceRefresh: true,
});

const recommendationCriterionSchema = z.enum([
  "price",
  "year",
  "mileage",
  "equipment",
  "seller",
  "documentation",
]);

export const recommendCarsInputSchema = z.object({
  filters: recommendationFiltersSchema
    .optional()
    .describe(
      "Search filters; the same fields as search_offers without paging",
    ),
  preferences: z
    .object({
      maxPrice: z.number().min(0).optional(),
      minYear: z.number().int().min(1900).max(2200).optional(),
      maxMileage: z.number().int().min(0).optional(),
      preferredMakes: z.array(z.string().min(1)).max(10).optional(),
      preferredModels: z.array(z.string().min(1)).max(10).optional(),
      requiredEquipment: z.array(z.string().min(1)).max(10).optional(),
      sellerType: z.enum(["private", "professional"]).optional(),
      limit: z
        .number()
        .int()
        .min(1)
        .max(10)
        .describe("Shortlist size (default 5, maximum 10)")
        .optional(),
      enrich: z
        .boolean()
        .describe(
          "Fetch detail pages for the shortlist (default true). Enrichment uses one source request per shortlisted offer.",
        )
        .optional(),
      weights: z
        .object({
          price: z.number().optional(),
          year: z.number().optional(),
          mileage: z.number().optional(),
          equipment: z.number().optional(),
          seller: z.number().optional(),
          documentation: z.number().optional(),
        })
        .describe(
          "Optional overrides of the default criterion weights. Negative or non-finite values are ignored and reported in the response warnings.",
        )
        .optional(),
    })
    .optional()
    .describe("Buyer constraints and ranking preferences"),
  forceRefresh: forceRefreshSchema,
});

export type RecommendCarsInput = z.infer<typeof recommendCarsInputSchema>;

const modelInsightRecordSchema = z.object({
  id: z.string(),
  make: z.string(),
  model: z.string(),
  generation: z.string().optional(),
  engine: z.string().optional(),
  years: z
    .object({
      from: z.number(),
      to: z.number(),
    })
    .optional(),
  category: z.enum([
    "reliability",
    "typical-faults",
    "running-costs",
    "owner-sentiment",
  ]),
  claim: z.string(),
  language: z.enum(["pl", "en"]).optional(),
  sourceType: z.enum(["official", "technical", "community"]),
  sourceUrl: z.string(),
  publisher: z.string(),
  publishedAt: z.string().optional(),
  accessedAt: z.string(),
  sampleSize: z.number().optional(),
  confidence: z.enum(["low", "medium", "high"]),
  inspectionPoints: z.array(z.string()).optional(),
});

/** Output shape advertised for `enrich_offers`. */
export const enrichOffersOutputSchema = {
  ok: z.literal(true),
  results: z.array(
    z.discriminatedUnion("ok", [
      z.object({
        url: z.string(),
        ok: z.literal(true),
        listing: carListingSchema,
        cached: z.boolean(),
        cacheAgeMs: z.number().nullable(),
        warnings: z.array(z.string()),
      }),
      z.object({
        url: z.string(),
        ok: z.literal(false),
        code: z.string(),
        message: z.string(),
        retryable: z.boolean(),
        httpStatus: z.number().optional(),
      }),
    ]),
  ),
  succeeded: z.number(),
  failed: z.number(),
  budget: z.object({
    maxUrls: z.number(),
    requested: z.number(),
    detailRequests: z.number(),
  }),
  warnings: z.array(z.string()),
  retrievedAt: z.string(),
};

/** Output shape advertised for `get_model_insights`. */
export const getModelInsightsOutputSchema = {
  ok: z.literal(true),
  query: z.object({
    make: z.string(),
    model: z.string(),
    generation: z.string().optional(),
    engine: z.string().optional(),
  }),
  matched: z.number(),
  insights: z.array(modelInsightRecordSchema),
  sources: z.array(
    z.object({
      url: z.string(),
      publisher: z.string(),
      sourceType: z.enum(["official", "technical", "community"]),
      publishedAt: z.string().optional(),
      accessedAt: z.string(),
    }),
  ),
  coverage: z.object({
    reliability: z.number(),
    "typical-faults": z.number(),
    "running-costs": z.number(),
    "owner-sentiment": z.number(),
  }),
  note: z.string(),
  warnings: z.array(z.string()),
};

/** Output shape advertised for `recommend_cars`. */
export const recommendCarsOutputSchema = {
  ok: z.literal(true),
  recommendations: z.array(
    z.object({
      rank: z.number(),
      listing: carListingSchema,
      score: z.object({
        total: z.number().nullable(),
        criteria: z.array(
          z.object({
            key: recommendationCriterionSchema,
            label: z.string(),
            weight: z.number(),
            score: z.number().nullable(),
            detail: z.string(),
          }),
        ),
      }),
      reasons: z.array(z.string()),
      risks: z.array(modelInsightRecordSchema),
      inspectionChecklist: z.array(z.string()),
      warnings: z.array(z.string()),
    }),
  ),
  cohort: z.object({
    definition: z.string(),
    sampleSize: z.number(),
    pricedSampleSize: z.number(),
    sourceTotalCount: z.number().nullable(),
    medianPrice: z.number().nullable(),
    q1: z.number().nullable(),
    q3: z.number().nullable(),
    confidence: z.enum(["low", "medium", "high"]),
  }),
  preferences: z.record(z.string(), z.unknown()),
  weights: z.record(recommendationCriterionSchema, z.number()),
  skipped: z.object({
    count: z.number(),
    reasons: z.record(z.string(), z.number()),
    droppedByCut: z.number(),
  }),
  budget: z.object({
    searchRequests: z.number(),
    detailRequests: z.number(),
    maxDetailRequests: z.number(),
  }),
  warnings: z.array(z.string()),
  retrievedAt: z.string(),
};

/** Convenience mapping used by the search service. */ export type SearchFiltersInput =
  {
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
