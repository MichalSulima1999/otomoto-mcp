import { afterEach, describe, expect, it } from "vitest";
import { createHarness, type Harness } from "../mocks/harness.js";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Logger } from "../../src/utils/logger.js";
import { ModelInsightsService } from "../../src/services/model-insights-service.js";
import { loadModelInsights } from "../../src/knowledge/model-insights.js";

describe("ModelInsightsService", () => {
  let h: Harness;
  afterEach(() => h?.dispose());

  it("returns cited, dated claims for a curated model", () => {
    h = createHarness([]);

    const result = h.insights.query({ make: "Toyota", model: "Yaris II" });

    expect(result.matched).toBeGreaterThan(0);
    expect(result.sources.length).toBeGreaterThan(0);
    for (const insight of result.insights) {
      expect(insight.sourceUrl).toMatch(/^https:\/\//);
      expect(insight.accessedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(insight.publisher.length).toBeGreaterThan(0);
      expect(insight.claim.length).toBeGreaterThan(0);
    }
    expect(result.coverage.reliability).toBeGreaterThan(0);
    expect(result.note).toContain("opinions");
  });

  it("matches a model by prefix so a generation query stays optional", () => {
    h = createHarness([]);

    const result = h.insights.query({ make: "toyota", model: "yaris" });

    expect(result.matched).toBeGreaterThan(0);
  });

  it("narrows the result to the requested generation", () => {
    h = createHarness([]);

    const result = h.insights.query({
      make: "Toyota",
      model: "Yaris II",
      generation: "II",
    });

    expect(result.matched).toBeGreaterThan(0);
    for (const insight of result.insights) {
      expect(insight.generation).toBe("II");
    }
  });

  it("reports an unknown model instead of inventing insights", () => {
    h = createHarness([]);

    const result = h.insights.query({ make: "Lada", model: "Niva" });

    expect(result.matched).toBe(0);
    expect(result.insights).toEqual([]);
    expect(result.warnings.join(" ")).toContain("No curated insight");
  });

  it("rejects a record without a source URL and a date at load time", () => {
    const dir = mkdtempSync(join(tmpdir(), "otomoto-insights-"));
    try {
      writeFileSync(
        join(dir, "broken.json"),
        JSON.stringify({
          schemaVersion: 1,
          records: [
            {
              id: "broken",
              make: "Toyota",
              model: "Yaris II",
              category: "reliability",
              claim: "A claim without a citation.",
              sourceType: "community",
              sourceUrl: "not-a-url",
              publisher: "Nowhere",
              accessedAt: "2026-01-01",
              confidence: "high",
            },
          ],
        }),
        "utf8",
      );

      const corpus = loadModelInsights(dir);

      expect(corpus.records).toHaveLength(0);
      expect(corpus.errors).toHaveLength(1);
      expect(corpus.errors[0]?.file).toBe("broken.json");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects only the malformed record and keeps the rest of the file", () => {
    const dir = mkdtempSync(join(tmpdir(), "otomoto-insights-"));
    try {
      writeFileSync(
        join(dir, "mixed.json"),
        JSON.stringify({
          schemaVersion: 1,
          records: [
            {
              id: "good",
              make: "Toyota",
              model: "Yaris II",
              category: "reliability",
              claim: "A cited claim.",
              sourceType: "community",
              sourceUrl: "https://example.com/yaris",
              publisher: "Example",
              accessedAt: "2026-01-01",
              confidence: "medium",
            },
            {
              id: "bad",
              make: "Toyota",
              model: "Yaris II",
              category: "reliability",
              claim: "A claim without a citation.",
              sourceType: "community",
              sourceUrl: "not-a-url",
              publisher: "Nowhere",
              accessedAt: "2026-01-01",
              confidence: "high",
            },
          ],
        }),
        "utf8",
      );

      const corpus = loadModelInsights(dir);

      expect(corpus.records).toHaveLength(1);
      expect(corpus.records[0]?.id).toBe("good");
      expect(corpus.errors).toHaveLength(1);
      expect(corpus.errors[0]?.message).toContain("bad");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("finds a curated model under an alias", () => {
    h = createHarness([]);

    const byInternalName = h.insights.query({
      make: "Nissan",
      model: "Micra K12",
    });
    const bySourceName = h.insights.query({
      make: "Nissan",
      model: "Micra III",
    });

    // The internal name finds every curated record of that generation.
    expect(byInternalName.matched).toBe(3);
    // The name used by the source finds the record that declares the alias.
    expect(bySourceName.matched).toBe(1);
    expect(bySourceName.insights[0]?.id).toBe("nissan-micra-iii-oceny");
  });

  it("finds the shared Corsa engine record under both generations", () => {
    h = createHarness([]);

    for (const model of ["Corsa C", "Corsa D", "Corsa C/D"]) {
      const result = h.insights.query({ make: "Opel", model });
      expect(result.matched, model).toBeGreaterThan(0);
    }
  });

  it("reports a rejected knowledge file without breaking the service", () => {
    const dir = mkdtempSync(join(tmpdir(), "otomoto-insights-"));
    try {
      writeFileSync(
        join(dir, "broken.json"),
        JSON.stringify({ schemaVersion: 1, records: [{ id: "x" }] }),
        "utf8",
      );
      const logger = new Logger("ERROR", () => undefined).child("test");
      const service = new ModelInsightsService({ logger, directory: dir });

      const result = service.query({ make: "Toyota", model: "Yaris II" });

      expect(result.matched).toBe(0);
      expect(result.warnings.join(" ")).toContain("broken.json");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
