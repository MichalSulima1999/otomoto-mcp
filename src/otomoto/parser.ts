/**
 * Parsing of Otomoto HTML into the normalised domain model.
 *
 * Priority order (per docs/DATA_SOURCE.md):
 *   1. `__NEXT_DATA__` structured JSON (urqlState / pageProps.advert) - exact, layout-independent.
 *   2. `listing-json-ld` for search results.
 *   3. Semantic HTML selectors (`data-testid`, `data-parameter`) for cards and detail rows.
 *
 * All selectors are isolated in this file. CSS class hashes are never used.
 */

import { load } from "cheerio";
import type { CheerioAPI } from "cheerio";
import {
  InvalidArgumentError,
  ParseError,
} from "../errors/application-errors.js";
import {
  parseBooleanTakNie,
  parseEngineCapacity,
  parseMileageKm,
  parseNonNegativeNumber,
  parsePowerHp,
  parsePrice,
  parseYear,
  slugify,
  stripHtml,
  toInt,
} from "../utils/normalize.js";
import { carListingSchema } from "./types.js";
import { canonicalListingUrl } from "./listing-identity.js";
import type {
  BodyType,
  CarListing,
  Condition,
  Currency,
  Drivetrain,
  FuelType,
  Gearbox,
  SellerType,
} from "./types.js";

const SOURCE = "otomoto.pl";
const LISTING_URL_PREFIX = "/osobowe/oferta/";

interface RawSearchNode {
  id?: unknown;
  title?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  url?: unknown;
  thumbnail?: { x1?: unknown; x2?: unknown } | null;
  price?: {
    amount?: { value?: unknown; currencyCode?: unknown } | null;
    labels?: unknown;
  } | null;
  location?: {
    city?: { name?: unknown } | null;
    region?: { name?: unknown } | null;
    country?: { name?: unknown } | null;
  } | null;
  parameters?: Array<{
    key?: unknown;
    value?: unknown;
    displayValue?: unknown;
  }> | null;
  seller?: { __typename?: unknown; name?: unknown } | null;
  sellerLink?: { name?: unknown } | null;
  shortDescription?: unknown;
}

interface RawAdvertSearch {
  url?: unknown;
  sortedBy?: unknown;
  totalCount?: unknown;
  pageInfo?: { pageSize?: unknown; currentOffset?: unknown } | null;
  appliedFilters?: Array<{
    name?: unknown;
    value?: unknown;
    labels?: unknown;
  }> | null;
  edges?: Array<{ node?: RawSearchNode | null } | null> | null;
}

export interface SearchParseResult {
  listings: CarListing[];
  totalCount: number | null;
  urlUsed: string | null;
  appliedFilters: Array<{ name: string; value: string; label?: string }>;
  warnings: string[];
}

export interface DetailParseResult {
  listing: CarListing;
  warnings: string[];
}

/** Extracts and parses the `__NEXT_DATA__` JSON payload, if present. */
function readNextData($: CheerioAPI): Record<string, unknown> | null {
  const el = $("#__NEXT_DATA__").first();
  if (el.length === 0) return null;
  const text = el.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

interface RawParameterValue {
  value?: string;
  label?: string;
}

/** Reads a value from `advert.parametersDict` without relying on `details[]`. */
function parameterFromDict(
  advert: Record<string, unknown>,
  key: string,
): RawParameterValue | undefined {
  const dictionary = asRecord(advert.parametersDict);
  const entry = asRecord(dictionary?.[key]);
  const first = asRecord(asArray(entry?.values)[0]);
  const value = asString(first?.value);
  const label = asString(first?.label);
  return value === undefined && label === undefined
    ? undefined
    : { value, label };
}

function parameterLabel(
  details: Map<string, string>,
  advert: Record<string, unknown>,
  key: string,
): string | undefined {
  return details.get(key) ?? parameterFromDict(advert, key)?.label;
}

/**
 * Validates a parsed listing against the public domain schema. Search paths skip
 * invalid cards with a warning; the detail path throws through its caller.
 */
function validateListing(
  listing: CarListing,
  warnings: string[],
): CarListing | null {
  const result = carListingSchema.safeParse(listing);
  if (result.success) return result.data as CarListing;
  const issue = result.error.issues[0];
  const label = listing.id ?? (listing.url || "(unknown listing)");
  warnings.push(
    `Skipped invalid listing ${label}: ${issue?.path.join(".") || "listing"}: ${issue?.message ?? "validation failed"}.`,
  );
  return null;
}

/** Recursively finds the first object containing `advertSearch` inside urqlState. */
function findAdvertSearch(state: unknown): RawAdvertSearch | null {
  const visit = (value: unknown, depth: number): RawAdvertSearch | null => {
    if (depth > 6 || value === null || value === undefined) return null;
    if (typeof value === "string") {
      if (!value.includes("advertSearch")) return null;
      try {
        const parsed = JSON.parse(value) as Record<string, unknown>;
        return asRecord(parsed.advertSearch) as RawAdvertSearch | null;
      } catch {
        return null;
      }
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        const found = visit(item, depth + 1);
        if (found) return found;
      }
      return null;
    }
    const record = asRecord(value);
    if (!record) return null;
    if (record.advertSearch)
      return asRecord(record.advertSearch) as RawAdvertSearch | null;
    for (const child of Object.values(record)) {
      const found = visit(child, depth + 1);
      if (found) return found;
    }
    return null;
  };
  return visit(state, 0);
}

