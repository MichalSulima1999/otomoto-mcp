import { describe, expect, it } from "vitest";
import {
  decodeEntities,
  humanizeSlug,
  parseBooleanTakNie,
  parseEngineCapacity,
  parseMileageKm,
  parseNonNegativeNumber,
  parsePowerHp,
  parsePrice,
  parseYear,
  slugify,
  stripHtml,
  toNumber,
} from "../../src/utils/normalize.js";

describe("toNumber", () => {
  it("parses plain numbers", () => {
    expect(toNumber("123")).toBe(123);
    expect(toNumber("0")).toBe(0);
    expect(toNumber(-5)).toBe(-5);
  });

  it("handles Polish thousand separators (spaces and non-breaking spaces)", () => {
    expect(toNumber("1 998")).toBe(1998);
    expect(toNumber("64\u00a0846")).toBe(64846);
    expect(toNumber("1\u202f234\u202f567")).toBe(1234567);
  });

  it("treats a dot followed by three digits as a thousands separator", () => {
    expect(toNumber("1.998")).toBe(1998);
    expect(toNumber("12.500")).toBe(12500);
  });

  it("keeps decimals when a comma has one or two trailing digits", () => {
    expect(toNumber("6,5")).toBe(6.5);
    expect(toNumber("7.5")).toBe(7.5);
  });

  it("removes units and currency", () => {
    expect(toNumber("92 000 km")).toBe(92000);
    expect(toNumber("1 998 cm3")).toBe(1998);
    expect(toNumber("184 KM")).toBe(184);
    expect(toNumber("69 500 PLN")).toBe(69500);
    expect(toNumber("69 500 zł")).toBe(69500);
  });

  it("returns undefined for missing or non-numeric input", () => {
    expect(toNumber(undefined)).toBeUndefined();
    expect(toNumber(null)).toBeUndefined();
    expect(toNumber("")).toBeUndefined();
    expect(toNumber("   ")).toBeUndefined();
    expect(toNumber("brak")).toBeUndefined();
    expect(toNumber("Cena do negocjacji")).toBeUndefined();
    expect(toNumber(Number.NaN)).toBeUndefined();
    expect(toNumber(Number.POSITIVE_INFINITY)).toBeUndefined();
  });

  it("distinguishes zero from missing", () => {
    expect(toNumber("0")).toBe(0);
    expect(toNumber("")).toBeUndefined();
  });
});

describe("parseMileageKm", () => {
  it("parses mileage", () => {
    expect(parseMileageKm("45 000 km")).toBe(45000);
    expect(parseMileageKm(1234)).toBe(1234);
  });
  it("rejects negative mileage", () => {
    expect(parseMileageKm("-10")).toBeUndefined();
  });
});

describe("parseEngineCapacity", () => {
  it("parses capacity", () => {
    expect(parseEngineCapacity("1 798 cm3")).toBe(1798);
    expect(parseEngineCapacity("1998 cm3")).toBe(1998);
  });
  it("rejects zero and negative", () => {
    expect(parseEngineCapacity("0")).toBeUndefined();
    expect(parseEngineCapacity("-1")).toBeUndefined();
  });
});

describe("parsePowerHp", () => {
  it("parses power", () => {
    expect(parsePowerHp("122 KM")).toBe(122);
    expect(parsePowerHp("190")).toBe(190);
  });
  it("rejects zero", () => {
    expect(parsePowerHp("0 KM")).toBeUndefined();
  });
});

describe("parsePrice", () => {
  it("parses formatted prices", () => {
    expect(parsePrice("69 500 PLN")).toBe(69500);
    expect(parsePrice("1 229 000")).toBe(1229000);
    expect(parsePrice(500)).toBe(500);
  });
  it("rejects negative prices", () => {
    expect(parsePrice("-1")).toBeUndefined();
  });
  it("returns undefined for non-prices", () => {
    expect(parsePrice("Cena do negocjacji")).toBeUndefined();
    expect(parsePrice("")).toBeUndefined();
  });
});

describe("parseNonNegativeNumber", () => {
  it("parses CO2 and consumption strings", () => {
    expect(parseNonNegativeNumber("139 g/km")).toBe(139);
    expect(parseNonNegativeNumber("6.3 l/100km")).toBe(6.3);
    expect(parseNonNegativeNumber("0")).toBe(0);
  });
  it("rejects negative and invalid values", () => {
    expect(parseNonNegativeNumber("-1")).toBeUndefined();
    expect(parseNonNegativeNumber("brak")).toBeUndefined();
  });
});

describe("parseYear", () => {
  it("accepts plausible years", () => {
    expect(parseYear("2019")).toBe(2019);
    expect(parseYear("1998")).toBe(1998);
  });
  it("rejects implausible years", () => {
    expect(parseYear("1899")).toBeUndefined();
    expect(parseYear("3000")).toBeUndefined();
    expect(parseYear("")).toBeUndefined();
  });
});

describe("parseBooleanTakNie", () => {
  it("parses Polish Tak/Nie", () => {
    expect(parseBooleanTakNie("Tak")).toBe(true);
    expect(parseBooleanTakNie("Nie")).toBe(false);
  });
  it("parses booleans", () => {
    expect(parseBooleanTakNie(true)).toBe(true);
    expect(parseBooleanTakNie(false)).toBe(false);
  });
  it("returns undefined for unknown", () => {
    expect(parseBooleanTakNie("maybe")).toBeUndefined();
    expect(parseBooleanTakNie("unknown")).toBeUndefined();
    expect(parseBooleanTakNie(undefined)).toBeUndefined();
  });
});

describe("stripHtml", () => {
  it("removes tags and decodes entities", () => {
    expect(stripHtml("<p>Cześć &amp; cześć</p>")).toBe("Cześć & cześć");
  });
  it("converts block elements to newlines", () => {
    expect(stripHtml("<p>One</p><p>Two</p>")).toBe("One\nTwo");
  });
  it("returns undefined for empty", () => {
    expect(stripHtml("<p></p>")).toBeUndefined();
    expect(stripHtml(undefined)).toBeUndefined();
  });
});

describe("decodeEntities", () => {
  it("decodes numeric and named entities", () => {
    expect(decodeEntities("&#263;")).toBe("ć");
    expect(decodeEntities("&#x107;")).toBe("ć");
    expect(decodeEntities("&amp;&lt;&gt;")).toBe("&<>");
  });
});

describe("slugify / humanizeSlug", () => {
  it("slugifies Polish characters", () => {
    expect(slugify("Mazowieckie")).toBe("mazowieckie");
    expect(slugify("Łódź")).toBe("lodz");
    expect(slugify("Seria 3")).toBe("seria-3");
  });
  it("humanizes slugs", () => {
    expect(humanizeSlug("bmw-seria-3")).toBe("Bmw Seria 3");
    expect(humanizeSlug("fiat_500")).toBe("Fiat 500");
  });
});
