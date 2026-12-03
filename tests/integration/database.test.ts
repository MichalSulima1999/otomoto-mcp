import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { Database } from "../../src/storage/database.js";
import { CacheRepository } from "../../src/storage/cache-repository.js";
import { ListingsRepository } from "../../src/storage/listings-repository.js";
import { MIGRATIONS } from "../../src/storage/migrations.js";
import { DEFAULT_CONFIG, type AppConfig } from "../../src/config/config.js";
import { DatabaseError } from "../../src/errors/application-errors.js";
import type { CarListing } from "../../src/otomoto/types.js";

const dirs: string[] = [];

function makeDb(): { db: Database; dir: string } {
  const dir = mkdtempSync(join(tmpdir(), "otomoto-mcp-db-"));
  dirs.push(dir);
  const config: AppConfig = { ...DEFAULT_CONFIG, dbPath: join(dir, "test.db") };
  return { db: new Database(config), dir };
}

function createVersion2Store(): {
  legacy: DatabaseSync;
  config: AppConfig;
  dir: string;
} {
  const dir = mkdtempSync(join(tmpdir(), "otomoto-mcp-db-v2-"));
  dirs.push(dir);
  const dbPath = join(dir, "test.db");
  const config: AppConfig = { ...DEFAULT_CONFIG, dbPath };
  const legacy = new DatabaseSync(dbPath);
  const initial = MIGRATIONS.find((migration) => migration.version === 1);
  const provenance = MIGRATIONS.find((migration) => migration.version === 2);
  if (!initial || !provenance) throw new Error("Missing test migrations.");

  legacy.exec(initial.up);
  legacy.exec(provenance.up);
  legacy.exec(`
    CREATE TABLE schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at INTEGER NOT NULL
    );
    INSERT INTO schema_migrations (version, applied_at) VALUES (1, 100), (2, 200);
  `);

  return { legacy, config, dir };
}