const FUEL_MAP: Record<string, FuelType> = {
  benzyna: "petrol",
  petrol: "petrol",
  diesel: "diesel",
  "olej napedowy": "diesel",
  gaz: "lpg",
  lpg: "lpg",
  "benzyna+lpg": "lpg",
  "benzyna+cng": "cng",
  "petrol-lpg": "lpg",
  "petrol-cng": "cng",
  cng: "cng",
  "cng (gaz ziemny)": "cng",
  elektryczny: "electric",
  electric: "electric",
  "elektryczny (ev)": "electric",
  hybryda: "hybrid",
  hybrid: "hybrid",
  "hybryda plug-in": "plugin-hybrid",
  "plugin-hybrid": "plugin-hybrid",
  "plug-in hybrid": "plugin-hybrid",
  wodór: "hydrogen",
  hydrogen: "hydrogen",
  "hydrogen (wodorowy)": "hydrogen",
  inny: "other",
  "other/unknown": "other",
};

const GEARBOX_MAP: Record<string, Gearbox> = {
  manualna: "manual",
  manual: "manual",
  automatyczna: "automatic",
  automat: "automatic",
  automatic: "automatic",
  "skrzynia automatyczna": "automatic",
  "skrzynia manualna": "manual",
  "automatyczna (dsg)": "automatic",
  inny: "other",
  other: "other",
};

const BODY_MAP: Record<string, BodyType> = {
  sedan: "sedan",
  kombi: "kombi",
  "station wagon": "kombi",
  hatchback: "hatchback",
  kompakt: "hatchback",
  compact: "hatchback",
  suv: "suv",
  crossover: "crossover",
  minivan: "minivan",
  mpv: "mpv",
  van: "van",
  "minivan/van": "van",
  coupe: "coupe",
  kabriolet: "cabriolet",
  "coupe/cabriolet": "coupe",
  cabriolet: "cabriolet",
  pickup: "pickup",
  "pickup/landy": "pickup",
  terenowy: "offroad",
  offroad: "offroad",
  liftback: "sedan",
  fastback: "sedan",
  "kombi/sedan": "kombi",
  "hatchback/kombi": "hatchback",
  "sedan/kombi": "sedan",
  "suv/terenowy": "suv",
  "minivan/kombi": "minivan",
  inny: "other",
};

const DRIVETRAIN_MAP: Record<string, Drivetrain> = {
  "na przednie koła": "fwd",
  "przedni napęd": "fwd",
  fwd: "fwd",
  "na tylne koła": "rwd",
  "tylni napęd": "rwd",
  rwd: "rwd",
  "4x4": "four-wheel-drive",
  "4x4 (stały)": "awd",
  "4x4 (dołączany)": "four-wheel-drive",
  "4x4 (dołączany automatycznie)": "four-wheel-drive",
  "4x4 (dołączany ręcznie)": "four-wheel-drive",
  awd: "awd",
  "4motion": "awd",
  "napęd 4x4": "four-wheel-drive",
  "4wd": "four-wheel-drive",
  inny: "other",
};

const CONDITION_MAP: Record<string, Condition> = {
  nowy: "new",
  nowe: "new",
  new: "new",
  używany: "used",
  uzywany: "used",
  used: "used",
};

export function mapFuel(value: unknown): FuelType | undefined {
  const s = asString(value)?.toLowerCase();
  if (!s) return undefined;
  return FUEL_MAP[s] ?? FUEL_MAP[s.replace(/\s+/g, " ")];
}

export function mapGearbox(value: unknown): Gearbox | undefined {
  const s = asString(value)?.toLowerCase();
  if (!s) return undefined;
  return GEARBOX_MAP[s] ?? GEARBOX_MAP[s.replace(/\s+/g, " ")];
}

export function mapBodyType(value: unknown): BodyType | undefined {
  const s = asString(value)?.toLowerCase();
  if (!s) return undefined;
  return BODY_MAP[s] ?? BODY_MAP[s.replace(/\s+/g, " ")];
}

export function mapDrivetrain(value: unknown): Drivetrain | undefined {
  const s = asString(value)?.toLowerCase();
  if (!s) return undefined;
  return DRIVETRAIN_MAP[s] ?? DRIVETRAIN_MAP[s.replace(/\s+/g, " ")];
}

export function mapCondition(value: unknown): Condition | undefined {
  const s = asString(value)?.toLowerCase();
  if (!s) return undefined;
  return CONDITION_MAP[s];
}

function conditionFromUsedFlag(value: unknown): Condition | undefined {
  if (typeof value === "boolean") return value ? "used" : "new";
  const normalised = asString(value)?.toLowerCase();
  if (!normalised) return undefined;
  if (["true", "1", "yes", "tak"].includes(normalised)) return "used";
  if (["false", "0", "no", "nie"].includes(normalised)) return "new";
  return undefined;
}

