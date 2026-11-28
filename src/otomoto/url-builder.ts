/**
 * Builds public Otomoto search URLs from normalised filters.
 *
 * Otomoto encodes make/model/version/region/city as ordered path segments and
 * numeric/enum filters as `search[...]` query parameters. This module is the single
 * place where that knowledge lives.
 */

import type { PostFilter, SearchFilters } from "./types.js";
import { OTOMOTO_SOURCE_PAGE_SIZE } from "./types.js";
import { InvalidArgumentError } from "../errors/application-errors.js";
import { slugify } from "../utils/normalize.js";
import { canonicalListingUrl } from "./listing-identity.js";

export interface BuiltSearchUrl {
  url: string;
  applied: Array<{ name: string; value: string }>;
  postFiltered: PostFilter[];
  /** Source page represented by this URL, when built for virtual pagination. */
  sourcePage?: number;
}

export interface UrlBuilderOptions {
  baseUrl: string;
}

const SORT_TO_ORDER: Record<string, string> = {
  "relevance:asc": "relevance_web",
  "relevance:desc": "relevance_web",
  "newest:desc": "created_at_first:desc",
  "newest:asc": "created_at_first:asc",
  "featured:desc": "created_at:desc",
  "featured:asc": "created_at:asc",
  "price:asc": "filter_float_price:asc",
  "price:desc": "filter_float_price:desc",
  "mileage:asc": "filter_float_mileage:asc",
  "mileage:desc": "filter_float_mileage:desc",
  "power:asc": "filter_float_engine_power:asc",
  "power:desc": "filter_float_engine_power:desc",
};

/**
 * Public Otomoto enum values differ from the friendly model enums. These maps
 * are deliberately explicit; unknown values are reported as local post-filters
 * rather than silently sent as invalid query parameters.
 */
const FUEL_TO_SOURCE: Partial<
  Record<NonNullable<SearchFilters["fuelType"]>, string>
> = {
  petrol: "petrol",
  diesel: "diesel",
  lpg: "petrol-lpg",
  cng: "petrol-cng",
  electric: "electric",
  hybrid: "hybrid",
  "plugin-hybrid": "plugin-hybrid",
  hydrogen: "hidrogen",
};

const BODY_TO_SOURCE: Partial<
  Record<NonNullable<SearchFilters["bodyType"]>, string>
> = {
  sedan: "sedan",
  hatchback: "compact",
  kombi: "combi",
  suv: "suv",
  minivan: "minivan",
  coupe: "coupe",
  cabriolet: "cabrio",
};

/**
 * Otomoto generation IDs use the `gen-...` form (for example `gen-g20-2019`).
 * Human labels can look slug-like too, so only this explicit source-ID form is
 * sent as an exact generation enum.
 */
const SOURCE_GENERATION_ID = /^gen-[a-z0-9]+(?:-[a-z0-9]+)*$/;

const TRANSMISSION_TO_SOURCE: Partial<
  Record<NonNullable<SearchFilters["transmission"]>, readonly string[]>
> = {
  fwd: ["front-wheel"],
  rwd: ["rear-wheel"],
  awd: ["all-wheel-permanent"],
  "four-wheel-drive": [
    "all-wheel-auto",
    "all-wheel-lock",
    "all-wheel-permanent",
  ],
};

const GEARBOX_TO_SOURCE: Partial<
  Record<NonNullable<SearchFilters["gearbox"]>, string>
> = {
  manual: "manual",
  automatic: "automatic",
};

/**
 * Some city names use a source-specific canonical path segment. Lublin is
 * published as `miasto_lublin`; using plain `lublin` silently broadens the
 * search to the whole country.
 */
const CITY_PATH_OVERRIDES: Record<string, string> = {
  lublin: "miasto_lublin",
};

function friendlyCitySlug(value: string): string {
  if (!value) return "";
  return CITY_PATH_OVERRIDES[value] ?? value;
}

function exactCitySlug(value: string): string {
  const slug = value.trim().toLowerCase();
  if (!/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(slug)) {
    throw new InvalidArgumentError(
      "citySlug must be a lowercase Otomoto path segment such as miasto_lublin.",
      { citySlug: value },
    );
  }
  return slug;
}

