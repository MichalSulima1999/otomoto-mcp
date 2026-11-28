/**
 * SQLite persistence built on Node's built-in `node:sqlite` module.
 *
 * The module is experimental in Node 24 but stable enough for local caching, and it
 * keeps the dependency footprint at zero. Connections are opened lazily and closed
 * explicitly via `close()`.
 */

import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { AppConfig } from "../config/config.js";
import { DatabaseError } from "../errors/application-errors.js";
import { pendingMigrations } from "./migrations.js";

export interface CacheRow<T> {
  key: string;
  payload: T;
  storedAt: number;
}

export class Database {
  private db: DatabaseSync | null = null;
  private readonly dbPath: string;

  constructor(config: AppConfig) {
    this.dbPath = resolve(config.dbPath);
  }

  get path(): string {
    return this.dbPath;
  }

  private open(): DatabaseSync {
    if (this.db) return this.db;
    try {
      mkdirSync(dirname(this.dbPath), { recursive: true });
      const db = new DatabaseSync(this.dbPath);
      db.exec("PRAGMA journal_mode = WAL;");
      db.exec("PRAGMA synchronous = NORMAL;");
      db.exec("PRAGMA busy_timeout = 5000;");
      db.exec("PRAGMA foreign_keys = ON;");
      this.db = db;
      this.migrate();
      return db;
    } catch (error) {
      throw new DatabaseError("Could not open the SQLite database.", {
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private migrate(): void {
    const db = this.open();
    db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at INTEGER NOT NULL
      );
    `);
    const current = db
      .prepare("SELECT MAX(version) AS v FROM schema_migrations")
      .get() as { v: number | null };
    const pending = pendingMigrations(current?.v ?? 0);
    if (pending.length === 0) return;
    const insert = db.prepare(
      "INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)",
    );
    db.exec("BEGIN IMMEDIATE");
    try {
      for (const migration of pending) {
        db.exec(migration.up);
        insert.run(migration.version, Date.now());
      }
      db.exec("COMMIT");
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // ignore rollback failure
      }
      throw new DatabaseError("Database migration failed.", {
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }

  get sizeBytes(): number {
    if (!this.db) return 0;
    const row = this.db
      .prepare(
        "SELECT page_count * page_size AS bytes FROM pragma_page_count(), pragma_page_size()",
      )
      .get() as { bytes: number } | undefined;
    return row?.bytes ?? 0;
  }

  exec(sql: string): void {
    this.open().exec(sql);
  }

  prepare(sql: string) {
    return this.open().prepare(sql);
  }

  /** Runs `fn` inside a transaction, rolling back on error. */
  transaction<T>(fn: () => T): T {
    const db = this.open();
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // ignore rollback failure
      }
      throw error;
    }
  }

  /** Removes expired cache rows; returns the number deleted. */
  purgeExpired(now = Date.now()): number {
    const result = this.prepare(
      "DELETE FROM cache_entries WHERE expires_at <= ?",
    ).run(now);
    return Number(result.changes ?? 0);
  }

  close(): void {
    if (!this.db) return;
    try {
      this.db.close();
    } finally {
      this.db = null;
    }
  }

  get isOpen(): boolean {
    return this.db !== null;
  }

  /** True once the connection has been opened at least once. */
  isConnected(): boolean {
    if (this.db) return true;
    this.open();
    return true;
  }
}