export function mapSellerType(value: unknown): SellerType | undefined {
  const s = asString(value)?.toLowerCase();
  if (!s) return undefined;
  const normalised = s.replace(/[^a-z]/g, "");
  if (
    [
      "professional",
      "professionalseller",
      "firma",
      "dealer",
      "business",
    ].includes(normalised)
  ) {
    return "professional";
  }
  if (
    ["private", "privateseller", "osobaprywatna", "prywatny"].includes(
      normalised,
    )
  ) {
    return "private";
  }
  return undefined;
}

function mapCurrency(value: unknown): Currency | undefined {
  const s = asString(value)?.toUpperCase();
  if (!s) return undefined;
  if (["PLN", "EUR", "USD", "GBP", "CHF", "CZK"].includes(s))
    return s as Currency;
  return undefined;
}

/** Extracts the id from an Otomoto listing URL slug (trailing `-IDxxxx`). */
export function listingIdFromUrl(url: string): string | undefined {
  const match = url.match(/-ID([A-Za-z0-9]+)\.html?$/);
  return match?.[1];
}

function extractLocation(
  city: unknown,
  region: unknown,
): { location?: string; voivodeship?: string } {
  const cityName = asString(city);
  const regionName = asString(region);
  return {
    location: cityName ?? undefined,
    voivodeship: regionName ?? undefined,
  };
}

function normalisePriceLabels(labels: unknown): { negotiable?: boolean } {
  const list = asArray(labels).map((l) => asString(l)?.toLowerCase() ?? "");
  return {
    negotiable: list.some((l) => l.includes("negotiable")) || undefined,
  };
}

/** Parses a search result page. */
export function parseSearchHtml(
  html: string,
  sourceUrl: string,
): SearchParseResult {
  const $ = load(html);
  const warnings: string[] = [];

  const nextData = readNextData($);
  const hasNextDataScript = $("#__NEXT_DATA__").length > 0;
  const urqlState = nextData
    ? asRecord((asRecord(nextData.props) ?? {}).pageProps)
    : null;
  const advertSearch = urqlState
    ? findAdvertSearch(urqlState.urqlState ?? urqlState)
    : null;

  if (hasNextDataScript && !nextData) {
    warnings.push(
      "Next.js payload (__NEXT_DATA__) present but not valid JSON.",
    );
  }

  const structured = advertSearch
    ? parseFromAdvertSearch(advertSearch, sourceUrl)
    : null;
  if (structured?.listings.length) return structured;
  if (structured) {
    warnings.push(
      "advertSearch payload present but contained no usable listings.",
    );
    if (structured.totalCount !== null && structured.totalCount > 0) {
      warnings.push(
        `Otomoto reported ${structured.totalCount} match(es), but no usable listings could be extracted.`,
      );
    }
  }

  const jsonLd = parseJsonLd($, sourceUrl, warnings);
  if (jsonLd.listings.length > 0) {
    return withStructuredMetadata(jsonLd, structured);
  }

  const cards = parseCards($, sourceUrl, warnings);
  if (cards.listings.length > 0) {
    return withStructuredMetadata(cards, structured);
  }

  if (
    structured &&
    structured.totalCount !== null &&
    structured.totalCount > 0
  ) {
    // The source proved that matches exist. If every structured node and
    // fallback was unusable, report an explicit partial result instead of
    // turning a known non-empty search into a parse failure.
    return {
      ...structured,
      warnings: [...structured.warnings, ...warnings],
    };
  }

  const isZeroResults = /brak wyników|nie znaleźliśmy|no results/i.test(
    $("body").text(),
  );
  if (isZeroResults) {
    return {
      listings: [],
      totalCount: 0,
      urlUsed: advertSearch?.url ? String(advertSearch.url) : null,
      appliedFilters: [],
      warnings,
    };
  }

  throw new ParseError(
    "Could not parse any listings from the Otomoto response.",
    {
      url: sourceUrl,
      retryable: false,
      reason: "structure changed or response was not a listing page",
    },
  );
}

function withStructuredMetadata(
  fallback: SearchParseResult,
  structured: SearchParseResult | null,
): SearchParseResult {
  if (!structured) return fallback;
  return {
    ...fallback,
    totalCount: structured.totalCount ?? fallback.totalCount,
    urlUsed: structured.urlUsed ?? fallback.urlUsed,
    appliedFilters:
      structured.appliedFilters.length > 0
        ? structured.appliedFilters
        : fallback.appliedFilters,
    warnings: [...structured.warnings, ...fallback.warnings],
  };
}

function parseFromAdvertSearch(
  search: RawAdvertSearch,
  _sourceUrl: string,
): SearchParseResult {
  const warnings: string[] = [];
  const listings: CarListing[] = [];
  const seen = new Set<string>();
  const edges = asArray(search.edges);

  for (const edge of edges) {
    const node = asRecord(edge)?.node;
    if (!node) continue;
    const listing = listingFromSearchNode(node, warnings);
    if (!listing) continue;
    const key = canonicalListingUrl(listing.url);
    if (seen.has(key)) continue;
    seen.add(key);
    listing.url = key;
    listings.push(listing);
  }

  const appliedFilters = asArray(search.appliedFilters)
    .map((f) => {
      const record = asRecord(f);
      if (!record) return null;
      const name = asString(record.name);
      const value = asString(record.value);
      if (!name || value === undefined) return null;
      const labels = asArray(record.labels)
        .map((l) => asString(l) ?? "")
        .filter(Boolean);
      return { name, value, label: labels[0] };
    })
    .filter(
      (f): f is { name: string; value: string; label: string | undefined } =>
        f !== null,
    );

  const totalCount = toInt(search.totalCount);

  return {
    listings,
    totalCount: totalCount ?? null,
    urlUsed: asString(search.url) ?? null,
    appliedFilters,
    warnings,
  };
}

