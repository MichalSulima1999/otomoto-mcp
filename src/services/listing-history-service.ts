/**
 * Listing history service: exposes what this server observed for one listing
 * URL over time.
 *
 * The history is server-side observation history, not a source-side price
 * archive: events carry the moment the server saw them and only listings this
 * server has fetched are known at all.
 */

import type { ScopedLogger } from "../utils/logger.js";
import type {
  ListingEvent,
  ListingsRepository,
} from "../storage/listings-repository.js";
import { assertListingUrl } from "../otomoto/parser.js";
import { canonicalListingUrl } from "../otomoto/listing-identity.js";

export interface ListingHistoryResult {
  url: string;
  /** False when this server has never observed the listing. */
  known: boolean;
  status: "active" | "removed" | "unknown";
  currentPrice?: number;
  currency?: string;
  firstSeenAt: number | null;
  lastSeenAt: number | null;
  priceChanges: number;
  events: ListingEvent[];
  note: string;
}

const NOTE =
  "History contains only what this server observed. Event timestamps are server-side observation times, not Otomoto publication times, and an unchanged listing is not proof that its price stayed constant between observations.";

export class ListingHistoryService {
  constructor(
    private readonly deps: {
      listings: ListingsRepository;
      logger: ScopedLogger;
    },
  ) {}

  getHistory(url: string): ListingHistoryResult {
    assertListingUrl(url);
    const canonical = canonicalListingUrl(url);
    const history = this.deps.listings.history(canonical);
    const priceChanges = history.events.filter(
      (event) => event.kind === "price_changed",
    ).length;

    this.deps.logger.debug("listing history read", {
      url: canonical,
      known: history.known,
      events: history.events.length,
    });

    const result: ListingHistoryResult = {
      url: canonical,
      known: history.known,
      status: history.status,
      firstSeenAt: history.firstSeenAt,
      lastSeenAt: history.lastSeenAt,
      priceChanges,
      events: history.events,
      note: NOTE,
    };
    if (history.currentPrice !== undefined) {
      result.currentPrice = history.currentPrice;
    }
    if (history.currency !== undefined) result.currency = history.currency;
    return result;
  }
}
