import { describe, expect, it } from "vitest";
import {
  LATEST_VERSION,
  MIGRATIONS,
  pendingMigrations,
} from "../../src/storage/migrations.js";

describe("migrations", () => {
  it("starts at version 1 with unique, ascending versions", () => {
    expect(MIGRATIONS.length).toBeGreaterThan(0);
    expect(MIGRATIONS[0]?.version).toBe(1);
    const versions = MIGRATIONS.map((m) => m.version);
    expect(new Set(versions).size).toBe(versions.length);
    expect([...versions].sort((a, b) => a - b)).toEqual(versions);
  });

  it("exposes the latest version", () => {
    expect(LATEST_VERSION).toBe(MIGRATIONS[MIGRATIONS.length - 1]?.version);
  });

  it("returns only migrations newer than the applied version", () => {
    expect(pendingMigrations(0).length).toBe(MIGRATIONS.length);
    expect(pendingMigrations(LATEST_VERSION)).toEqual([]);
  });

  it("provides non-empty SQL for every migration", () => {
    for (const migration of MIGRATIONS) {
      expect(
        migration.up.trim().length,
        `migration ${migration.version}`,
      ).toBeGreaterThan(0);
      expect(migration.name.length).toBeGreaterThan(0);
    }
  });
});
