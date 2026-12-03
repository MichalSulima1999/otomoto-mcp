/**
 * Model insights service: answers "what do owners and reviewers say about
 * this model?" with dated, cited claims.
 *
 * The service is read-only and offline: it serves the curated corpus that
 * lives in `data/model-insights/`. It never fetches a forum thread at runtime
 * and never turns community opinion into a fact about one specific listing.
 */

import type { ScopedLogger } from "../utils/logger.js";
import {
  loadModelInsights,
  normaliseInsightKey,
  type InsightCategory,
  type ModelInsight,
  type ModelInsightsCorpus,
} from "../knowledge/model-insights.js";

export interface ModelInsightsQuery {
  make: string;
  model: string;
  generation?: string;
  engine?: string;
}

export interface ModelInsightsSource {
  url: string;
  publisher: string;
  sourceType: ModelInsight["sourceType"];
  publishedAt?: string;
  accessedAt: string;
}

export interface ModelInsightsResult {
  query: {
    make: string;
    model: string;
    generation?: string;
    engine?: string;
  };
  matched: number;
  insights: ModelInsight[];
  sources: ModelInsightsSource[];
  coverage: Record<InsightCategory, number>;
  note: string;
  warnings: string[];
}

const NOTE =
  "Insights are dated claims from the cited sources. Community entries are owner or forum opinions about a generation, not verified facts and not a statement about the condition of a specific listing.";

const CONFIDENCE_ORDER: Record<ModelInsight["confidence"], number> = {
  high: 3,
  medium: 2,
  low: 1,
};

export class ModelInsightsService {
  private corpus: ModelInsightsCorpus | null = null;

  constructor(
    private readonly deps: {
      logger: ScopedLogger;
      directory?: string;
    },
  ) {}

  /** Loads the corpus once and keeps it in memory. */
  private load(): ModelInsightsCorpus {
    if (!this.corpus) {
      this.corpus = loadModelInsights(this.deps.directory);
      this.deps.logger.info("model insights corpus loaded", {
        directory: this.corpus.directory,
        records: this.corpus.records.length,
        errors: this.corpus.errors.length,
      });
    }
    return this.corpus;
  }

  /** Re-reads the corpus from disk. */
  reload(): ModelInsightsCorpus {
    this.corpus = null;
    return this.load();
  }

  /** Returns the loaded corpus without re-reading it. */
  status(): ModelInsightsCorpus {
    return this.load();
  }

  query(query: ModelInsightsQuery): ModelInsightsResult {
    const corpus = this.load();
    const warnings: string[] = corpus.errors.map(
      (error) => `Knowledge file ${error.file} was rejected: ${error.message}`,
    );

    const matched = corpus.records
      .filter((record) => matches(record, query))
      .sort(compareInsights);

    const sources: ModelInsightsSource[] = [];
    const seen = new Set<string>();
    for (const record of matched) {
      if (seen.has(record.sourceUrl)) continue;
      seen.add(record.sourceUrl);
      const source: ModelInsightsSource = {
        url: record.sourceUrl,
        publisher: record.publisher,
        sourceType: record.sourceType,
        accessedAt: record.accessedAt,
      };
      if (record.publishedAt !== undefined)
        source.publishedAt = record.publishedAt;
      sources.push(source);
    }

    const coverage: Record<InsightCategory, number> = {
      reliability: 0,
      "typical-faults": 0,
      "running-costs": 0,
      "owner-sentiment": 0,
    };
    for (const record of matched) coverage[record.category] += 1;

    if (matched.length === 0) {
      warnings.push(
        `No curated insight is available for ${query.make} ${query.model}. This means the corpus has no entry for this model, not that the model has no known issues.`,
      );
    }

    const result: ModelInsightsResult = {
      query: {
        make: query.make,
        model: query.model,
      },
      matched: matched.length,
      insights: matched,
      sources,
      coverage,
      note: NOTE,
      warnings,
    };
    if (query.generation !== undefined)
      result.query.generation = query.generation;
    if (query.engine !== undefined) result.query.engine = query.engine;

    return result;
  }
}

/** Checks whether a record answers the query. */
function matches(record: ModelInsight, query: ModelInsightsQuery): boolean {
  const makeKey = normaliseInsightKey(query.make);
  const modelKey = normaliseInsightKey(query.model);
  const recordMake = normaliseInsightKey(record.make);

  if (recordMake !== makeKey) return false;
  if (!modelMatches(record, modelKey)) return false;

  if (query.generation !== undefined && query.generation.trim() !== "") {
    if (!record.generation) return false;
    if (
      !looseEquals(
        normaliseInsightKey(record.generation),
        normaliseInsightKey(query.generation),
      )
    )
      return false;
  }

  if (query.engine !== undefined && query.engine.trim() !== "") {
    if (!record.engine) return false;
    if (
      !looseContains(
        normaliseInsightKey(record.engine),
        normaliseInsightKey(query.engine),
      )
    )
      return false;
  }

  return true;
}

/**
 * Matches the model name of a record against the queried model.
 *
 * The record's own name and every declared alias are compared, so a query for
 * "Micra III" finds the record curated as "Micra K12".
 */
function modelMatches(record: ModelInsight, modelKey: string): boolean {
  const names = [record.model, ...(record.modelAliases ?? [])];
  return names.some((name) => looseEquals(normaliseInsightKey(name), modelKey));
}

/** Equality that tolerates a generation suffix, e.g. "yaris" vs "yaris ii". */
function looseEquals(left: string, right: string): boolean {
  if (left === right) return true;
  return left.startsWith(`${right} `) || right.startsWith(`${left} `);
}

/** Containment that tolerates engine suffixes, e.g. "1 3" vs "1 3 vvt i 86 km". */
function looseContains(haystack: string, needle: string): boolean {
  if (haystack === needle) return true;
  if (haystack.includes(needle)) return true;
  if (needle.includes(haystack)) return true;
  return false;
}

function compareInsights(left: ModelInsight, right: ModelInsight): number {
  const confidence =
    CONFIDENCE_ORDER[right.confidence] - CONFIDENCE_ORDER[left.confidence];
  if (confidence !== 0) return confidence;
  const leftDate = left.publishedAt ?? left.accessedAt;
  const rightDate = right.publishedAt ?? right.accessedAt;
  if (leftDate !== rightDate) return rightDate.localeCompare(leftDate);
  return left.id.localeCompare(right.id);
}
