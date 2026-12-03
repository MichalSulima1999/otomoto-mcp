/**
 * Curated model knowledge: cited, dated claims about a make/model.
 *
 * The knowledge base is a read-only, version-controlled corpus. It never
 * scrapes forums at runtime and never synthesises a claim: every record points
 * at one source that a human reviewed and dated.
 *
 * Two rules are enforced at load time:
 * - a record without a source URL is rejected;
 * - a record without any date (publication or access) is rejected.
 *
 * Community records are opinions. They describe what owners reported about a
 * generation, never the condition of one specific listing.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

export const INSIGHT_CATEGORIES = [
  "reliability",
  "typical-faults",
  "running-costs",
  "owner-sentiment",
] as const;
export type InsightCategory = (typeof INSIGHT_CATEGORIES)[number];

export const INSIGHT_SOURCE_TYPES = [
  "official",
  "technical",
  "community",
] as const;
export type InsightSourceType = (typeof INSIGHT_SOURCE_TYPES)[number];

export const INSIGHT_CONFIDENCES = ["low", "medium", "high"] as const;
export type InsightConfidence = (typeof INSIGHT_CONFIDENCES)[number];

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "expected an ISO date (YYYY-MM-DD)");

/** One cited, dated claim about a model generation. */
export const modelInsightSchema = z
  .object({
    id: z.string().min(1).max(120),
    make: z.string().min(1).max(80),
    model: z.string().min(1).max(120),
    /**
     * Other names the same model is known by (for example "Micra III" for
     * "Micra K12"). A query for an alias matches the record as well.
     */
    modelAliases: z.array(z.string().min(1).max(120)).max(5).optional(),
    generation: z.string().min(1).max(80).optional(),
    engine: z.string().min(1).max(120).optional(),
    years: z
      .object({
        from: z.number().int().min(1900).max(2200),
        to: z.number().int().min(1900).max(2200),
      })
      .optional(),
    category: z.enum(INSIGHT_CATEGORIES),
    claim: z.string().min(1).max(1500),
    language: z.enum(["pl", "en"]).optional(),
    sourceType: z.enum(INSIGHT_SOURCE_TYPES),
    sourceUrl: z.string().url(),
    publisher: z.string().min(1).max(120),
    /** Publication date, when the source exposes one. */
    publishedAt: isoDateSchema.optional(),
    /** Date on which this repository verified the source. Always present. */
    accessedAt: isoDateSchema,
    sampleSize: z.number().int().positive().optional(),
    confidence: z.enum(INSIGHT_CONFIDENCES),
    inspectionPoints: z.array(z.string().min(1).max(300)).max(12).optional(),
  })
  .strict();

export type ModelInsight = z.infer<typeof modelInsightSchema>;

/**
 * Shape of one corpus file.
 *
 * The records are deliberately not validated here: each record is checked on
 * its own by the loader, so a single malformed record rejects only itself.
 */
export const modelInsightsFileSchema = z
  .object({
    schemaVersion: z.literal(1).optional(),
    records: z.array(z.unknown()),
  })
  .strict();

export interface ModelInsightsLoadError {
  file: string;
  message: string;
}

export interface ModelInsightsCorpus {
  records: ModelInsight[];
  errors: ModelInsightsLoadError[];
  directory: string;
  loadedAt: string;
}

/**
 * Default location of the curated corpus. Resolved from the module URL so it
 * works the same from `src/` during development and from `dist/` after a build.
 */
export function defaultModelInsightsDirectory(): string {
  return fileURLToPath(new URL("../../data/model-insights/", import.meta.url));
}

/**
 * Loads every `*.json` file in the corpus directory.
 *
 * A malformed file never stops the server: it is reported as a load error and
 * the remaining files are still served.
 */
export function loadModelInsights(
  directory: string = defaultModelInsightsDirectory(),
): ModelInsightsCorpus {
  const errors: ModelInsightsLoadError[] = [];
  const records: ModelInsight[] = [];

  let files: string[];
  try {
    files = readdirSync(directory)
      .filter((name) => name.toLowerCase().endsWith(".json"))
      .sort();
  } catch (error) {
    errors.push({
      file: directory,
      message: `Could not read the model-insights directory: ${message(error)}`,
    });
    return {
      records,
      errors,
      directory,
      loadedAt: new Date().toISOString(),
    };
  }

  for (const file of files) {
    const path = join(directory, file);
    try {
      const raw = readFileSync(path, "utf8");
      const parsed: unknown = JSON.parse(raw);
      const validated = modelInsightsFileSchema.safeParse(parsed);
      if (!validated.success) {
        errors.push({
          file,
          message: `Rejected: ${validated.error.issues
            .map(
              (issue) => `${issue.path.join(".") || "file"}: ${issue.message}`,
            )
            .join("; ")}`,
        });
        continue;
      }
      // Every record is validated on its own, so one malformed record rejects
      // only itself and the rest of the file is still served.
      for (const [index, record] of validated.data.records.entries()) {
        const result = modelInsightSchema.safeParse(record);
        if (result.success) {
          records.push(result.data);
          continue;
        }
        const id =
          typeof record === "object" && record !== null && "id" in record
            ? String((record as { id: unknown }).id)
            : "without id";
        errors.push({
          file,
          message: `Rejected record ${index} (${id}): ${result.error.issues
            .map(
              (issue) =>
                `${issue.path.join(".") || "record"}: ${issue.message}`,
            )
            .join("; ")}`,
        });
      }
    } catch (error) {
      errors.push({ file, message: message(error) });
    }
  }

  return {
    records,
    errors,
    directory,
    loadedAt: new Date().toISOString(),
  };
}

/** Normalises a value for forgiving make/model comparisons. */
export function normaliseInsightKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