function listingFromSearchNode(
  node: RawSearchNode,
  warnings: string[],
): CarListing | null {
  const url = asString(node.url);
  if (!url || !url.includes(LISTING_URL_PREFIX)) return null;

  const parameters = asArray(node.parameters);
  const params = new Map<string, string>();
  for (const p of parameters) {
    const record = asRecord(p);
    if (!record) continue;
    const key = asString(record.key);
    if (!key) continue;
    const display = asString(record.displayValue);
    const value = asString(record.value);
    const chosen = display ?? value;
    if (chosen !== undefined) params.set(key, chosen);
  }

  const priceRecord = asRecord(node.price);
  const amount = asRecord(priceRecord?.amount);
  const price = parsePrice(amount?.value ?? priceRecord?.amount);
  const currency = mapCurrency(amount?.currencyCode);
  const negotiable = normalisePriceLabels(priceRecord?.labels);

  const location = asRecord(node.location);
  const { location: loc, voivodeship } = extractLocation(
    asString(asRecord(location?.city)?.name),
    asString(asRecord(location?.region)?.name),
  );

  const title = asString(node.title);
  const sellerRecord = asRecord(node.seller);
  const sellerLink = asRecord(node.sellerLink);
  const sellerType = mapSellerType(sellerRecord?.__typename);
  const sellerName = asString(sellerRecord?.name) ?? asString(sellerLink?.name);

  const thumbnail = asRecord(node.thumbnail);
  const noAccident = parseBooleanTakNie(params.get("no_accident"));
  const damaged = parseBooleanTakNie(params.get("damaged"));

  const listing: CarListing = {
    id: asString(node.id),
    url,
    title,
    description: stripHtml(node.shortDescription),
    price,
    currency,
    priceNegotiable: negotiable.negotiable,
    make: params.get("make") ?? undefined,
    model: params.get("model") ?? undefined,
    generation: params.get("generation") ?? undefined,
    version: params.get("version") ?? undefined,
    year: parseYear(params.get("year")),
    mileage: parseMileageKm(params.get("mileage")),
    fuelType: mapFuel(params.get("fuel_type")),
    engineCapacity: parseEngineCapacity(params.get("engine_capacity")),
    powerHp: parsePowerHp(params.get("engine_power")),
    transmission: mapDrivetrain(params.get("transmission")),
    gearbox: mapGearbox(params.get("gearbox")),
    bodyType: mapBodyType(params.get("body_type")),
    color: params.get("color") ?? undefined,
    colorType: params.get("colour_type") ?? undefined,
    hasVin: parseBooleanTakNie(params.get("has_vin")),
    hasRegistration: parseBooleanTakNie(params.get("has_registration")),
    registered: parseBooleanTakNie(params.get("registered")),
    condition: mapCondition(params.get("new_used")),
    sellerType,
    sellerName,
    location: loc,
    voivodeship,
    country: params.get("country_origin") ?? undefined,
    sellerCountry: asString(asRecord(location?.country)?.["name"]) ?? undefined,
    accidentInformation: formatAccidentInformation(noAccident, damaged),
    noAccident,
    damaged,
    originalOwner: parseBooleanTakNie(params.get("original_owner")),
    serviceHistory: parseBooleanTakNie(params.get("service_record")),
    co2Emissions: parseNonNegativeNumber(params.get("co2_emissions")),
    urbanFuelConsumption: parseNonNegativeNumber(
      params.get("urban_consumption"),
    ),
    extraUrbanFuelConsumption: parseNonNegativeNumber(
      params.get("extra_urban_consumption"),
    ),
    imported: parseBooleanTakNie(params.get("is_imported_car")),
    listingCreatedAt: asString(node.createdAt) ?? undefined,
    listingUpdatedAt: asString(node.updatedAt) ?? undefined,
    images: thumbnail
      ? [asString(thumbnail.x1) ?? asString(thumbnail.x2)].filter(
          (v): v is string => !!v,
        )
      : [],
    equipment: [],
    retrievedAt: new Date().toISOString(),
    source: SOURCE,
  };

  return validateListing(listing, warnings);
}

