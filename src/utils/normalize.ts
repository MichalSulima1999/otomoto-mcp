/**
 * Value normalisers.
 *
 * Otomoto uses Polish number formatting (non-breaking spaces, spaces as thousand
 * separators, commas as decimal separators). These helpers turn human strings into
 * numbers while preserving the "missing" distinction: unparseable input -> undefined.
 */

const NBSP = /[\u00a0\u202f\u2009\u2007\u2060]/g;

export function toNumber(value: unknown): number | undefined {
  if (typeof value === "number")
    return Number.isFinite(value) ? value : undefined;
  if (typeof value !== "string") return undefined;
  let text = value.replace(NBSP, " ").trim();
  if (text === "") return undefined;

  // Remove unit-like suffixes commonly appended to values.
  text = text
    .replace(/\s*(km|cm3|cm³|hp|km\/h|kg|g|l\/100km|%)\b.*$/i, "")
    .trim();
  // Remove currency symbols and codes.
  text = text.replace(/(pln|eur|usd|gbp|chf|czk|zł|€|\$|£)/gi, "").trim();

  // Decimal comma -> dot, but only when it is not a thousands separator.
  if (text.includes(",")) {
    if (/,\d{1,2}$/.test(text) && !/\d,\d{3}$/.test(text)) {
      text = text.replace(/\./g, "").replace(",", ".");
    } else {
      text = text.replace(/,/g, "");
    }
  } else if (/\d\.\d{3}$/.test(text) && !/\d\.\d{1,2}$/.test(text)) {
    // "1.998" -> 1998 (Polish thousands), keep "1.99" as 1.99.
    text = text.replace(/\./g, "");
  }

  text = text.replace(/\s+/g, "");
  if (!/^[-+]?\d+(\.\d+)?$/.test(text)) return undefined;

  const n = Number(text);
  return Number.isFinite(n) ? n : undefined;
}

export function toInt(value: unknown): number | undefined {
  const n = toNumber(value);
  if (n === undefined) return undefined;
  return Math.trunc(n);
}

export function parseMileageKm(value: unknown): number | undefined {
  const n = toInt(value);
  if (n === undefined) return undefined;
  return n >= 0 ? n : undefined;
}

export function parseEngineCapacity(value: unknown): number | undefined {
  const n = toInt(value);
  if (n === undefined || n <= 0) return undefined;
  return n;
}

export function parsePowerHp(value: unknown): number | undefined {
  const n = toInt(value);
  if (n === undefined || n <= 0) return undefined;
  return n;
}

export function parseYear(value: unknown): number | undefined {
  const n = toInt(value);
  if (n === undefined) return undefined;
  if (n < 1900 || n > 2200) return undefined;
  return n;
}

export function parsePrice(value: unknown): number | undefined {
  const n = toNumber(value);
  if (n === undefined || n < 0) return undefined;
  return n;
}

/** Parses a non-negative measurement such as CO2 g/km or l/100 km. */
export function parseNonNegativeNumber(value: unknown): number | undefined {
  const n = toNumber(value);
  if (n === undefined || n < 0) return undefined;
  return n;
}

export function parseCurrency(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const upper = value.trim().toUpperCase();
  return upper.length === 3 ? upper : undefined;
}

export function parseBooleanTakNie(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value;
  if (typeof value !== "string") return undefined;
  const v = value.trim().toLowerCase();
  if (["tak", "true", "yes", "1", "present", "available"].includes(v))
    return true;
  if (["nie", "false", "no", "0", "brak"].includes(v)) return false;
  return undefined;
}

/** Strips HTML tags and decodes the handful of entities Otomoto emits. */
export function stripHtml(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const withoutTags = value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  const decoded = decodeEntities(withoutTags);
  const collapsed = decoded
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return collapsed === "" ? undefined : collapsed;
}

export function decodeEntities(value: string): string {
  const named: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " ",
    ndash: "–",
    mdash: "—",
    oacute: "ó",
    aacute: "ą",
    eacute: "ę",
    lstroke: "ł",
    nacute: "ń",
    sacute: "ś",
    zacute: "ź",
    zdot: "ż",
    cacute: "ć",
    race: "ř",
    szlig: "ß",
    uuml: "ü",
    ouml: "ö",
    auml: "ä",
    deg: "°",
  };
  return value.replace(
    /&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g,
    (match, entity: string) => {
      if (entity.startsWith("#x") || entity.startsWith("#X")) {
        const code = Number.parseInt(entity.slice(2), 16);
        return Number.isFinite(code) ? String.fromCodePoint(code) : match;
      }
      if (entity.startsWith("#")) {
        const code = Number.parseInt(entity.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : match;
      }
      return named[entity] ?? match;
    },
  );
}

/** Normalises a make/model slug ("bmw-seria_3") into a human label. */
export function humanizeSlug(slug: string): string {
  return slug
    .replace(/_/g, " ")
    .replace(/-/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((word) =>
      word.length <= 2
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(" ");
}

export function slugify(value: string): string {
  const map: Record<string, string> = {
    ą: "a",
    ć: "c",
    ę: "e",
    ł: "l",
    ń: "n",
    ó: "o",
    ś: "s",
    ź: "z",
    ż: "z",
    Ą: "a",
    Ć: "c",
    Ę: "e",
    Ł: "l",
    Ń: "n",
    Ó: "o",
    Ś: "s",
    Ź: "z",
    Ż: "z",
  };
  return value
    .split("")
    .map((ch) => map[ch] ?? ch)
    .join("")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
