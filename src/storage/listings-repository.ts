/**
 * Repository for cached listings and search history.
 *
 * Stores the normalised listing JSON plus a content fingerprint so changed listings
 * can be detected between retrievals. Search rows are intentionally sparse; the
 * provenance-aware merge keeps an enriched detail record from being downgraded by
 * a later search result.
 */

import type { Database } from "./database.js";
import {
  diffListings,
  fingerprintListing,
  type TRACKED_LISTING_FIELDS,
} from "../utils/fingerprint.js";
import type { CarListing } from "../otomoto/types.js";
import { canonicalListingUrl } from "../otomoto/listing-identity.js";
import { DatabaseError } from "../errors/application-errors.js";

export type ListingProvenance = "search" | "detail" | "unknown";

/** Lifecycle events observed by this server for a listing URL. */
export type ListingEventKind =
  "created" | "price_changed" | "details_changed" | "removed" | "relisted";

/**
 * A stored event kind. `unknown` is used only for rows whose kind this server
 * does not recognise (for example a row written by a newer version); it is
 * never written by this server.
 */
export type StoredListingEventKind = ListingEventKind | "unknown";

export interface ListingEvent {
  kind: StoredListingEventKind;
  /** When this server observed the event (not a source-side timestamp). */
  observedAt: number;
  price?: number;
  currency?: string;
  fromPrice?: number;
  toPrice?: number;
  changedFields?: string[];
}

export interface ListingHistory {
  url: string;
  /** False when this server has never observed the listing. */
  known: boolean;
  status: "active" | "removed" | "unknown";
  currentPrice?: number;
  currency?: string;
  firstSeenAt: number | null;
  lastSeenAt: number | null;
  events: ListingEvent[];
}

export interface UpsertListingOptions {
  provenance?: ListingProvenance;
}

export interface StoredListing {
  /** Canonical listing URL and the persisted row identity. */
  url: string;
  /** Latest known source-provided listing ID, when present. */
  sourceId: string | null;
  payload: CarListing;
  fingerprint: string;
  provenance: ListingProvenance;
  firstSeenAt: number;
  lastSeenAt: number;
  retrievedAt: number;
}

export interface SearchHistoryEntry {
  id: number;
  url: string;
  filtersJson: string;
  resultCode: number;
  searchedAt: number;
}

export class ListingsRepository {
  constructor(private readonly db: Database) {}