const COUNTRY_TO_SOURCE: Record<string, string> = {
  // Polish names / source IDs
  polska: "pl",
  poland: "pl",
  pl: "pl",
  niemcy: "d",
  germany: "d",
  de: "d",
  d: "d",
  czechy: "cz",
  czechia: "cz",
  "czech-republic": "cz",
  cz: "cz",
  slowacja: "sk",
  slovakia: "sk",
  "slovak-republic": "sk",
  sk: "sk",
  ukraina: "ua",
  ukraine: "ua",
  ua: "ua",
  bialorus: "by",
  belarus: "by",
  by: "by",
  litwa: "lt",
  lithuania: "lt",
  lt: "lt",
  lotwa: "lv",
  latvia: "lv",
  lv: "lv",
  estonia: "est",
  est: "est",
  rosja: "ru",
  russia: "ru",
  ru: "ru",
  szwecja: "s",
  sweden: "s",
  s: "s",
  norwegia: "n",
  norway: "n",
  n: "n",
  dania: "dk",
  denmark: "dk",
  dk: "dk",
  finlandia: "fi",
  finland: "fi",
  fi: "fi",
  islandia: "is",
  iceland: "is",
  is: "is",
  irlandia: "irl",
  ireland: "irl",
  irl: "irl",
  "wielka-brytania": "gb",
  "united-kingdom": "gb",
  uk: "gb",
  gb: "gb",
  francja: "f",
  france: "f",
  f: "f",
  hiszpania: "e",
  spain: "e",
  e: "e",
  wlochy: "i",
  italy: "i",
  i: "i",
  holandia: "nl",
  holland: "nl",
  netherlands: "nl",
  nl: "nl",
  belgia: "b",
  belgium: "b",
  b: "b",
  luksemburg: "l",
  luxembourg: "l",
  l: "l",
  szwajcaria: "ch",
  switzerland: "ch",
  ch: "ch",
  austria: "a",
  a: "a",
  monako: "mc",
  monaco: "mc",
  mc: "mc",
  liechtenstein: "li",
  li: "li",
  kanada: "cdn",
  canada: "cdn",
  cdn: "cdn",
  "stany-zjednoczone": "usa",
  "united-states": "usa",
  "united-states-of-america": "usa",
  usa: "usa",
  us: "usa",
  japonia: "jp",
  japan: "jp",
  jp: "jp",
  chiny: "cn",
  china: "cn",
  cn: "cn",
  korea: "kr",
  "south-korea": "kr",
  kr: "kr",
  turcja: "tr",
  turkey: "tr",
  tr: "tr",
  wegry: "hu",
  hungary: "hu",
  hu: "hu",
  rumunia: "ro",
  romania: "ro",
  ro: "ro",
  bulgaria: "bg",
  bg: "bg",
  chorwacja: "hr",
  croatia: "hr",
  hr: "hr",
  slowenia: "si",
  slovenia: "si",
  si: "si",
  grecja: "gr",
  greece: "gr",
  gr: "gr",
  inny: "others",
  other: "others",
  others: "others",
};

export class UrlBuilder {
  private readonly baseUrl: string;

  constructor(options: UrlBuilderOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
  }