function insertLegacyListing(
  legacy: DatabaseSync,
  values: {
    id: string;
    payload: CarListing;
    provenance?: "detail" | "search" | "unknown";
    firstSeenAt: number;
    lastSeenAt: number;
    retrievedAt: number;
  },
): void {
  const { id, payload } = values;
  legacy
    .prepare(
      `INSERT INTO listings
         (id, url, title, price, currency, year, mileage, fuel_type, seller_type,
          location, voivodeship, payload, fingerprint, provenance, first_seen_at,
          last_seen_at, retrieved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      payload.url,
      payload.title ?? null,
      payload.price ?? null,
      payload.currency ?? null,
      payload.year ?? null,
      payload.mileage ?? null,
      payload.fuelType ?? null,
      payload.sellerType ?? null,
      payload.location ?? null,
      payload.voivodeship ?? null,
      JSON.stringify(payload),
      "legacy-fingerprint",
      values.provenance ?? "detail",
      values.firstSeenAt,
      values.lastSeenAt,
      values.retrievedAt,
    );
}

function makeVersion2Db(): { db: Database; dir: string } {
  const { legacy, config, dir } = createVersion2Store();
  const url = "https://www.otomoto.pl/osobowe/oferta/legacy-IDOLD.html";
  const payload: CarListing = {
    id: "legacy-source",
    url,
    title: "Legacy listing",
    price: 12_345,
    images: ["https://example.test/legacy.jpg"],
    equipment: [],
    retrievedAt: "2026-01-01T00:00:00.000Z",
    source: "otomoto.pl",
  };
  insertLegacyListing(legacy, {
    id: "legacy-source",
    payload,
    firstSeenAt: 1_000,
    lastSeenAt: 2_000,
    retrievedAt: 3_000,
  });
  legacy
    .prepare(
      `INSERT INTO searches (url, filters_json, result_count, searched_at)
       VALUES (?, ?, ?, ?)`,
    )
    .run("https://www.otomoto.pl/osobowe", '{"make":"legacy"}', 7, 4_000);
  legacy.close();

  return { db: new Database(config), dir };
}

function listing(overrides: Partial<CarListing> = {}): CarListing {
  return {
    id: "1",
    url: "https://www.otomoto.pl/osobowe/oferta/x-ID1.html",
    title: "Test",
    price: 10000,
    images: [],
    equipment: [],
    retrievedAt: new Date().toISOString(),
    source: "otomoto.pl",
    ...overrides,
  };
}

afterEach(() => {
  while (dirs.length > 0) {
    rmSync(dirs.pop()!, { recursive: true, force: true });
  }
});

describe("Database", () => {
  it("creates the database file and schema automatically", () => {
    const { db } = makeDb();
    const row = db
      .prepare("SELECT name FROM sqlite_master WHERE type=? AND name=?")
      .get("table", "listings");
    expect(row).toBeDefined();
    db.close();
  });

  it("runs migrations exactly once", () => {
    const { db } = makeDb();
    const row = db
      .prepare("SELECT COUNT(*) AS c FROM schema_migrations")
      .get() as { c: number };
    expect(row.c).toBe(4);
    db.close();
  });

  it("uses the canonical URL as the listing primary key", () => {
    const { db } = makeDb();
    const columns = db.prepare("PRAGMA table_info(listings)").all() as Array<{
      name: string;
      pk: number;
    }>;

    expect(columns.find((column) => column.name === "url")?.pk).toBe(1);
    expect(columns.some((column) => column.name === "source_id")).toBe(true);
    expect(columns.some((column) => column.name === "id")).toBe(false);
    db.close();
  });

  it("migrates version 2 listings without losing payload or history", () => {
    const { db } = makeVersion2Db();
    const repo = new ListingsRepository(db);
    const stored = repo.findByUrl(
      "https://www.otomoto.pl/osobowe/oferta/legacy-IDOLD.html",
    );

    expect(stored?.sourceId).toBe("legacy-source");
    expect(stored?.payload.title).toBe("Legacy listing");
    expect(stored?.payload.images).toEqual(["https://example.test/legacy.jpg"]);
    expect(stored?.provenance).toBe("detail");
    expect(stored?.firstSeenAt).toBe(1_000);
    expect(stored?.lastSeenAt).toBe(2_000);
    expect(repo.recentSearches()[0]?.resultCode).toBe(7);
    db.close();
  });

  it("canonicalises and merges legacy URL variants during migration", () => {
    const { legacy, config } = createVersion2Store();
    const canonical = "https://www.otomoto.pl/osobowe/oferta/legacy-IDOLD.html";
    const olderPayload: CarListing = {
      id: "source-older",
      url: `${canonical}?utm_source=newsletter`,
      title: "Older observation",
      price: 10_000,
      images: [],
      equipment: [],
      retrievedAt: "2026-01-01T00:00:00.000Z",
      source: "otomoto.pl",
    };
    const newerPayload: CarListing = {
      ...olderPayload,
      id: "source-newer",
      url: `${canonical}#gallery`,
      title: "Newer observation",
      price: 12_000,
    };
    insertLegacyListing(legacy, {
      id: "source-older",
      payload: olderPayload,
      firstSeenAt: 1_000,
      lastSeenAt: 2_000,
      retrievedAt: 2_000,
    });
    insertLegacyListing(legacy, {
      id: "source-newer",
      payload: newerPayload,
      firstSeenAt: 3_000,
      lastSeenAt: 4_000,
      retrievedAt: 4_000,
    });
    legacy.close();

    const db = new Database(config);
    const repo = new ListingsRepository(db);
    const rows = db
      .prepare(
        "SELECT url, source_id, payload, first_seen_at, last_seen_at FROM listings",
      )
      .all() as Array<{
      url: string;
      source_id: string | null;
      payload: string;
      first_seen_at: number;
      last_seen_at: number;
    }>;

    expect(rows).toHaveLength(1);
    expect(rows[0]?.url).toBe(canonical);
    expect(rows[0]?.source_id).toBe("source-newer");
    expect(rows[0]?.first_seen_at).toBe(1_000);
    expect(rows[0]?.last_seen_at).toBe(4_000);
    expect(JSON.parse(rows[0]!.payload)).toMatchObject({
      url: canonical,
      title: "Newer observation",
      price: 12_000,
    });
    expect(repo.findByUrl(canonical)?.payload.title).toBe("Newer observation");
    db.close();
  });

  it("prefers a legacy detail row over a newer search variant", () => {
    const { legacy, config } = createVersion2Store();
    const canonical = "https://www.otomoto.pl/osobowe/oferta/legacy-IDOLD.html";
    const detailPayload: CarListing = {
      id: "source-detail",
      url: `${canonical}?utm_source=detail`,
      title: "Detailed observation",
      description: "Full detail description",
      price: 10_000,
      images: ["detail.jpg"],
      equipment: [{ key: "climate", label: "Climate", values: ["auto"] }],
      retrievedAt: "2026-01-01T00:00:00.000Z",
      source: "otomoto.pl",
    };
    insertLegacyListing(legacy, {
      id: "source-detail",
      payload: detailPayload,
      provenance: "detail",
      firstSeenAt: 1_000,
      lastSeenAt: 2_000,
      retrievedAt: 2_000,
    });
    insertLegacyListing(legacy, {
      id: "source-search",
      payload: {
        ...detailPayload,
        id: "source-search",
        url: `${canonical}#gallery`,
        title: "Search teaser",
        description: undefined,
        price: 9_500,
        images: [],
        equipment: [],
      },
      provenance: "search",
      firstSeenAt: 3_000,
      lastSeenAt: 4_000,
      retrievedAt: 4_000,
    });
    legacy.close();

    const db = new Database(config);
    const stored = new ListingsRepository(db).findByUrl(canonical);

    expect(stored?.provenance).toBe("detail");
    expect(stored?.payload.title).toBe("Detailed observation");
    expect(stored?.payload.description).toBe("Full detail description");
    expect(stored?.payload.images).toEqual(["detail.jpg"]);
    expect(stored?.firstSeenAt).toBe(1_000);
    expect(stored?.lastSeenAt).toBe(2_000);
    db.close();
  });

  it("preserves non-object and malformed legacy payloads during migration", () => {
    const { legacy, config } = createVersion2Store();
    const arrayUrl =
      "https://www.otomoto.pl/osobowe/oferta/legacy-IDARRAY.html";
    const malformedUrl =
      "https://www.otomoto.pl/osobowe/oferta/legacy-IDMALFORMED.html";
    const insert = legacy.prepare(
      `INSERT INTO listings
         (id, url, title, payload, fingerprint, provenance, first_seen_at,
          last_seen_at, retrieved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    insert.run(
      "legacy-array",
      arrayUrl,
      null,
      "[]",
      "legacy",
      "unknown",
      1,
      2,
      3,
    );
    insert.run(
      "legacy-malformed",
      malformedUrl,
      null,
      "not json",
      "legacy",
      "unknown",
      1,
      2,
      3,
    );
    legacy.close();

    const db = new Database(config);
    const rows = db
      .prepare("SELECT url, payload FROM listings ORDER BY url")
      .all() as Array<{ url: string; payload: string }>;

    expect(rows).toEqual([
      { url: arrayUrl, payload: "[]" },
      { url: malformedUrl, payload: "not json" },
    ]);
    db.close();
  });

  it("closes cleanly and reports state", () => {
    const { db } = makeDb();
    db.prepare("SELECT 1").get();
    expect(db.isOpen).toBe(true);
    db.close();
    expect(db.isOpen).toBe(false);
  });
});

describe("CacheRepository", () => {
  it("stores and retrieves a payload", () => {
    const { db } = makeDb();
    const cache = new CacheRepository(db);
    const now = 1_000_000;
    cache.set("k1", "search", { hello: "world" }, 1000, now);

    const entry = cache.get<{ hello: string }>("k1", now + 500);
    expect(entry?.payload.hello).toBe("world");
    expect(entry?.expired).toBe(false);
    expect(entry?.ageMs).toBe(500);
    db.close();
  });

  it("marks entries expired after the TTL", () => {
    const { db } = makeDb();
    const cache = new CacheRepository(db);
    cache.set("k1", "search", { a: 1 }, 1000, 0);
    expect(cache.get("k1", 1500)?.expired).toBe(true);
    db.close();
  });

  it("overwrites an existing key", () => {
    const { db } = makeDb();
    const cache = new CacheRepository(db);
    cache.set("k1", "details", { v: 1 }, 1000, 0);
    cache.set("k1", "details", { v: 2 }, 1000, 100);
    const entry = cache.get<{ v: number }>("k1", 200);
    expect(entry?.payload.v).toBe(2);
    db.close();
  });

  it("purges expired entries", () => {
    const { db } = makeDb();
    const cache = new CacheRepository(db);
    cache.set("old", "search", { a: 1 }, 1000, 0);
    cache.set("new", "search", { b: 2 }, 10_000, 0);
    const purged = cache.purgeExpired(5_000);
    expect(purged).toBe(1);
    expect(cache.get("old", 5_000)).toBeNull();
    expect(cache.get("new", 5_000)).not.toBeNull();
    db.close();
  });

  it("returns null for an unknown key", () => {
    const { db } = makeDb();
    const cache = new CacheRepository(db);
    expect(cache.get("missing")).toBeNull();
    db.close();
  });
});

describe("ListingsRepository", () => {
  it("inserts and reads back a listing", () => {
    const { db } = makeDb();
    const repo = new ListingsRepository(db);
    repo.upsert(listing(), 1_000);

    const stored = repo.findByUrl(listing().url);
    expect(stored?.payload.price).toBe(10000);
    expect(stored?.fingerprint).toHaveLength(64);
    db.close();
  });

  it("persists one row per canonical URL", () => {
    const { db } = makeDb();
    const repo = new ListingsRepository(db);
    const canonicalUrl = listing().url;

    repo.upsert(listing({ url: `${canonicalUrl}?source=search` }), 1_000);

    expect(repo.count()).toBe(1);
    expect(repo.findByUrl(canonicalUrl)?.url).toBe(canonicalUrl);
    expect(repo.findByUrl(canonicalUrl)?.payload.url).toBe(canonicalUrl);
    db.close();
  });

  it("keeps inconsistent IDs on one URL row and stores the latest source ID", () => {
    const { db } = makeDb();
    const repo = new ListingsRepository(db);
    const url = listing().url;

    repo.upsert(listing({ id: "source-123" }), 1_000);
    repo.upsert(listing({ id: "URLTOKEN456" }), 2_000);
    expect(repo.findByUrl(url)?.sourceId).toBe("URLTOKEN456");

    repo.upsert(listing({ id: undefined }), 3_000);
    expect(repo.count()).toBe(1);
    expect(repo.findByUrl(url)?.sourceId).toBe("URLTOKEN456");
    expect(repo.findBySourceId("URLTOKEN456")?.url).toBe(url);
    expect(repo.findBySourceId("source-123")).toBeNull();
    db.close();
  });

  it("stores a null source ID when an offer has no ID", () => {
    const { db } = makeDb();
    const repo = new ListingsRepository(db);
    const url = "https://www.otomoto.pl/osobowe/oferta/no-id-IDNONE.html";

    repo.upsert(listing({ id: undefined, url }), 1_000);

    expect(repo.findByUrl(url)?.sourceId).toBeNull();
    expect(repo.count()).toBe(1);
    db.close();
  });

  it("detects changed fields between retrievals", () => {
    const { db } = makeDb();
    const repo = new ListingsRepository(db);
    repo.upsert(listing({ price: 10000 }), 1_000);
    const second = repo.upsert(listing({ price: 12000 }), 2_000);
    expect(second.changedFields).toContain("price");
    expect(second.changedFields).not.toContain("title");
    db.close();
  });

  it("keeps detail enrichment while a later search updates supplied fields", () => {
    const { db } = makeDb();
    const repo = new ListingsRepository(db);
    const url = listing().url;
    const equipment = [
      { key: "climate", label: "Climate", values: ["manual"] },
    ];

    repo.upsert(
      listing({
        id: "detail-token",
        url,
        price: 10_000,
        description: "Full detail description",
        images: ["detail-1.jpg", "detail-2.jpg"],
        equipment,
        generation: "Detailed generation",
        damaged: false,
        imported: true,
      }),
      1_000,
      { provenance: "detail" },
    );
    repo.upsert(
      listing({
        id: "source-999",
        url,
        price: 9_500,
        description: "Search teaser",
        images: ["thumbnail.jpg"],
        equipment: [],
        generation: "Search generation",
        damaged: true,
        imported: false,
      }),
      2_000,
      { provenance: "search" },
    );

    const stored = repo.findByUrl(url);
    expect(repo.count()).toBe(1);
    expect(stored?.provenance).toBe("detail");
    expect(stored?.sourceId).toBe("source-999");
    expect(stored?.payload.description).toBe("Full detail description");
    expect(stored?.payload.images).toEqual(["detail-1.jpg", "detail-2.jpg"]);
    expect(stored?.payload.equipment).toEqual(equipment);
    expect(stored?.payload.generation).toBe("Detailed generation");
    expect(stored?.payload.damaged).toBe(false);
    expect(stored?.payload.imported).toBe(true);
    expect(stored?.payload.price).toBe(9_500);
    expect(stored?.lastSeenAt).toBe(2_000);
    db.close();
  });

  it("does not let a later search fill fields omitted by an authoritative detail observation", () => {
    const { db } = makeDb();
    const repo = new ListingsRepository(db);
    const url = listing().url;

    repo.upsert(
      listing({
        url,
        generation: undefined,
        damaged: undefined,
        noAccident: undefined,
      }),
      1_000,
      { provenance: "detail" },
    );
    repo.upsert(
      listing({
        url,
        generation: "Search generation",
        damaged: true,
        noAccident: false,
      }),
      2_000,
      { provenance: "search" },
    );

    const stored = repo.findByUrl(url);
    expect(stored?.provenance).toBe("detail");
    expect(stored?.payload.generation).toBeUndefined();
    expect(stored?.payload.damaged).toBeUndefined();
    expect(stored?.payload.noAccident).toBeUndefined();
    db.close();
  });

  it("records listing lifecycle events", () => {
    const { db } = makeDb();
    const repo = new ListingsRepository(db);
    const url = listing().url;

    repo.upsert(listing({ price: 10_000 }), 1_000);
    repo.upsert(listing({ price: 12_000 }), 2_000);
    repo.upsert(listing({ price: 12_000, description: "Updated" }), 3_000);
    expect(repo.markRemoved(url, 4_000)).toBe(true);
    repo.upsert(listing({ price: 12_000, description: "Updated" }), 5_000);

    const history = repo.history(url);
    expect(history.known).toBe(true);
    expect(history.status).toBe("active");
    expect(history.events.map((event) => event.kind)).toEqual([
      "created",
      "price_changed",
      "details_changed",
      "removed",
      "relisted",
    ]);
    expect(history.events[1]?.fromPrice).toBe(10_000);
    expect(history.events[1]?.toPrice).toBe(12_000);
    expect(history.events[2]?.changedFields).toContain("description");
    expect(history.currentPrice).toBe(12_000);
    db.close();
  });

  it("records a price change and a detail change in the same observation", () => {
    const { db } = makeDb();
    const repo = new ListingsRepository(db);
    const url = listing().url;

    repo.upsert(listing({ price: 10_000 }), 1_000);
    repo.upsert(listing({ price: 12_000, description: "Updated" }), 2_000);

    const history = repo.history(url);
    expect(history.events.map((event) => event.kind)).toEqual([
      "created",
      "price_changed",
      "details_changed",
    ]);
    // The price has its own event, so the detail event lists the other fields.
    expect(history.events[2]?.changedFields).toEqual(["description"]);
    db.close();
  });

  it("reports an event kind this server does not recognise as unknown", () => {
    const { db } = makeDb();
    const repo = new ListingsRepository(db);
    const url = listing().url;

    repo.upsert(listing(), 1_000);
    // A row written by a newer version of this server.
    db.prepare(
      `INSERT INTO listing_events (url, kind, value, observed_at, source)
         VALUES (?, 'price_increased', '{}', ?, 'otomoto.pl')`,
    ).run(url, 2_000);

    const history = repo.history(url);
    // The unknown kind is not masked as a details change.
    expect(history.events.map((event) => event.kind)).toEqual([
      "created",
      "unknown",
    ]);
    db.close();
  });

  it("keeps a removal as the last lifecycle state until the listing returns", () => {
    const { db } = makeDb();
    const repo = new ListingsRepository(db);
    const url = listing().url;

    repo.upsert(listing(), 1_000);
    expect(repo.markRemoved(url, 2_000)).toBe(true);
    expect(repo.markRemoved(url, 3_000)).toBe(false);

    const history = repo.history(url);
    expect(history.status).toBe("removed");
    expect(history.events.map((event) => event.kind)).toEqual([
      "created",
      "removed",
    ]);
    db.close();
  });

  it("ignores removal signals for listings it has never observed", () => {
    const { db } = makeDb();
    const repo = new ListingsRepository(db);
    const url = "https://www.otomoto.pl/osobowe/oferta/unknown-IDNONE.html";

    expect(repo.markRemoved(url, 1_000)).toBe(false);

    const history = repo.history(url);
    expect(history.known).toBe(false);
    expect(history.status).toBe("unknown");
    expect(history.events).toEqual([]);
    db.close();
  });

  it("removes fields omitted by a newer detail observation and reports them", () => {
    const { db } = makeDb();
    const repo = new ListingsRepository(db);
    const url = listing().url;

    repo.upsert(
      listing({
        url,
        description: "Old description",
        doors: 5,
        images: ["old.jpg"],
        equipment: [{ key: "climate", label: "Climate", values: ["manual"] }],
      }),
      1_000,
      { provenance: "detail" },
    );
    const result = repo.upsert(
      listing({
        url,
        description: undefined,
        doors: undefined,
        images: [],
        equipment: [],
      }),
      2_000,
      { provenance: "detail" },
    );

    const stored = repo.findByUrl(url);
    expect(stored?.payload.description).toBeUndefined();
    expect(stored?.payload.doors).toBeUndefined();
    expect(stored?.payload.images).toEqual([]);
    expect(stored?.payload.equipment).toEqual([]);
    expect(result.changedFields).toContain("description");
    expect(result.changedFields).toContain("doors");
    expect(result.changedFields).toContain("images");
    expect(result.changedFields).toContain("equipment");
    expect(result.changedFields).not.toContain("title");
    db.close();
  });

  it("surfaces listing persistence failures as DatabaseError", () => {
    const { db } = makeDb();
    const repo = new ListingsRepository(db);
    db.exec("DROP TABLE listings");

    expect(() => repo.upsert(listing(), 1_000)).toThrowError(DatabaseError);
    try {
      repo.upsert(listing(), 1_000);
    } catch (error) {
      expect(error).toBeInstanceOf(DatabaseError);
      expect((error as DatabaseError).code).toBe("DATABASE_FAILURE");
      expect((error as DatabaseError).details.operation).toBe(
        "listings.upsert",
      );
    }
    db.close();
  });

  it("keeps the original firstSeenAt across updates", () => {
    const { db } = makeDb();
    const repo = new ListingsRepository(db);
    repo.upsert(listing(), 1_000);
    repo.upsert(listing({ price: 11000 }), 5_000);
    const stored = repo.findByUrl(listing().url);
    expect(stored?.firstSeenAt).toBe(1_000);
    expect(stored?.lastSeenAt).toBe(5_000);
    db.close();
  });

  it("records and returns search history", () => {
    const { db } = makeDb();
    const repo = new ListingsRepository(db);
    repo.recordSearch(
      "https://www.otomoto.pl/osobowe",
      '{"make":"bmw"}',
      32,
      1_000,
    );
    const history = repo.recentSearches();
    expect(history).toHaveLength(1);
    expect(history[0]?.url).toContain("/osobowe");
    expect(history[0]?.resultCode).toBe(32);
    db.close();
  });
});
