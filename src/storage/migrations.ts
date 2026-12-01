/**
 * Schema migrations.
 *
 * Each migration is applied once and recorded in `schema_migrations`. Keep them
 * append-only; never edit an applied migration in place.
 */

export interface Migration {
  version: number;
  name: string;
  up: string;
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: "initial schema",
    up: `
      CREATE TABLE IF NOT EXISTS cache_entries (
        cache_key   TEXT PRIMARY KEY,
        kind        TEXT NOT NULL,
        payload     TEXT NOT NULL,
        stored_at   INTEGER NOT NULL,
        expires_at  INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_cache_kind_stored ON cache_entries(kind, stored_at);

      CREATE TABLE IF NOT EXISTS listings (
        id             TEXT PRIMARY KEY,
        url            TEXT NOT NULL UNIQUE,
        title          TEXT,
        price          INTEGER,
        currency       TEXT,
        year           INTEGER,
        mileage        INTEGER,
        fuel_type      TEXT,
        seller_type    TEXT,
        location       TEXT,
        voivodeship    TEXT,
        payload        TEXT NOT NULL,
        fingerprint    TEXT,
        first_seen_at  INTEGER NOT NULL,
        last_seen_at   INTEGER NOT NULL,
        retrieved_at   INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_listings_last_seen ON listings(last_seen_at);
      CREATE INDEX IF NOT EXISTS idx_listings_fingerprint ON listings(fingerprint);

      CREATE TABLE IF NOT EXISTS searches (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        url          TEXT NOT NULL,
        filters_json TEXT NOT NULL,
        result_count INTEGER NOT NULL,
        searched_at  INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_searches_searched_at ON searches(searched_at);
    `,
  },
  {
    version: 2,
    name: "listing provenance",
    up: `
      ALTER TABLE listings ADD COLUMN provenance TEXT NOT NULL DEFAULT 'unknown';
    `,
  },
  {
    version: 3,
    name: "canonical listing URL identity",
    up: `
      CREATE TABLE listings_v3 (
        url            TEXT PRIMARY KEY NOT NULL,
        source_id      TEXT,
        title          TEXT,
        price          INTEGER,
        currency       TEXT,
        year           INTEGER,
        mileage        INTEGER,
        fuel_type      TEXT,
        seller_type    TEXT,
        location       TEXT,
        voivodeship    TEXT,
        payload        TEXT NOT NULL,
        fingerprint    TEXT,
        provenance     TEXT NOT NULL DEFAULT 'unknown',
        first_seen_at  INTEGER NOT NULL,
        last_seen_at   INTEGER NOT NULL,
        retrieved_at   INTEGER NOT NULL
      );

      -- Preserve legacy rows while making the canonical URL the identity.
      -- Query strings and fragments are tracking/navigation variants, so rows
      -- that differ only there are merged. A detail observation wins over a
      -- search teaser, including for common fields such as price, because its
      -- payload is the richest snapshot; otherwise the most recently observed
      -- row wins (ties broken by the legacy row id). first_seen_at keeps the earliest
      -- observation across all variants. Legacy IDs that were only URL
      -- fallbacks are not source listing IDs. Legacy URLs were already
      -- normalised through new URL(), so stripping the query/fragment is
      -- sufficient here.
      INSERT INTO listings_v3 (
        url, source_id, title, price, currency, year, mileage, fuel_type,
        seller_type, location, voivodeship, payload, fingerprint, provenance,
        first_seen_at, last_seen_at, retrieved_at
      )
      SELECT
        canonical_url, source_id, title, price, currency, year, mileage,
        fuel_type, seller_type, location, voivodeship,
        CASE
          WHEN json_valid(payload)
            THEN CASE
              WHEN json_type(payload) = 'object'
                THEN json_set(payload, '$.url', canonical_url)
              ELSE payload
            END
          ELSE payload
        END AS payload,
        fingerprint, provenance, first_seen_at, last_seen_at, retrieved_at
      FROM (
        SELECT
          canonical_url,
          source_id,
          title, price, currency, year, mileage, fuel_type, seller_type,
          location, voivodeship, payload, fingerprint, provenance,
          MIN(first_seen_at) OVER (PARTITION BY canonical_url) AS first_seen_at,
          last_seen_at,
          retrieved_at,
          ROW_NUMBER() OVER (
            PARTITION BY canonical_url
            ORDER BY
              CASE WHEN provenance = 'detail' THEN 1 ELSE 0 END DESC,
              last_seen_at DESC,
              retrieved_at DESC,
              id DESC
          ) AS row_rank
        FROM (
          SELECT
            substr(url, 1, min(
              CASE WHEN instr(url, '?') = 0
                THEN length(url) ELSE instr(url, '?') - 1 END,
              CASE WHEN instr(url, '#') = 0
                THEN length(url) ELSE instr(url, '#') - 1 END
            )) AS canonical_url,
            CASE WHEN id = url THEN NULL ELSE id END AS source_id,
            id, title, price, currency, year, mileage, fuel_type, seller_type,
            location, voivodeship, payload, fingerprint, provenance,
            first_seen_at, last_seen_at, retrieved_at
          FROM listings
        )
      )
      WHERE row_rank = 1;

      DROP TABLE listings;
      ALTER TABLE listings_v3 RENAME TO listings;
      CREATE INDEX idx_listings_last_seen ON listings(last_seen_at);
      CREATE INDEX idx_listings_fingerprint ON listings(fingerprint);
      CREATE INDEX idx_listings_source_id ON listings(source_id);
      -- The search-history table is intentionally untouched so prior
      -- observations remain available across the identity migration.
    `,
  },
  {
    version: 4,
    name: "listing lifecycle events",
    up: `
      -- Append-only observation log for a listing URL. It records what this
      -- server saw, not a source-side timestamp.
      CREATE TABLE IF NOT EXISTS listing_events (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        url         TEXT NOT NULL,
        kind        TEXT NOT NULL,
        value       TEXT,
        observed_at INTEGER NOT NULL,
        source      TEXT NOT NULL DEFAULT 'otomoto.pl'
      );
      CREATE INDEX IF NOT EXISTS idx_listing_events_url
        ON listing_events(url, observed_at);
    `,
  },
];

export const LATEST_VERSION = MIGRATIONS[MIGRATIONS.length - 1]?.version ?? 0;

export function pendingMigrations(appliedVersion: number): Migration[] {
  return MIGRATIONS.filter((m) => m.version > appliedVersion);
}
