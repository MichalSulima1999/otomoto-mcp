/**
 * Recommendation service: turns an observed market sample into a shortlist
 * with transparent reasons.
 *
 * Design rules:
 * - every criterion is reported with its own value, weight and source, so the
 *   ranking can be recomputed by the caller;
 * - a missing source value never becomes a zero and never becomes a fact: it
 *   makes the criterion "not evaluable" and is excluded from the weighted
 *   total, which the response states;
 * - model-level opinions come from the curated knowledge base and are always
 *   labelled as opinions about a generation, never as facts about one offer;
 * - the tool never says that a car is safe, problem-free or the best option.
 */

import type { ScopedLogger } from "../utils/logger.js";
import type { SearchService } from "./search-service.js";
import type { ListingService } from "./listing-service.js";
import type { ModelInsightsService } from "./model-insights-service.js";
import {
  normaliseInsightKey,
  type ModelInsight,
} from "../knowledge/model-insights.js";
import type {
  CarListing,
  SearchFilters,
  SellerType,
} from "../otomoto/types.js";

export const RECOMMENDATION_CRITERIA = [
  "price",
  "year",
  "mileage",
  "equipment",
  "seller",
  "documentation",
] as const;
export type RecommendationCriterion = (typeof RECOMMENDATION_CRITERIA)[number];

export const DEFAULT_WEIGHTS: Record<RecommendationCriterion, number> = {
  price: 0.3,
  year: 0.15,
  mileage: 0.2,
  equipment: 0.15,
  seller: 0.05,
  documentation: 0.15,
};

export interface RecommendationPreferences {
  maxPrice?: number;
  minYear?: number;
  maxMileage?: number;
  preferredMakes?: string[];
  preferredModels?: string[];
  requiredEquipment?: string[];
  sellerType?: SellerType;
  /** Number of offers in the shortlist (1..10). */
  limit?: number;
  /** Fetch detail pages for the shortlist (default true). */
  enrich?: boolean;
  /** Optional overrides of the default criterion weights. */
  weights?: Partial<Record<RecommendationCriterion, number>>;
}

export interface CriterionResult {
  key: RecommendationCriterion;
  label: string;
  weight: number;
  /** 0..1, or null when the source data does not allow a verdict. */
  score: number | null;
  detail: string;
}

export interface CarRecommendation {
  rank: number;
  listing: CarListing;
  score: {
    total: number | null;
    criteria: CriterionResult[];
  };
  reasons: string[];
  /** Cited, dated opinions about the model generation. */
  risks: ModelInsight[];
  inspectionChecklist: string[];
  warnings: string[];
}

export interface RecommendationResult {
  recommendations: CarRecommendation[];
  cohort: {
    definition: string;
    sampleSize: number;
    pricedSampleSize: number;
    sourceTotalCount: number | null;
    medianPrice: number | null;
    q1: number | null;
    q3: number | null;
    confidence: "low" | "medium" | "high";
  };
  preferences: RecommendationPreferences;
  weights: Record<RecommendationCriterion, number>;
  skipped: {
    count: number;
    reasons: Record<string, number>;
    /** Offers dropped because the shortlist was already full. */
    droppedByCut: number;
  };
  budget: {
    searchRequests: number;
    detailRequests: number;
    maxDetailRequests: number;
  };
  warnings: string[];
  retrievedAt: string;
}

const CRITERION_LABELS: Record<RecommendationCriterion, string> = {
  price: "Price against the observed cohort",
  year: "Year of production",
  mileage: "Mileage",
  equipment: "Required equipment",
  seller: "Seller type",
  documentation: "Documentation published in the listing",
};

const MAX_SHORTLIST = 10;
const COHORT_PAGE_SIZE = 50;

export class RecommendationService {
  constructor(
    private readonly deps: {
      logger: ScopedLogger;
      search: SearchService;
      details: ListingService;
      insights: ModelInsightsService;
    },
  ) {}