  upsert(
    listing: CarListing,
    now = Date.now(),
    options: UpsertListingOptions = {},
  ): { fingerprint: string; changedFields: string[] } {
    const canonicalUrl = canonicalListingUrl(listing.url);
    const incoming: CarListing =
      canonicalUrl === listing.url
        ? listing
        : { ...listing, url: canonicalUrl };
    const incomingProvenance = options.provenance ?? "unknown";

    try {
      // Read, merge and write as one transaction so two observations of the
      // same canonical URL cannot create separate rows or race the merge. The
      // URL conflict target keeps the durable row identity independent of the
      // source-provided ID, which may change between observations. A failed
      // write rolls back the entire merge and is surfaced below.
      return this.db.transaction(() => {
        const existing = this.findByUrl(canonicalUrl);
        const merged = mergeListingPayloads(
          existing?.payload,
          incoming,
          existing?.provenance ?? "unknown",
          incomingProvenance,
        );
        const provenance = mergeProvenance(
          existing?.provenance ?? "unknown",
          incomingProvenance,
        );
        // Keep the latest known ID when a sparse observation has no ID.
        const sourceId =
          normaliseSourceId(incoming.id) ?? existing?.sourceId ?? null;
        const fingerprint = fingerprintListing(merged);
        const changedFields = existing
          ? diffListings(existing.payload, merged)
          : [];
        const payload = JSON.stringify(merged);

        this.db
          .prepare(
            `INSERT INTO listings
               (url, source_id, title, price, currency, year, mileage, fuel_type,
                seller_type, location, voivodeship, payload, fingerprint,
                provenance, first_seen_at, last_seen_at, retrieved_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(url) DO UPDATE SET
               source_id = excluded.source_id,
               title = excluded.title,
               price = excluded.price,
               currency = excluded.currency,
               year = excluded.year,
               mileage = excluded.mileage,
               fuel_type = excluded.fuel_type,
               seller_type = excluded.seller_type,
               location = excluded.location,
               voivodeship = excluded.voivodeship,
               payload = excluded.payload,
               fingerprint = excluded.fingerprint,
               provenance = excluded.provenance,
               last_seen_at = excluded.last_seen_at,
               retrieved_at = excluded.retrieved_at`,
          )
          .run(
            canonicalUrl,
            sourceId,
            merged.title ?? null,
            merged.price ?? null,
            merged.currency ?? null,
            merged.year ?? null,
            merged.mileage ?? null,
            merged.fuelType ?? null,
            merged.sellerType ?? null,
            merged.location ?? null,
            merged.voivodeship ?? null,
            payload,
            fingerprint,
            provenance,
            existing?.firstSeenAt ?? now,
            now,
            now,
          );

        this.recordLifecycleEvents(
          canonicalUrl,
          existing,
          merged,
          changedFields,
          now,
        );

        return { fingerprint, changedFields };
      });
    } catch (error) {
      throw new DatabaseError("Could not persist listing.", {
        operation: "listings.upsert",
        url: canonicalUrl,
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }

  findByUrl(url: string): StoredListing | null {
    const canonicalUrl = canonicalListingUrl(url);
    const row = this.db
      .prepare("SELECT * FROM listings WHERE url = ?")
      .get(canonicalUrl) as Record<string, unknown> | undefined;
    return row ? hydrate(row) : null;
  }

  /**
   * Finds a row by its latest known source-provided listing ID. Source IDs are
   * metadata, not row identity, and may be absent or inconsistent over time.
   */
  findBySourceId(sourceId: string): StoredListing | null {
    const normalised = normaliseSourceId(sourceId);
    if (!normalised) return null;

    const row = this.db
      .prepare(
        "SELECT * FROM listings WHERE source_id = ? ORDER BY last_seen_at DESC LIMIT 1",
      )
      .get(normalised) as Record<string, unknown> | undefined;
    return row ? hydrate(row) : null;
  }

  recordSearch(
    url: string,
    filtersJson: string,
    resultCode: number,
    now = Date.now(),
  ): void {
    try {
      this.db
        .prepare(
          "INSERT INTO searches (url, filters_json, result_count, searched_at) VALUES (?, ?, ?, ?)",
        )
        .run(url, filtersJson, resultCode, now);
    } catch {
      // history is best-effort
    }
  }

  recentSearches(limit = 20): SearchHistoryEntry[] {
    const rows = this.db
      .prepare("SELECT * FROM searches ORDER BY searched_at DESC LIMIT ?")
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      id: Number(row.id),
      url: String(row.url),
      filtersJson: String(row.filters_json),
      resultCode: Number(row.result_count),
      searchedAt: Number(row.searched_at),
    }));
  }

  count(): number {
    const row = this.db.prepare("SELECT COUNT(*) AS c FROM listings").get() as {
      c: number;
    };
    return row.c;
  }

  /**
   * Timestamp of the most recent successful observation, or null when this
   * server has not observed any listing yet.
   */
  lastObservationAt(): number | null {
    const row = this.db
      .prepare("SELECT MAX(last_seen_at) AS last_seen_at FROM listings")
      .get() as { last_seen_at?: number | null } | undefined;
    const value = row?.last_seen_at;
    return typeof value === "number" ? value : null;
  }

