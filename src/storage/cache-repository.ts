/**
 * Cache repository backed by SQLite.
 *
 * Entries are JSON payloads keyed by a stable cache key, with an explicit expiry.
 * The cache never silently serves stale data: callers are told the entry's age.
 */

import type { Database } from "./database.js";
import { CacheError } from "../errors/application-errors.js";

export type CacheKind = "search" | "details" | "stats";

export interface CacheEntry<T> {
  payload: T;
  storedAt: number;
  ageMs: number;
  expired: boolean;
}

export class CacheRepository {
  constructor(private readonly db: Database) {}

  set<T>(
    key: string,
    kind: CacheKind,
    payload: T,
    ttlMs: number,
    now = Date.now(),
  ): void {
    const serialized = JSON.stringify(payload);
    try {
      this.db
        .prepare(
          `INSERT INTO cache_entries (cache_key, kind, payload, stored_at, expires_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(cache_key) DO UPDATE SET
             kind = excluded.kind,
             payload = excluded.payload,
             stored_at = excluded.stored_at,
             expires_at = excluded.expires_at`,
        )
        .run(key, kind, serialized, now, now + ttlMs);
    } catch (error) {
      throw new CacheError("Failed to write a cache entry.", {
        reason: error instanceof Error ? error.message : String(error),
        cacheKey: key,
      });
    }
  }

  get<T>(key: string, now = Date.now()): CacheEntry<T> | null {
    let row:
      { payload: string; stored_at: number; expires_at: number } | undefined;
    try {
      row = this.db
        .prepare(
          "SELECT payload, stored_at, expires_at FROM cache_entries WHERE cache_key = ?",
        )
        .get(key) as
        { payload: string; stored_at: number; expires_at: number } | undefined;
    } catch (error) {
      throw new CacheError("Failed to read a cache entry.", {
        reason: error instanceof Error ? error.message : String(error),
        cacheKey: key,
      });
    }
    if (!row) return null;

    let payload: T;
    try {
      payload = JSON.parse(row.payload) as T;
    } catch {
      return null;
    }

    return {
      payload,
      storedAt: row.stored_at,
      ageMs: Math.max(0, now - row.stored_at),
      expired: row.expires_at <= now,
    };
  }

  delete(key: string): void {
    this.db.prepare("DELETE FROM cache_entries WHERE cache_key = ?").run(key);
  }

  clearKind(kind: CacheKind): number {
    const result = this.db
      .prepare("DELETE FROM cache_entries WHERE kind = ?")
      .run(kind);
    return Number(result.changes ?? 0);
  }

  /** Number of cache entries currently stored, including expired ones. */
  count(): number {
    const row = this.db
      .prepare("SELECT COUNT(*) AS c FROM cache_entries")
      .get() as { c: number };
    return row.c;
  }

  purgeExpired(now = Date.now()): number {
    const result = this.db
      .prepare("DELETE FROM cache_entries WHERE expires_at <= ?")
      .run(now);
    return Number(result.changes ?? 0);
  }
}