  build(filters: SearchFilters): BuiltSearchUrl {
    const segments: string[] = ["osobowe"];
    const applied: Array<{ name: string; value: string }> = [];
    const postFiltered: PostFilter[] = [];
    let sourceGeneration: string | undefined;

    const hasCity = Boolean(filters.citySlug || filters.city);
    if (filters.radiusKm !== undefined && !hasCity) {
      throw new InvalidArgumentError("radiusKm requires city or citySlug.", {
        radiusKm: filters.radiusKm,
      });
    }
    if (
      filters.radiusKm !== undefined &&
      (!Number.isInteger(filters.radiusKm) ||
        filters.radiusKm < 1 ||
        filters.radiusKm > 300)
    ) {
      throw new InvalidArgumentError(
        "radiusKm must be an integer between 1 and 300.",
        { radiusKm: filters.radiusKm },
      );
    }
    if (hasCity && filters.voivodeship) {
      throw new InvalidArgumentError(
        "Use either city/citySlug or voivodeship, not both.",
        {
          city: filters.city,
          citySlug: filters.citySlug,
          voivodeship: filters.voivodeship,
        },
      );
    }

    const make = filters.make ? slugify(filters.make) : "";
    if (filters.make && make) {
      segments.push(make);
      applied.push({ name: "make", value: filters.make });
    }
    const model = filters.model ? slugify(filters.model) : "";
    if (filters.model && model) {
      segments.push(model);
      applied.push({ name: "model", value: filters.model });
    }
    if (filters.generation) {
      // Generation IDs are scoped to a make/model pair. Only Otomoto's explicit
      // `gen-...` source-ID form is exact; labels are matched locally instead
      // of being sent as if they were verified source enum values.
      if (!make || !model) {
        throw new InvalidArgumentError(
          "Generation requires both make and model.",
          {
            generation: filters.generation,
            make: filters.make,
            model: filters.model,
          },
        );
      }
      if (SOURCE_GENERATION_ID.test(filters.generation)) {
        sourceGeneration = filters.generation;
        applied.push({ name: "generation", value: filters.generation });
      } else {
        postFiltered.push({
          name: "generation",
          value: filters.generation,
          note: "Human-readable generation label; it was not sent as an exact Otomoto generation enum and is matched locally against source-reported generation values.",
        });
      }
    }

    const params = new URLSearchParams();
    const push = (key: string, value: string): void =>
      params.append(key, value);

    if (filters.priceMin !== undefined) {
      push("search[filter_float_price:from]", String(filters.priceMin));
      applied.push({ name: "priceMin", value: String(filters.priceMin) });
    }
    if (filters.priceMax !== undefined) {
      push("search[filter_float_price:to]", String(filters.priceMax));
      applied.push({ name: "priceMax", value: String(filters.priceMax) });
    }
    if (filters.yearMin !== undefined) {
      push("search[filter_float_year:from]", String(filters.yearMin));
      applied.push({ name: "yearMin", value: String(filters.yearMin) });
    }
    if (filters.yearMax !== undefined) {
      push("search[filter_float_year:to]", String(filters.yearMax));
      applied.push({ name: "yearMax", value: String(filters.yearMax) });
    }
    if (filters.mileageMax !== undefined) {
      push("search[filter_float_mileage:to]", String(filters.mileageMax));
      applied.push({ name: "mileageMax", value: String(filters.mileageMax) });
    }
    if (filters.fuelType) {
      const source = FUEL_TO_SOURCE[filters.fuelType];
      if (source) {
        push("search[filter_enum_fuel_type]", source);
        applied.push({ name: "fuelType", value: filters.fuelType });
      } else {
        postFiltered.push({
          name: "fuelType",
          value: filters.fuelType,
          note: "Otomoto has no public enum value for this fuel type; filtered locally.",
        });
      }
    }
    if (filters.bodyType) {
      const source = BODY_TO_SOURCE[filters.bodyType];
      if (source) {
        push("search[filter_enum_body_type]", source);
        applied.push({ name: "bodyType", value: filters.bodyType });
      } else {
        postFiltered.push({
          name: "bodyType",
          value: filters.bodyType,
          note: "Otomoto has no exact public body-type enum for this value; filtered locally against source-reported body types.",
        });
      }
    }
    if (filters.transmission) {
      const sources = TRANSMISSION_TO_SOURCE[filters.transmission];
      if (sources) {
        for (const source of sources)
          push("search[filter_enum_transmission]", source);
        applied.push({ name: "transmission", value: filters.transmission });
      } else {
        postFiltered.push({
          name: "transmission",
          value: filters.transmission,
          note: "Otomoto has no public enum value for this drivetrain; filtered locally.",
        });
      }
    }
    if (filters.gearbox) {
      const source = GEARBOX_TO_SOURCE[filters.gearbox];
      if (source) {
        push("search[filter_enum_gearbox]", source);
        applied.push({ name: "gearbox", value: filters.gearbox });
      } else {
        postFiltered.push({
          name: "gearbox",
          value: filters.gearbox,
          note: "Otomoto has no public enum value for this gearbox; filtered locally.",
        });
      }
    }
    if (filters.condition) {
      push("search[new_used]", filters.condition);
      applied.push({ name: "condition", value: filters.condition });
    }
    if (filters.powerMin !== undefined) {
      push("search[filter_float_engine_power:from]", String(filters.powerMin));
      applied.push({ name: "powerMin", value: String(filters.powerMin) });
    }
    if (filters.powerMax !== undefined) {
      push("search[filter_float_engine_power:to]", String(filters.powerMax));
      applied.push({ name: "powerMax", value: String(filters.powerMax) });
    }
    if (filters.engineCapacityMin !== undefined) {
      push(
        "search[filter_float_engine_capacity:from]",
        String(filters.engineCapacityMin),
      );
      applied.push({
        name: "engineCapacityMin",
        value: String(filters.engineCapacityMin),
      });
    }
    if (filters.engineCapacityMax !== undefined) {
      push(
        "search[filter_float_engine_capacity:to]",
        String(filters.engineCapacityMax),
      );
      applied.push({
        name: "engineCapacityMax",
        value: String(filters.engineCapacityMax),
      });
    }
    if (sourceGeneration) {
      push("search[filter_enum_generation]", sourceGeneration);
    }
    if (filters.country) {
      const lookup = slugify(filters.country);
      const source = COUNTRY_TO_SOURCE[lookup];
      if (!source) {
        throw new InvalidArgumentError(
          `Unsupported country of origin "${filters.country}". Use a Polish or English country name, a source ID (e.g. pl, d, usa) or ISO-like code.`,
          { country: filters.country },
        );
      }
      push("search[filter_enum_country_origin]", source);
      applied.push({ name: "country", value: filters.country });
    }

    // Location: Otomoto uses a canonical city or voivodeship path segment.
    // A city must be a path segment for `search[dist]` (radius) to be honoured.
    if (filters.voivodeship) {
      const region = slugify(filters.voivodeship);
      if (region) {
        segments.push(region);
        applied.push({ name: "voivodeship", value: filters.voivodeship });
      }
    }
    if (filters.citySlug || filters.city) {
      const city = filters.citySlug
        ? exactCitySlug(filters.citySlug)
        : friendlyCitySlug(slugify(filters.city ?? ""));
      if (city) {
        segments.push(city);
        applied.push({
          name: filters.citySlug ? "citySlug" : "city",
          value: filters.citySlug ?? filters.city ?? city,
        });
      }
    }
    if (filters.radiusKm !== undefined) {
      push("search[dist]", String(filters.radiusKm));
      applied.push({ name: "radiusKm", value: String(filters.radiusKm) });
    }

    const sortKey = filters.sortBy
      ? `${filters.sortBy}:${filters.sortOrder ?? "desc"}`
      : undefined;
    const order = sortKey ? SORT_TO_ORDER[sortKey] : undefined;
    if (order) {
      push("search[order]", order);
      applied.push({
        name: "sortBy",
        value: `${filters.sortBy}:${filters.sortOrder ?? "desc"}`,
      });
    }

    const requestedSourcePage = filters.sourcePage ?? filters.page;
    const page =
      requestedSourcePage && requestedSourcePage > 1
        ? Math.trunc(requestedSourcePage)
        : undefined;
    if (page !== undefined) push("page", String(page));

    // `sellerType` and free-text `query` have no verified public parameter -> local post-filter.
    if (filters.sellerType) {
      postFiltered.push({
        name: "sellerType",
        value: filters.sellerType,
        note: "Otomoto exposes no public seller-type query parameter; filtered locally on fetched results.",
      });
    }
    if (filters.query) {
      postFiltered.push({
        name: "query",
        value: filters.query,
        note: "Free-text query is matched locally against title, make, model, version and description; Otomoto has no public q parameter.",
      });
    }
    const query = params.toString();
    const url = `${this.baseUrl}/${segments.join("/")}${query ? `?${query}` : ""}`;
    return { url, applied, postFiltered };
  }