  async recommend(
    filters: SearchFilters,
    preferences: RecommendationPreferences = {},
    forceRefresh = false,
  ): Promise<RecommendationResult> {
    const limit = clampLimit(preferences.limit);
    const enrich = preferences.enrich ?? true;
    const { weights, ignored: ignoredWeights } = resolveWeights(
      preferences.weights,
    );
    const warnings: string[] = [];
    if (ignoredWeights.length > 0) {
      warnings.push(
        `Ignored invalid criterion weight(s): ${ignoredWeights.join(", ")}. The default weight was kept.`,
      );
    }

    const searchFilters: SearchFilters = {
      ...filters,
      forceRefresh,
    };
    // A preference always wins over the same filter field, and the override is
    // reported so the caller can see which filters actually reached the source.
    const overridden: string[] = [];
    if (preferences.maxPrice !== undefined) {
      if (
        filters.priceMax !== undefined &&
        filters.priceMax !== preferences.maxPrice
      )
        overridden.push("priceMax");
      searchFilters.priceMax = preferences.maxPrice;
    }
    if (preferences.minYear !== undefined) {
      if (
        filters.yearMin !== undefined &&
        filters.yearMin !== preferences.minYear
      )
        overridden.push("yearMin");
      searchFilters.yearMin = preferences.minYear;
    }
    if (preferences.maxMileage !== undefined) {
      if (
        filters.mileageMax !== undefined &&
        filters.mileageMax !== preferences.maxMileage
      )
        overridden.push("mileageMax");
      searchFilters.mileageMax = preferences.maxMileage;
    }
    if (preferences.sellerType !== undefined) {
      if (
        filters.sellerType !== undefined &&
        filters.sellerType !== preferences.sellerType
      )
        overridden.push("sellerType");
      searchFilters.sellerType = preferences.sellerType;
    }
    if (overridden.length > 0) {
      warnings.push(
        `The preference overrode the search filter(s): ${overridden.join(", ")}.`,
      );
    }

    const search = await this.deps.search.search({
      ...searchFilters,
      page: 1,
      pageSize: COHORT_PAGE_SIZE,
    });
    warnings.push(...search.warnings);

    const cohortPrices = search.listings
      .map((listing) => listing.price)
      .filter((price): price is number => price !== undefined && price >= 0)
      .sort((a, b) => a - b);

    const skippedReasons: Record<string, number> = {};
    const candidates = search.listings.filter((listing) => {
      const reason = rejectionReason(listing, preferences);
      if (reason === null) return true;
      skippedReasons[reason] = (skippedReasons[reason] ?? 0) + 1;
      return false;
    });

    if (candidates.length === 0) {
      warnings.push(
        "No listing in the observed sample satisfies the stated preferences.",
      );
    }

    const preliminary = candidates
      .map((listing) => ({
        listing,
        score: this.partialScore(listing, cohortPrices, preferences),
      }))
      .sort((left, right) => right.score - left.score)
      .slice(0, limit);
    // The shortlist is cut before the detail pages are read, so the offers
    // left out by this cut never enter the final ranking. The count is
    // reported instead of silently shrinking the candidate pool.
    const droppedByCut = Math.max(0, candidates.length - preliminary.length);

    const recommendations: CarRecommendation[] = [];
    let detailRequests = 0;

    for (const candidate of preliminary) {
      let listing = candidate.listing;
      const listingWarnings: string[] = [
        ...unverifiedPreferenceWarnings(listing, preferences),
      ];

      if (enrich) {
        try {
          const details = await this.deps.details.getDetails(
            listing.url,
            forceRefresh,
          );
          // The budget counts source requests, so a listing served from the
          // local cache is not charged to it.
          if (!details.cached) detailRequests += 1;
          listing = details.listing;
          listingWarnings.push(...details.warnings);
        } catch (error) {
          // A failed lookup always attempted a source request.
          detailRequests += 1;
          listingWarnings.push(
            `Details could not be retrieved: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }

      const criteria = this.buildCriteria(
        listing,
        cohortPrices,
        preferences,
        weights,
        enrich,
      );
      const total = weightedTotal(criteria);
      const reasons = criteria
        .filter((criterion) => criterion.score !== null)
        .map((criterion) => `${criterion.label}: ${criterion.detail}`);
      const { risks, warnings: riskWarnings } = this.collectRisks(listing);
      listingWarnings.push(...riskWarnings);
      const checklist = this.buildChecklist(listing, risks);

      recommendations.push({
        rank: 0,
        listing,
        score: { total, criteria },
        reasons,
        risks,
        inspectionChecklist: checklist,
        warnings: listingWarnings,
      });
    }

    recommendations.sort((left, right) => {
      const leftScore = left.score.total ?? -1;
      const rightScore = right.score.total ?? -1;
      if (leftScore !== rightScore) return rightScore - leftScore;
      return (
        (left.listing.price ?? Infinity) - (right.listing.price ?? Infinity)
      );
    });
    recommendations.forEach((recommendation, index) => {
      recommendation.rank = index + 1;
    });

    if (cohortPrices.length < 10) {
      warnings.push(
        `The observed cohort is small (${cohortPrices.length} priced offer(s)); the price criterion is indicative only.`,
      );
    }
    if (!enrich) {
      warnings.push(
        "Detail pages were not fetched (enrich=false), so the equipment and documentation criteria could not be evaluated.",
      );
    }

    this.deps.logger.info("recommendations computed", {
      sample: search.listings.length,
      candidates: candidates.length,
      shortlist: recommendations.length,
      detailRequests,
    });

    return {
      recommendations,
      cohort: {
        definition: describeCohort(searchFilters, search.listings.length),
        sampleSize: search.listings.length,
        pricedSampleSize: cohortPrices.length,
        sourceTotalCount: search.sourceTotalCount,
        medianPrice: median(cohortPrices),
        q1: quantile(cohortPrices, 0.25),
        q3: quantile(cohortPrices, 0.75),
        confidence:
          cohortPrices.length < 10
            ? "low"
            : cohortPrices.length < 30
              ? "medium"
              : "high",
      },
      preferences,
      weights,
      skipped: {
        count: Object.values(skippedReasons).reduce(
          (sum, value) => sum + value,
          0,
        ),
        reasons: skippedReasons,
        droppedByCut,
      },
      budget: {
        searchRequests: search.cached ? 0 : search.sourceUrls.length,
        detailRequests,
        maxDetailRequests: limit,
      },
      warnings,
      retrievedAt: new Date().toISOString(),
    };
  }

  /** Score used to order candidates before the optional detail enrichment. */
  private partialScore(
    listing: CarListing,
    cohortPrices: number[],
    preferences: RecommendationPreferences,
  ): number {
    let score = 0;
    let applied = 0;
    if (listing.price !== undefined && cohortPrices.length > 0) {
      score += priceScore(listing.price, cohortPrices);
      applied += 1;
    }
    if (preferences.minYear !== undefined && listing.year !== undefined) {
      score += listing.year >= preferences.minYear ? 1 : 0;
      applied += 1;
    }
    if (preferences.maxMileage !== undefined && listing.mileage !== undefined) {
      score += mileageScore(listing.mileage, preferences.maxMileage);
      applied += 1;
    }
    return applied === 0 ? 0 : score / applied;
  }

  /** Builds every criterion result for one listing. */
  private buildCriteria(
    listing: CarListing,
    cohortPrices: number[],
    preferences: RecommendationPreferences,
    weights: Record<RecommendationCriterion, number>,
    enriched: boolean,
  ): CriterionResult[] {
    const criteria: CriterionResult[] = [];

    if (listing.price === undefined) {
      criteria.push({
        key: "price",
        label: CRITERION_LABELS.price,
        weight: weights.price,
        score: null,
        detail:
          "The listing does not publish a price, so no comparison is possible.",
      });
    } else if (cohortPrices.length === 0) {
      criteria.push({
        key: "price",
        label: CRITERION_LABELS.price,
        weight: weights.price,
        score: null,
        detail: "The observed cohort has no priced offer to compare against.",
      });
    } else {
      const price = listing.price;
      const percentile =
        cohortPrices.filter((cohortPrice) => cohortPrice <= price).length /
        cohortPrices.length;
      const cohortMedian = median(cohortPrices) ?? price;
      const difference = price - cohortMedian;
      criteria.push({
        key: "price",
        label: CRITERION_LABELS.price,
        weight: weights.price,
        score: priceScore(price, cohortPrices),
        detail:
          `${formatPln(price)} is cheaper than ${Math.round(percentile * 100)}% of the cohort ` +
          `(median ${formatPln(cohortMedian)}, ${difference <= 0 ? "" : "+"}${formatPln(difference)} against the median).`,
      });
    }

    if (preferences.minYear === undefined) {
      criteria.push({
        key: "year",
        label: CRITERION_LABELS.year,
        weight: weights.year,
        score: null,
        detail: "No minimum year was requested.",
      });
    } else if (listing.year === undefined) {
      criteria.push({
        key: "year",
        label: CRITERION_LABELS.year,
        weight: weights.year,
        score: null,
        detail: `The listing does not publish a year, so the minimum year (${preferences.minYear}) cannot be verified.`,
      });
    } else {
      criteria.push({
        key: "year",
        label: CRITERION_LABELS.year,
        weight: weights.year,
        score: listing.year >= preferences.minYear ? 1 : 0,
        detail: `Year ${listing.year} against the requested minimum ${preferences.minYear}.`,
      });
    }

    if (preferences.maxMileage === undefined) {
      criteria.push({
        key: "mileage",
        label: CRITERION_LABELS.mileage,
        weight: weights.mileage,
        score: null,
        detail: "No maximum mileage was requested.",
      });
    } else if (listing.mileage === undefined) {
      criteria.push({
        key: "mileage",
        label: CRITERION_LABELS.mileage,
        weight: weights.mileage,
        score: null,
        detail: `The listing does not publish a mileage, so the maximum (${preferences.maxMileage} km) cannot be verified.`,
      });
    } else {
      criteria.push({
        key: "mileage",
        label: CRITERION_LABELS.mileage,
        weight: weights.mileage,
        score: mileageScore(listing.mileage, preferences.maxMileage),
        detail: `${listing.mileage.toLocaleString("pl-PL")} km against the requested maximum ${preferences.maxMileage.toLocaleString("pl-PL")} km.`,
      });
    }

    const required = preferences.requiredEquipment ?? [];
    if (required.length === 0) {
      criteria.push({
        key: "equipment",
        label: CRITERION_LABELS.equipment,
        weight: weights.equipment,
        score: null,
        detail: "No required equipment was requested.",
      });
    } else if (!enriched) {
      criteria.push({
        key: "equipment",
        label: CRITERION_LABELS.equipment,
        weight: weights.equipment,
        score: null,
        detail:
          "Equipment is only published on the detail page, which was not fetched for this call.",
      });
    } else if (listing.equipment.length === 0) {
      // The parser cannot tell an empty equipment section from a missing one,
      // so an empty list proves nothing about the car's equipment.
      criteria.push({
        key: "equipment",
        label: CRITERION_LABELS.equipment,
        weight: weights.equipment,
        score: null,
        detail:
          "The listing publishes no equipment entries, so the requested equipment cannot be verified.",
      });
    } else {
      const haystack = equipmentText(listing);
      const missing = required.filter(
        (term) => !containsEquipmentTerm(haystack, normaliseInsightKey(term)),
      );
      criteria.push({
        key: "equipment",
        label: CRITERION_LABELS.equipment,
        weight: weights.equipment,
        score: (required.length - missing.length) / required.length,
        detail:
          missing.length === 0
            ? `All requested equipment is listed: ${required.join(", ")}.`
            : `Not found in the published equipment list: ${missing.join(", ")}.`,
      });
    }

    if (preferences.sellerType === undefined) {
      criteria.push({
        key: "seller",
        label: CRITERION_LABELS.seller,
        weight: weights.seller,
        score: null,
        detail: "No seller type was requested.",
      });
    } else if (listing.sellerType === undefined) {
      criteria.push({
        key: "seller",
        label: CRITERION_LABELS.seller,
        weight: weights.seller,
        score: null,
        detail:
          "The listing does not publish the seller type, so the preference cannot be verified.",
      });
    } else {
      criteria.push({
        key: "seller",
        label: CRITERION_LABELS.seller,
        weight: weights.seller,
        score: listing.sellerType === preferences.sellerType ? 1 : 0,
        detail: `Seller type: ${listing.sellerType} (requested: ${preferences.sellerType}).`,
      });
    }

    if (!enriched) {
      criteria.push({
        key: "documentation",
        label: CRITERION_LABELS.documentation,
        weight: weights.documentation,
        score: null,
        detail:
          "Documentation fields are only published on the detail page, which was not fetched for this call.",
      });
    } else {
      const signals = documentationSignals(listing);
      const published = signals.filter((signal) => signal.state !== "unknown");
      const present = published.filter((signal) => signal.state === "present");
      criteria.push({
        key: "documentation",
        label: CRITERION_LABELS.documentation,
        weight: weights.documentation,
        // Only the signals the listing actually publishes are scored. A field
        // the source never mentioned is not evidence that it is missing.
        score:
          published.length === 0 ? null : present.length / published.length,
        detail:
          published.length === 0
            ? "The listing publishes no documentation fields, so documentation cannot be assessed."
            : `Published documentation signals: ${present.length}/${published.length} (${signals
                .map(
                  (signal) =>
                    `${signal.label}: ${describeSignalState(signal.state)}`,
                )
                .join(", ")}).`,
      });
    }

    return criteria;
  }

  /**
   * Collects cited, dated model-level insights for the listing.
   *
   * Generation-specific claims are preferred. When the curated corpus has no
   * record for the generation the source publishes, the model-level records
   * are used instead and the caller is told that the generation does not
   * match the curated one.
   */
  private collectRisks(listing: CarListing): {
    risks: ModelInsight[];
    warnings: string[];
  } {
    if (!listing.make || !listing.model) return { risks: [], warnings: [] };
    const base = { make: listing.make, model: listing.model };
    if (listing.generation !== undefined) {
      const specific = this.deps.insights.query({
        ...base,
        generation: listing.generation,
      });
      if (specific.matched > 0)
        return { risks: specific.insights, warnings: [] };
    }
    const fallback = this.deps.insights.query(base);
    const warnings: string[] = [];
    const otherGeneration = fallback.insights.filter(
      (insight) =>
        insight.generation !== undefined &&
        listing.generation !== undefined &&
        !insight.generation
          .toLowerCase()
          .includes(listing.generation.toLowerCase()) &&
        !listing.generation
          .toLowerCase()
          .includes(insight.generation.toLowerCase()),
    );
    if (otherGeneration.length > 0) {
      warnings.push(
        `The curated insights cover a different generation than the listing publishes (${otherGeneration
          .map((insight) => insight.generation ?? "?")
          .join(
            ", ",
          )} vs ${listing.generation}); they describe the model, not this exact generation.`,
      );
    }
    return { risks: fallback.insights, warnings };
  }

  /** Builds a pre-purchase checklist from the cited insights and the listing. */
  private buildChecklist(listing: CarListing, risks: ModelInsight[]): string[] {
    const checklist = new Set<string>();
    for (const risk of risks) {
      for (const point of risk.inspectionPoints ?? []) checklist.add(point);
    }
    if (!listing.vin && listing.hasVin !== true) {
      checklist.add(
        "Poproś o numer VIN i zweryfikuj go w bazie historii pojazdu.",
      );
    }
    if (listing.serviceHistory !== true) {
      checklist.add(
        "Poproś o książkę serwisową lub faktury — brak historii serwisowej w ogłoszeniu.",
      );
    }
    if (listing.damaged === true) {
      checklist.add(
        "Sprzedawca deklaruje, że auto jest uszkodzone — zweryfikuj zakres szkód na podstawie dokumentów.",
      );
    } else if (listing.noAccident === false) {
      checklist.add(
        "Sprzedawca deklaruje, że auto było w kolizji — zweryfikuj zakres szkód na podstawie dokumentów.",
      );
    } else if (listing.noAccident === true) {
      checklist.add(
        "Sprzedawca deklaruje brak szkód — deklaracja nie jest potwierdzona, sprawdź historię pojazdu i pomiar lakieru.",
      );
    }
    if (listing.images.length === 0) {
      checklist.add("Poproś o zdjęcia — oferta nie publikuje żadnych.");
    }
    return [...checklist];
  }
}

/** Whether the source published a signal, published its absence, or said nothing. */
type SignalState = "present" | "absent" | "unknown";

interface DocumentationSignal {
  label: string;
  state: SignalState;
}

/**
 * Lists the documentation signals published in a detail page.
 *
 * A signal is `present` when the source published it, `absent` when the source
 * positively published that it is not there, and `unknown` when the source did
 * not mention it at all. Only the first two count towards the score.
 */
function documentationSignals(listing: CarListing): DocumentationSignal[] {
  const vin: SignalState =
    listing.hasVin === true || Boolean(listing.vin)
      ? "present"
      : listing.hasVin === false
        ? "absent"
        : "unknown";
  const registration: SignalState =
    listing.hasRegistration === true || Boolean(listing.registration)
      ? "present"
      : listing.hasRegistration === false
        ? "absent"
        : "unknown";
  const serviceHistory: SignalState =
    listing.serviceHistory === true
      ? "present"
      : listing.serviceHistory === false
        ? "absent"
        : "unknown";
  const accidentInformation: SignalState =
    listing.accidentInformation !== undefined ? "present" : "unknown";
  const photos: SignalState =
    listing.images.length >= 3
      ? "present"
      : listing.images.length > 0
        ? "absent"
        : "unknown";

  return [
    { label: "VIN", state: vin },
    { label: "registration", state: registration },
    { label: "service history", state: serviceHistory },
    { label: "accident information", state: accidentInformation },
    { label: "photos", state: photos },
  ];
}

function describeSignalState(state: SignalState): string {
  if (state === "present") return "yes";
  if (state === "absent") return "no";
  return "not published";
}

/** Returns the reason a listing is rejected, or null when it stays in. */
function rejectionReason(
  listing: CarListing,
  preferences: RecommendationPreferences,
): string | null {
  if (listing.price === undefined) return "price-not-published";
  if (
    preferences.maxPrice !== undefined &&
    listing.price > preferences.maxPrice
  ) {
    return "above-budget";
  }
  if (preferences.minYear !== undefined && listing.year !== undefined) {
    if (listing.year < preferences.minYear) return "too-old";
  }
  if (
    preferences.maxMileage !== undefined &&
    listing.mileage !== undefined &&
    listing.mileage > preferences.maxMileage
  ) {
    return "mileage-too-high";
  }
  if (
    preferences.preferredMakes !== undefined &&
    preferences.preferredMakes.length > 0 &&
    listing.make !== undefined
  ) {
    const makes = preferences.preferredMakes.map(normaliseInsightKey);
    if (!makes.includes(normaliseInsightKey(listing.make))) {
      return "not-preferred-make";
    }
  }
  if (
    preferences.preferredModels !== undefined &&
    preferences.preferredModels.length > 0 &&
    listing.model !== undefined
  ) {
    const models = preferences.preferredModels.map(normaliseInsightKey);
    if (!models.includes(normaliseInsightKey(listing.model))) {
      return "not-preferred-model";
    }
  }
  return null;
}

/**
 * Reports preferences that could not be checked because the source did not
 * publish the field. The offer is kept (nothing is invented), but the caller
 * is told that the preference stayed unverified.
 */
function unverifiedPreferenceWarnings(
  listing: CarListing,
  preferences: RecommendationPreferences,
): string[] {
  const warnings: string[] = [];
  if (
    preferences.preferredMakes !== undefined &&
    preferences.preferredMakes.length > 0 &&
    listing.make === undefined
  ) {
    warnings.push(
      "The listing does not publish a make, so the preferred-make filter could not be verified.",
    );
  }
  if (
    preferences.preferredModels !== undefined &&
    preferences.preferredModels.length > 0 &&
    listing.model === undefined
  ) {
    warnings.push(
      "The listing does not publish a model, so the preferred-model filter could not be verified.",
    );
  }
  return warnings;
}

/**
 * One minus the share of the cohort priced at or below this offer: the most
 * expensive offer scores 0, the cheapest one scores highest. The value is
 * reported as a percentile next to the criterion, so the caller can recompute
 * it from the cohort prices.
 */
function priceScore(price: number, cohortPrices: number[]): number {
  if (cohortPrices.length === 0) return 0;
  const atOrBelow =
    cohortPrices.filter((cohortPrice) => cohortPrice <= price).length /
    cohortPrices.length;
  return 1 - atOrBelow;
}

/** 1 when the mileage is far below the cap, 0 when it exceeds it. */
function mileageScore(mileage: number, maxMileage: number): number {
  if (maxMileage <= 0) return 0;
  if (mileage > maxMileage) return 0;
  return Math.max(0, Math.min(1, 1 - mileage / maxMileage));
}

function weightedTotal(criteria: CriterionResult[]): number | null {
  let sum = 0;
  let weight = 0;
  for (const criterion of criteria) {
    if (criterion.score === null) continue;
    sum += criterion.score * criterion.weight;
    weight += criterion.weight;
  }
  if (weight === 0) return null;
  return Math.round((sum / weight) * 1000) / 1000;
}

function resolveWeights(
  overrides: Partial<Record<RecommendationCriterion, number>> | undefined,
): {
  weights: Record<RecommendationCriterion, number>;
  /** Names of the overrides that were rejected, reported to the caller. */
  ignored: string[];
} {
  const weights = { ...DEFAULT_WEIGHTS };
  const ignored: string[] = [];
  if (!overrides) return { weights, ignored };
  for (const [key, value] of Object.entries(overrides)) {
    // Weights are relative multipliers, so any non-negative finite number is
    // meaningful; only invalid values are rejected.
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      ignored.push(`${key}=${String(value)}`);
      continue;
    }
    weights[key as RecommendationCriterion] = value;
  }
  return { weights, ignored };
}

function clampLimit(limit: number | undefined): number {
  if (limit === undefined) return 5;
  return Math.max(1, Math.min(MAX_SHORTLIST, Math.trunc(limit)));
}

/** Joins the published equipment into one searchable text. */
function equipmentText(listing: CarListing): string {
  const parts: string[] = [];
  for (const group of listing.equipment) {
    parts.push(group.label);
    parts.push(...group.values);
  }
  return normaliseInsightKey(parts.join(" "));
}

/**
 * Matches an equipment term against the published equipment text.
 *
 * The term must match whole words, so "radio" does not match "radiotelefon".
 * A multi-word term matches when its words appear in that order, not
 * necessarily next to each other.
 */
function containsEquipmentTerm(haystack: string, needle: string): boolean {
  if (needle.length === 0) return false;
  const words = needle.split(" ").filter((word) => word.length > 0);
  if (words.length === 0) return false;
  let position = 0;
  for (const word of words) {
    let index = haystack.indexOf(word, position);
    // Skip occurrences that are not whole words ("radio" in "radiotelefon").
    while (index !== -1 && !isWordBoundary(haystack, index, word.length)) {
      index = haystack.indexOf(word, index + 1);
    }
    if (index === -1) return false;
    position = index + word.length;
  }
  return true;
}

/** True when the matched word starts and ends on a word boundary. */
function isWordBoundary(
  haystack: string,
  index: number,
  length: number,
): boolean {
  if (index > 0 && haystack[index - 1] !== " ") return false;
  const end = index + length;
  return end >= haystack.length || haystack[end] === " ";
}

function describeCohort(filters: SearchFilters, sampleSize: number): string {
  const parts: string[] = [];
  if (filters.make) parts.push(filters.make);
  if (filters.model) parts.push(filters.model);
  if (filters.priceMin !== undefined || filters.priceMax !== undefined) {
    parts.push(`${filters.priceMin ?? "any"}–${filters.priceMax ?? "any"} PLN`);
  }
  if (filters.yearMin !== undefined || filters.yearMax !== undefined) {
    parts.push(`${filters.yearMin ?? "any"}–${filters.yearMax ?? "any"}`);
  }
  if (filters.mileageMax !== undefined) {
    parts.push(`do ${filters.mileageMax.toLocaleString("pl-PL")} km`);
  }
  if (filters.sellerType) parts.push(`sprzedawca: ${filters.sellerType}`);
  const definition = parts.length > 0 ? parts.join(", ") : "bez filtrów";
  return `${definition} (${sampleSize} obserwowanych ofert)`;
}

function formatPln(value: number): string {
  return `${Math.round(value).toLocaleString("pl-PL")} PLN`;
}

function median(sorted: number[]): number | null {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? null;
  return Math.round(((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2);
}

function quantile(sorted: number[], q: number): number | null {
  if (sorted.length === 0) return null;
  if (sorted.length === 1) return sorted[0] ?? null;
  const position = (sorted.length - 1) * q;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  const lowerValue = sorted[lower] ?? 0;
  const upperValue = sorted[upper] ?? lowerValue;
  return Math.round(
    lowerValue + (upperValue - lowerValue) * (position - lower),
  );
}
