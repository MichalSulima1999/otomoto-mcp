import { describe, expect, it } from "vitest";
import { canonicalListingUrl } from "../../src/otomoto/listing-identity.js";

describe("canonicalListingUrl", () => {
  const canonical =
    "https://www.otomoto.pl/osobowe/oferta/toyota-corolla-IDABC123.html";

  it("removes query strings and fragments", () => {
    expect(canonicalListingUrl(`${canonical}?utm_source=search`)).toBe(
      canonical,
    );
    expect(canonicalListingUrl(`${canonical}#gallery`)).toBe(canonical);
    expect(canonicalListingUrl(`${canonical}?a=1#gallery`)).toBe(canonical);
  });

  it("normalises host case, default ports and dot segments", () => {
    expect(
      canonicalListingUrl(
        "https://WWW.OTOMOTO.PL:443/osobowe/./oferta/toyota-corolla-IDABC123.html?x=1",
      ),
    ).toBe(canonical);
  });

  it("trims invalid values as a safe fallback", () => {
    expect(canonicalListingUrl("  not a url  ")).toBe("not a url");
  });
});