  /**
   * Records that the source no longer serves a listing this server has seen.
   * Unknown URLs are ignored: the absence of a page is only evidence for
   * listings this server observed before.
   */
  markRemoved(url: string, now = Date.now()): boolean {
    const canonicalUrl = canonicalListingUrl(url);
    try {
      return this.db.transaction(() => {
        const known = this.db
          .prepare("SELECT 1 AS present FROM listings WHERE url = ?")
          .get(canonicalUrl);
        if (!known) return false;
        if (this.lastEventKind(canonicalUrl) === "removed") return false;
        this.insertEvent(canonicalUrl, "removed", {}, now);
        return true;
      });
    } catch (error) {
      throw new DatabaseError("Could not record listing removal.", {
        operation: "listings.markRemoved",
        url: canonicalUrl,
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /** Returns the observed lifecycle of a listing URL. */
  history(url: string): ListingHistory {
    const canonicalUrl = canonicalListingUrl(url);
    const stored = this.findByUrl(canonicalUrl);
    const rows = this.db
      .prepare(
        `SELECT kind, value, observed_at FROM listing_events
           WHERE url = ? ORDER BY observed_at ASC, id ASC`,
      )
      .all(canonicalUrl) as Array<Record<string, unknown>>;
    const events = rows.map((row) => hydrateEvent(row));
    const lastKind = events.at(-1)?.kind;

    return {
      url: canonicalUrl,
      known: stored !== null || events.length > 0,
      status:
        lastKind === "removed"
          ? "removed"
          : stored
            ? "active"
            : events.length > 0
              ? "removed"
              : "unknown",
      currentPrice: stored?.payload.price,
      currency: stored?.payload.currency,
      firstSeenAt: stored?.firstSeenAt ?? null,
      lastSeenAt: stored?.lastSeenAt ?? null,
      events,
    };
  }

  /** Appends lifecycle events for one observation. */
  private recordLifecycleEvents(
    canonicalUrl: string,
    existing: StoredListing | null,
    merged: CarListing,
    changedFields: string[],
    now: number,
  ): void {
    const price = merged.price;
    const currency = merged.currency;
    if (!existing) {
      this.insertEvent(
        canonicalUrl,
        "created",
        price === undefined ? {} : { price, currency },
        now,
      );
      return;
    }

    if (this.lastEventKind(canonicalUrl) === "removed") {
      this.insertEvent(
        canonicalUrl,
        "relisted",
        price === undefined ? {} : { price, currency },
        now,
      );
    }

    const previousPrice = existing.payload.price;
    if (
      previousPrice !== undefined &&
      price !== undefined &&
      previousPrice !== price
    ) {
      this.insertEvent(
        canonicalUrl,
        "price_changed",
        { fromPrice: previousPrice, toPrice: price, currency },
        now,
      );
    }

    // A price change is reported by its own event, so the detail event lists
    // only the remaining changed fields.
    const detailChanges = changedFields.filter((field) => field !== "price");
    if (detailChanges.length > 0) {
      this.insertEvent(
        canonicalUrl,
        "details_changed",
        { changedFields: detailChanges },
        now,
      );
    }
  }

  private lastEventKind(canonicalUrl: string): ListingEventKind | null {
    const row = this.db
      .prepare(
        `SELECT kind FROM listing_events WHERE url = ?
           ORDER BY observed_at DESC, id DESC LIMIT 1`,
      )
      .get(canonicalUrl) as { kind?: string } | undefined;
    const kind = row?.kind;
    return isListingEventKind(kind) ? kind : null;
  }

  private insertEvent(
    canonicalUrl: string,
    kind: ListingEventKind,
    value: Record<string, unknown>,
    now: number,
  ): void {
    this.db
      .prepare(
        `INSERT INTO listing_events (url, kind, value, observed_at, source)
           VALUES (?, ?, ?, ?, 'otomoto.pl')`,
      )
      .run(canonicalUrl, kind, JSON.stringify(value), now);
  }
}

function hydrate(row: Record<string, unknown>): StoredListing {
  let payload: CarListing;
  try {
    payload = JSON.parse(String(row.payload)) as CarListing;
  } catch {
    payload = {
      url: String(row.url),
      images: [],
      equipment: [],
      retrievedAt: new Date(0).toISOString(),
      source: "otomoto.pl",
    };
  }
  const provenance = String(row.provenance ?? "unknown");
  return {
    url: String(row.url),
    sourceId:
      row.source_id === null || row.source_id === undefined
        ? null
        : String(row.source_id),
    payload,
    fingerprint: String(row.fingerprint ?? ""),
    provenance:
      provenance === "search" || provenance === "detail"
        ? provenance
        : "unknown",
    firstSeenAt: Number(row.first_seen_at),
    lastSeenAt: Number(row.last_seen_at),
    retrievedAt: Number(row.retrieved_at),
  };
}

/**
 * Fields for which a detail observation contains richer data than a search
 * card. A later search observation may refresh common fields such as price,
 * but must not replace this enrichment with teaser or thumbnail data.
 */
const DETAIL_ONLY_FIELDS = [
  "description",
  "images",
  "equipment",
  "generation",
  "color",
  "colorType",
  "doors",
  "seats",
  "vin",
  "hasVin",
  "registration",
  "hasRegistration",
  "registered",
  "firstRegistration",
  "condition",
  "accidentInformation",
  "noAccident",
  "damaged",
  "originalOwner",
  "serviceHistory",
  "co2Emissions",
  "urbanFuelConsumption",
  "extraUrbanFuelConsumption",
  "imported",
  "verified",
] as const satisfies ReadonlyArray<keyof CarListing>;

/**
 * Merge a newly observed row into an existing row.
 *
 * A detail observation is a complete, authoritative snapshot: fields omitted
 * by that observation are removed. Search and unknown observations are sparse;
 * they update fields they actually provide and retain prior detail enrichment.
 * Detail-only values are restored after the sparse merge so a teaser or
 * thumbnail cannot replace richer detail data.
 */
function mergeListingPayloads(
  previous: CarListing | undefined,
  incoming: CarListing,
  previousProvenance: ListingProvenance,
  incomingProvenance: ListingProvenance,
): CarListing {
  if (!previous) return incoming;

  if (incomingProvenance === "detail") {
    // Detail is authoritative, including removals: do not carry forward a
    // value that the newer detail observation omitted.
    return { ...incoming };
  }

  const merged: CarListing = { ...previous };
  for (const [key, value] of Object.entries(incoming)) {
    if (value !== undefined) {
      (merged as unknown as Record<string, unknown>)[key] = value;
    }
  }

  // Empty collections in a sparse row do not mean that the source removed the
  // previously observed collection.
  if (incoming.images.length === 0 && previous.images.length > 0) {
    merged.images = previous.images;
  }
  if (incoming.equipment.length === 0 && previous.equipment.length > 0) {
    merged.equipment = previous.equipment;
  }

  if (previousProvenance === "detail") {
    // Sparse search observations can refresh common fields, but they must not
    // replace values that only the detail page enriched. Absence is also
    // authoritative: if the detail snapshot omitted a field, remove any value
    // supplied by the later search teaser instead of misattributing it to
    // the detail observation.
    for (const key of DETAIL_ONLY_FIELDS) {
      const record = merged as unknown as Record<string, unknown>;
      if (previous[key] !== undefined) {
        record[key] = previous[key];
      } else {
        delete record[key];
      }
    }
  }

  // Keep the type-level contract explicit for callers and future fields.
  merged.retrievedAt = incoming.retrievedAt;
  merged.source = incoming.source;
  return merged;
}

/** Detail provenance wins permanently; sparse observations never downgrade it. */
function mergeProvenance(
  previous: ListingProvenance,
  incoming: ListingProvenance,
): ListingProvenance {
  const rank: Record<ListingProvenance, number> = {
    unknown: 0,
    search: 1,
    detail: 2,
  };
  return rank[incoming] >= rank[previous] ? incoming : previous;
}

function normaliseSourceId(sourceId: string | undefined): string | null {
  const trimmed = sourceId?.trim();
  return trimmed ? trimmed : null;
}

const LISTING_EVENT_KINDS: readonly ListingEventKind[] = [
  "created",
  "price_changed",
  "details_changed",
  "removed",
  "relisted",
];

function isListingEventKind(value: unknown): value is ListingEventKind {
  return (
    typeof value === "string" &&
    (LISTING_EVENT_KINDS as readonly string[]).includes(value)
  );
}

/** Rebuilds a lifecycle event from a stored row. */
function hydrateEvent(row: Record<string, unknown>): ListingEvent {
  // An unrecognised kind is reported as `unknown` instead of being masked as
  // a details change, so a corrupted row cannot look like a real observation.
  const kind = isListingEventKind(row.kind) ? row.kind : "unknown";
  let value: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(String(row.value ?? "{}")) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      value = parsed as Record<string, unknown>;
    }
  } catch {
    value = {};
  }

  const event: ListingEvent = {
    kind,
    observedAt: Number(row.observed_at ?? 0),
  };
  if (typeof value.price === "number") event.price = value.price;
  if (typeof value.currency === "string") event.currency = value.currency;
  if (typeof value.fromPrice === "number") event.fromPrice = value.fromPrice;
  if (typeof value.toPrice === "number") event.toPrice = value.toPrice;
  if (Array.isArray(value.changedFields)) {
    event.changedFields = value.changedFields.filter(
      (field): field is string => typeof field === "string",
    );
  }
  return event;
}

/** Re-exported so storage and fingerprinting use the same tracked-field list. */
export type { TRACKED_LISTING_FIELDS };