function parseJsonLd(
  $: CheerioAPI,
  sourceUrl: string,
  warnings: string[],
): SearchParseResult {
  const script = $("#listing-json-ld").first();
  if (script.length === 0) {
    return {
      listings: [],
      totalCount: null,
      urlUsed: null,
      appliedFilters: [],
      warnings,
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(script.text());
  } catch {
    warnings.push("listing-json-ld present but invalid JSON.");
    return {
      listings: [],
      totalCount: null,
      urlUsed: null,
      appliedFilters: [],
      warnings,
    };
  }

  const main = asRecord(asRecord(parsed)?.mainEntity);
  const items = asArray(main?.itemListElement);
  const urlsByTitle = listingUrlsByTitle($, sourceUrl);
  const listings: CarListing[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    const record = asRecord(item);
    if (!record) continue;
    const offered = asRecord(record.itemOffered);
    if (!offered) continue;
    const spec = asRecord(record.priceSpecification);
    const price = parsePrice(spec?.price);
    const currency = mapCurrency(spec?.priceCurrency);
    const name = asString(offered.name);
    if (!name) continue;
    const rawUrl = asString(offered.url);
    let url = urlsByTitle.get(normaliseTitle(name));
    if (rawUrl) {
      try {
        url = new URL(rawUrl, sourceUrl).toString();
      } catch {
        url = undefined;
      }
    }
    if (!url) {
      warnings.push(
        `listing-json-ld item "${name}" has no matching listing URL; skipped.`,
      );
      continue;
    }
    const canonicalUrl = canonicalListingUrl(url);
    if (seen.has(canonicalUrl)) continue;
    seen.add(canonicalUrl);
    const mileage = parseMileageKm(
      asRecord(offered.mileageFromOdometer)?.value,
    );

    const listing = validateListing(
      {
        url: canonicalUrl,
        title: name,
        price,
        currency,
        make: asString(offered.brand) ?? undefined,
        fuelType: mapFuel(offered.fuelType),
        mileage,
        images: [],
        equipment: [],
        retrievedAt: new Date().toISOString(),
        source: SOURCE,
      },
      warnings,
    );
    if (listing) listings.push(listing);
  }

  if (listings.length === 0)
    warnings.push("listing-json-ld contained no usable offers.");
  return {
    listings,
    totalCount: null,
    urlUsed: null,
    appliedFilters: [],
    warnings,
  };
}

function normaliseTitle(value: string): string {
  return value
    .toLocaleLowerCase("pl-PL")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Matches JSON-LD item names to visible article links so URLs are never invented. */
function listingUrlsByTitle(
  $: CheerioAPI,
  sourceUrl: string,
): Map<string, string> {
  const urls = new Map<string, string>();
  $("article").each((_i, el) => {
    const card = $(el);
    const link = card.find('h2 a[href*="/oferta/"]').first();
    const href = link.attr("href");
    if (!href) return;
    const title =
      link.attr("aria-label")?.trim() ||
      card.find("h2").first().text().trim() ||
      "";
    if (!title) return;
    urls.set(
      normaliseTitle(title),
      href.startsWith("http") ? href : new URL(href, sourceUrl).toString(),
    );
  });
  return urls;
}

function parseCards(
  $: CheerioAPI,
  sourceUrl: string,
  warnings: string[],
): SearchParseResult {
  const listings: CarListing[] = [];
  const seen = new Set<string>();

  $("article").each((_i, el) => {
    const card = $(el);
    const link = card.find('h2 a[href*="/oferta/"]').first();
    const href = link.attr("href");
    if (!href) return;
    const canonicalUrl = canonicalListingUrl(
      href.startsWith("http") ? href : new URL(href, sourceUrl).toString(),
    );
    if (seen.has(canonicalUrl)) return;
    seen.add(canonicalUrl);

    const title =
      link.attr("aria-label")?.trim() || card.find("h2").first().text().trim();
    const priceText = card.find('[data-testid="ad-price"]').first().text();
    const price = parsePrice(priceText);

    const params = new Map<string, string>();
    card.find("dd[data-parameter]").each((_j, dd) => {
      const key = $(dd).attr("data-parameter");
      if (!key) return;
      params.set(key, $(dd).text().trim());
    });

    const metaLines = card
      .find("ul li p")
      .map((_k, p) => $(p).text().trim())
      .get()
      .filter(Boolean);
    const locationLine = metaLines.find((l) => l.includes("(")) ?? "";
    const sellerLine = metaLines.find((l) => /firma|prywatny/i.test(l)) ?? "";
    const city = locationLine.match(/^(.+?)\s*\((.+)\)$/);

    const thumb = card.find("img").first().attr("src");
    const images = card
      .find("img")
      .map((_k, img) => $(img).attr("src"))
      .get()
      .filter((v): v is string => !!v && !v.startsWith("data:"));
    const noAccident = parseBooleanTakNie(params.get("no_accident"));
    const damaged = parseBooleanTakNie(params.get("damaged"));

    const listing = validateListing(
      {
        url: canonicalUrl,
        title,
        price,
        make: params.get("make") ?? undefined,
        model: params.get("model") ?? undefined,
        version: params.get("version") ?? undefined,
        year: parseYear(params.get("year")),
        mileage: parseMileageKm(params.get("mileage")),
        fuelType: mapFuel(params.get("fuel_type")),
        transmission: mapDrivetrain(params.get("transmission")),
        gearbox: mapGearbox(params.get("gearbox")),
        bodyType: mapBodyType(params.get("body_type")),
        condition: mapCondition(params.get("new_used")),
        sellerType: sellerLine
          ? /firma/i.test(sellerLine)
            ? "professional"
            : /prywatny/i.test(sellerLine)
              ? "private"
              : undefined
          : undefined,
        location: city?.[1]?.trim(),
        voivodeship: city?.[2]?.trim(),
        country: params.get("country_origin") ?? undefined,
        accidentInformation: formatAccidentInformation(noAccident, damaged),
        noAccident,
        damaged,
        originalOwner: parseBooleanTakNie(params.get("original_owner")),
        serviceHistory: parseBooleanTakNie(params.get("service_record")),
        imported: parseBooleanTakNie(params.get("is_imported_car")),
        images: thumb && !images.includes(thumb) ? [thumb, ...images] : images,
        equipment: [],
        retrievedAt: new Date().toISOString(),
        source: SOURCE,
      },
      warnings,
    );
    if (listing) listings.push(listing);
  });

  if (listings.length === 0) warnings.push("No listing cards found in HTML.");
  return {
    listings,
    totalCount: null,
    urlUsed: sourceUrl,
    appliedFilters: [],
    warnings,
  };
}

/** Parses a listing detail page. */
export function parseDetailHtml(
  html: string,
  sourceUrl: string,
): DetailParseResult {
  const $ = load(html);
  const warnings: string[] = [];
  const nextData = readNextData($);
  const pageProps = nextData
    ? asRecord(asRecord(nextData.props)?.pageProps)
    : null;
  const advert = pageProps ? asRecord(pageProps.advert) : null;

  if (advert) {
    const parsed = listingFromAdvert(advert, sourceUrl);
    const listing = parsed ? validateListing(parsed, warnings) : null;
    if (listing) return { listing, warnings };
    warnings.push("pageProps.advert present but incomplete or invalid.");
  }

  const fallback = detailFromHtml($, sourceUrl);
  const listing = fallback ? validateListing(fallback, warnings) : null;
  if (listing) return { listing, warnings };

  throw new ParseError("Could not parse the Otomoto listing page.", {
    url: sourceUrl,
    retryable: false,
    reason: "page structure changed or no advert data present",
  });
}

function listingFromAdvert(
  advert: Record<string, unknown>,
  sourceUrl: string,
): CarListing | null {
  const url = canonicalListingUrl(asString(advert.url) ?? sourceUrl);
  if (!url.includes(LISTING_URL_PREFIX)) return null;

  const detailsRaw = asArray(advert.details);
  const detailMap = new Map<string, string>();
  for (const d of detailsRaw) {
    const record = asRecord(d);
    const key = asString(record?.key);
    if (!key) continue;
    const value = asString(record?.value);
    if (value !== undefined) detailMap.set(key, value);
  }
  const value = (key: string): string | undefined =>
    detailMap.get(key) ?? parameterFromDict(advert, key)?.label;

  const priceRecord = asRecord(advert.price);
  const price = parsePrice(priceRecord?.value);
  const currency = mapCurrency(priceRecord?.currency);
  const priceLabels = asArray(priceRecord?.labels).map(
    (l) => asString(l) ?? "",
  );
  const negotiable = priceLabels.some((l) => l.includes("negotiable"));

  const images = asArray(asRecord(advert.images)?.photos)
    .map((p) => asString(asRecord(p)?.url))
    .filter((v): v is string => !!v);

  const equipment = asArray(advert.equipment)
    .map((group) => {
      const record = asRecord(group);
      const key = asString(record?.key);
      if (!key) return null;
      const values = asArray(record?.values)
        .map((v) => asString(asRecord(v)?.label))
        .filter((v): v is string => !!v);
      if (values.length === 0) return null;
      return { key, label: asString(record?.label) ?? key, values };
    })
    .filter(
      (g): g is { key: string; label: string; values: string[] } => g !== null,
    );

  const seller = asRecord(advert.seller);
  const sellerLocation = asRecord(seller?.location);
  const sellerName = asString(seller?.name);
  const sellerType = mapSellerType(seller?.type);
  const city = asString(sellerLocation?.city) ?? asString(advert.location);
  const region = asString(sellerLocation?.region);
  const sellerCountry = asString(sellerLocation?.country);

  const description = stripHtml(advert.description);

  const noAccident = parseBooleanTakNie(value("no_accident"));
  const damaged = parseBooleanTakNie(value("damaged"));
  const accidentInfo = formatAccidentInformation(noAccident, damaged);
  const country = value("country_origin");
  const imported = parseBooleanTakNie(
    parameterLabel(detailMap, advert, "is_imported_car"),
  );

  const id = asString(advert.id) ?? listingIdFromUrl(url);

  return {
    id,
    url,
    title: asString(advert.title),
    price,
    currency,
    priceNegotiable: negotiable || undefined,
    make: value("make"),
    model: value("model"),
    generation: value("generation"),
    version: value("version"),
    year: parseYear(value("year")),
    mileage: parseMileageKm(value("mileage")),
    fuelType: mapFuel(value("fuel_type")),
    engineCapacity: parseEngineCapacity(value("engine_capacity")),
    powerHp: parsePowerHp(value("engine_power")),
    transmission: mapDrivetrain(value("transmission")),
    gearbox: mapGearbox(value("gearbox")),
    bodyType: mapBodyType(value("body_type")),
    color: value("color"),
    colorType: value("colour_type"),
    doors: toInt(value("door_count")),
    seats: toInt(value("nr_seats")),
    vin: value("vin") || undefined,
    hasVin: parseBooleanTakNie(parameterLabel(detailMap, advert, "has_vin")),
    registration: value("registration") || undefined,
    hasRegistration: parseBooleanTakNie(value("has_registration")),
    registered: parseBooleanTakNie(value("registered")),
    firstRegistration: value("first_registration") || undefined,
    condition:
      mapCondition(value("new_used")) ??
      conditionFromUsedFlag(advert.isUsedCar),
    sellerType,
    sellerName,
    location: city,
    voivodeship: region,
    country,
    sellerCountry,
    description,
    images,
    equipment,
    accidentInformation: accidentInfo,
    noAccident,
    damaged,
    originalOwner: parseBooleanTakNie(value("original_owner")),
    serviceHistory: parseBooleanTakNie(value("service_record")),
    co2Emissions: parseNonNegativeNumber(value("co2_emissions")),
    urbanFuelConsumption: parseNonNegativeNumber(value("urban_consumption")),
    extraUrbanFuelConsumption: parseNonNegativeNumber(
      value("extra_urban_consumption"),
    ),
    imported,
    verified:
      typeof advert.verifiedCar === "boolean"
        ? advert.verifiedCar
        : parseBooleanTakNie(advert.verifiedCar),
    listingCreatedAt: asString(advert.createdAt) ?? undefined,
    listingUpdatedAt: asString(advert.updatedAt) ?? undefined,
    retrievedAt: new Date().toISOString(),
    source: SOURCE,
  };
}

function formatAccidentInformation(
  noAccident: boolean | undefined,
  damaged: boolean | undefined,
): string | undefined {
  const parts: string[] = [];
  if (noAccident === true) parts.push("Bezwypadkowy: Tak");
  else if (noAccident === false) parts.push("Bezwypadkowy: Nie");
  if (damaged === false) parts.push("Uszkodzony: Nie");
  else if (damaged === true) parts.push("Uszkodzony: Tak");
  return parts.length > 0 ? parts.join("; ") : undefined;
}

/** HTML fallback for detail pages (used only when the JSON payload is missing). */
function detailFromHtml($: CheerioAPI, sourceUrl: string): CarListing | null {
  const canonicalUrl = canonicalListingUrl(sourceUrl);
  const title = $("h1").first().text().trim();
  if (!title) return null;

  const read = (testid: string): string | undefined => {
    const el = $(`[data-testid="${testid}"]`).first();
    if (el.length === 0) return undefined;
    // Remove the label prefix (e.g. "Marka pojazduFord").
    const text = el.text().replace(/\s+/g, " ").trim();
    return text === "" ? undefined : text;
  };

  const priceText = $('[data-testid="ad-price"]').first().text();
  const price = parsePrice(priceText);
  const currency = mapCurrency(
    priceText.match(/\b(PLN|EUR|USD|GBP|CHF|CZK)\b/i)?.[0],
  );

  const valueOf = (testid: string): string | undefined => {
    const el = $(`[data-testid="${testid}"]`).first();
    if (el.length === 0) return undefined;
    // Rows are label <p> + value <p>; take the last <p> that is not the label.
    const ps = el
      .find("p")
      .map((_i, p) => $(p).text().trim())
      .get()
      .filter(Boolean);
    if (ps.length >= 2) return ps[ps.length - 1];
    return undefined;
  };

  const images: string[] = [];
  $(
    '[data-testid^="photo-thumbnail-"] img, [data-testid="main-gallery"] img',
  ).each((_i, img) => {
    const src = $(img).attr("src");
    if (src && !images.includes(src)) images.push(src);
  });

  const equipment = parseEquipmentHtml($);
  const description = stripHtml(
    $('[data-testid="content-description-section"]').text(),
  );

  const sellerText = $('[data-testid="seller-header"]').text();
  const sellerType = /firma/i.test(sellerText)
    ? "professional"
    : /osoba prywatna/i.test(sellerText)
      ? "private"
      : undefined;

  const locationText = $(
    '[data-testid="content-seller-area-section"] a[href*="google.com/maps"] p',
  )
    .first()
    .text()
    .trim();

  const noAccident = parseBooleanTakNie(valueOf("no_accident"));
  const damaged = parseBooleanTakNie(valueOf("damaged"));

  return {
    id: listingIdFromUrl(canonicalUrl),
    url: canonicalUrl,
    title,
    price,
    currency,
    make: valueOf("make"),
    model: valueOf("model"),
    generation: valueOf("generation"),
    version: valueOf("version"),
    year: parseYear(valueOf("year")),
    mileage: parseMileageKm(valueOf("mileage")),
    fuelType: mapFuel(valueOf("fuel_type")),
    engineCapacity: parseEngineCapacity(valueOf("engine_capacity")),
    powerHp: parsePowerHp(valueOf("engine_power")),
    transmission: mapDrivetrain(valueOf("transmission")),
    gearbox: mapGearbox(valueOf("gearbox")),
    bodyType: mapBodyType(valueOf("body_type")),
    color: valueOf("color"),
    colorType: valueOf("colour_type"),
    doors: toInt(valueOf("door_count")),
    seats: toInt(valueOf("nr_seats")),
    vin: valueOf("vin"),
    hasVin: parseBooleanTakNie(valueOf("has_vin")),
    registration: valueOf("registration"),
    hasRegistration: parseBooleanTakNie(valueOf("has_registration")),
    registered: parseBooleanTakNie(valueOf("registered")),
    firstRegistration: valueOf("first_registration"),
    condition: mapCondition(valueOf("new_used")),
    sellerType,
    sellerName: asString(read("seller-snippet-title")),
    location: locationText ? locationText.split(",")[0]?.trim() : undefined,
    voivodeship: locationText
      ? locationText.split(",").at(-1)?.trim()
      : undefined,
    country: valueOf("country_origin"),
    description,
    images,
    equipment,
    accidentInformation: formatAccidentInformation(noAccident, damaged),
    noAccident,
    damaged,
    originalOwner: parseBooleanTakNie(valueOf("original_owner")),
    serviceHistory: parseBooleanTakNie(valueOf("service_record")),
    co2Emissions: parseNonNegativeNumber(valueOf("co2_emissions")),
    urbanFuelConsumption: parseNonNegativeNumber(valueOf("urban_consumption")),
    extraUrbanFuelConsumption: parseNonNegativeNumber(
      valueOf("extra_urban_consumption"),
    ),
    imported: parseBooleanTakNie(valueOf("is_imported_car")),
    retrievedAt: new Date().toISOString(),
    source: SOURCE,
  };
}

function parseEquipmentHtml(
  $: CheerioAPI,
): Array<{ key: string; label: string; values: string[] }> {
  const groups: Array<{ key: string; label: string; values: string[] }> = [];
  $('[data-testid="content-equipments-section"] button').each((_i, button) => {
    const label = $(button).find("p").first().text().trim();
    if (!label) return;
    const content = $(button).parent().find(".n-accordionitem-content").first();
    const values = content
      .find("p")
      .map((_j, p) => $(p).text().trim())
      .get()
      .filter(Boolean);
    if (values.length === 0) return;
    groups.push({ key: slugify(label), label, values });
  });
  return groups;
}

/** Local post-filtering for filters Otomoto does not expose publicly. */
export interface PostFilterCriteria {
  sellerType?: SellerType;
  query?: string;
  fuelType?: FuelType;
  bodyType?: BodyType;
  transmission?: Drivetrain;
  gearbox?: Gearbox;
  condition?: Condition;
  generation?: string;
}

export function applyPostFilters(
  listings: CarListing[],
  filters: PostFilterCriteria,
): { listings: CarListing[]; removed: number } {
  let result = listings;
  let removed = 0;

  const apply = (predicate: (listing: CarListing) => boolean): void => {
    const before = result.length;
    result = result.filter(predicate);
    removed += before - result.length;
  };

  if (filters.sellerType) {
    apply((l) => l.sellerType === filters.sellerType);
  }
  if (filters.fuelType) {
    apply((l) => l.fuelType === filters.fuelType);
  }
  if (filters.bodyType) {
    apply((l) => l.bodyType === filters.bodyType);
  }
  if (filters.transmission) {
    apply((l) => l.transmission === filters.transmission);
  }
  if (filters.gearbox) {
    apply((l) => l.gearbox === filters.gearbox);
  }
  if (filters.condition) {
    apply((l) => l.condition === filters.condition);
  }
  if (filters.generation) {
    const alternatives = filters.generation
      .split("/")
      .map((label) => slugify(label))
      .filter(Boolean);
    if (alternatives.length > 0) {
      apply((listing) => {
        if (!listing.generation) return false;
        const sourceTokens = new Set(
          slugify(listing.generation).split("-").filter(Boolean),
        );
        return alternatives.some((alternative) => {
          // Keep single-character tokens so bare Roman-numeral labels such as
          // "I" or "V" remain usable; only the source-ID prefix is dropped.
          const requestedTokens = alternative
            .split("-")
            .filter((token) => token.length > 0 && token !== "gen");
          return (
            requestedTokens.length > 0 &&
            requestedTokens.every((token) => sourceTokens.has(token))
          );
        });
      });
    }
  }
  if (filters.query) {
    const needle = filters.query.toLowerCase().trim();
    apply((l) => {
      const haystack = [l.title, l.make, l.model, l.version, l.description]
        .filter((v): v is string => typeof v === "string")
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }

  return { listings: result, removed };
}

/** Throws a helpful error if a URL is not an Otomoto listing URL. */
export function assertListingUrl(url: string): void {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (host !== "otomoto.pl" && !host.endsWith(".otomoto.pl")) {
      throw new InvalidArgumentError("URL is not an Otomoto listing URL.", {
        url,
      });
    }
    if (!parsed.pathname.startsWith(LISTING_URL_PREFIX)) {
      throw new InvalidArgumentError("URL is not an Otomoto listing page.", {
        url,
      });
    }
  } catch (error) {
    if (error instanceof InvalidArgumentError) throw error;
    throw new InvalidArgumentError("URL is not a valid absolute URL.", { url });
  }
}