  /**
   * Builds the source-page URLs needed to satisfy a virtual API page. The
   * public `page`/`pageSize` pair is virtual; Otomoto itself always exposes
   * 32-row source pages.
   */
  buildVirtualUrls(filters: SearchFilters): BuiltSearchUrl[] {
    const page = Math.max(1, Math.trunc(filters.page ?? 1));
    const pageSize = Math.max(
      1,
      Math.min(Math.trunc(filters.pageSize ?? 20), 50),
    );
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    const firstSourcePage = Math.floor(start / OTOMOTO_SOURCE_PAGE_SIZE) + 1;
    const lastSourcePage = Math.floor((end - 1) / OTOMOTO_SOURCE_PAGE_SIZE) + 1;

    const urls: BuiltSearchUrl[] = [];
    for (
      let sourcePage = firstSourcePage;
      sourcePage <= lastSourcePage;
      sourcePage += 1
    ) {
      const built = this.build({
        ...filters,
        page: undefined,
        sourcePage,
      });
      urls.push({ ...built, sourcePage });
    }
    return urls;
  }

  /** Validates and canonicalises an Otomoto listing URL. */
  isListingUrl(value: string): boolean {
    try {
      const parsed = new URL(value);
      const host = parsed.hostname.toLowerCase();
      const isOtomoto = host === "otomoto.pl" || host.endsWith(".otomoto.pl");
      if (!isOtomoto) return false;
      return /^\/osobowe\/oferta\/[a-z0-9-]+\.html$/i.test(parsed.pathname);
    } catch {
      return false;
    }
  }

  canonicalizeListingUrl(value: string): string {
    return canonicalListingUrl(value);
  }
}
