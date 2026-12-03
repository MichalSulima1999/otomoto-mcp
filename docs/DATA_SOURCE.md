# Otomoto Data Source Research

Research date: 2026-11-20 (filter enums rechecked 2026-11-21; city/radius rechecked 2026-11-26)
Target: `https://www.otomoto.pl` (OLX Group / Otomoto.pl, Poland's largest car marketplace)

## 1. Access policy

### robots.txt (`https://www.otomoto.pl/robots.txt`)

```
User-agent: *
Disallow: /adminpanel/
Disallow: /authentication*
Disallow: /catalog/*/*/
Disallow: */rss/
Disallow: /account/
...
Disallow: /ajax/
Disallow: /api/
Allow: /
Content-Signal: ai-train=yes, search=yes, ai-input=yes
```

Relevant conclusions:

- The public search and listing pages (`/osobowe/...`, `/osobowe/oferta/...`) are **not disallowed**.
- `/api/`, `/ajax/` and `/i2/` are disallowed, so internal JSON endpoints are **not** used.
- `Content-Signal: ai-train=yes, search=yes, ai-input=yes` explicitly permits search/automated reading.
- No CAPTCHA, login or cookie wall is required for the public search and listing pages.
- The site loads DataDome (`ddjskey`) and New Relic scripts, but public pages return full
  server-rendered HTML to a plain `fetch` with a normal browser User-Agent. No anti-bot
  evasion is performed or required.

### Rate limiting

No `RateLimit-*` headers were observed. The project therefore applies a conservative
self-imposed policy (default: 1 concurrent request, 2 s minimum spacing, and a bounded
internal retry count). The HTTP client retries network-layer failures, request timeouts,
`429`, and transient server statuses with exponential backoff. When the source supplies
`Retry-After`, the server honours it with a 30-second cap per delay. Immediate access
blocks such as `401`/`403`/`407` and challenge pages are not retried; a `429` that
exhausts its retry budget is reported as a block. The server does not rotate anything or
attempt to bypass blocks.

## 2. Search URL structure (verified live)

Category root:

```
https://www.otomoto.pl/osobowe
```

Path segments are **ordered and hierarchical** and act as filters:

```
/osobowe
/osobowe/<make>                       e.g. /osobowe/bmw
/osobowe/<make>/<model>               e.g. /osobowe/bmw/seria-3
/osobowe/<make>/<model>/<version>     e.g. .../ver-320i-xdrive-m-sport
/osobowe/<region>                     e.g. /osobowe/mazowieckie
/osobowe/<city>                       e.g. /osobowe/warszawa
/osobowe/<make>/<region>              e.g. /osobowe/bmw/mazowieckie
/osobowe/<make>/<model>/<region>
```

Verified examples (HTTP 200, `h1` reflects the applied filters):

| URL                                                                | h1                                                |
| ------------------------------------------------------------------ | ------------------------------------------------- |
| `/osobowe`                                                         | `Samochody Osobowe`                               |
| `/osobowe/bmw`                                                     | `BMW - Samochody Osobowe`                         |
| `/osobowe/bmw/seria-3`                                             | `BMW Seria 3 - Samochody Osobowe`                 |
| `/osobowe/bmw/seria-3?search[filter_enum_generation]=gen-g20-2019` | `BMW Seria 3 G20/G21 (2019-) - Samochody Osobowe` |
| `/osobowe/mazowieckie`                                             | `Mazowieckie - Samochody Osobowe`                 |
| `/osobowe/bmw/mazowieckie`                                         | `BMW Mazowieckie - Samochody Osobowe`             |
| `/osobowe/bmw/warszawa`                                            | `BMW Warszawa - Samochody Osobowe`                |
| `/osobowe/mazda/mx-5/miasto_lublin`                                | `Mazda MX-5 Lublin - Samochody Osobowe`           |

Otomoto source pagination is the standard query parameter `?page=N` with 32 results per
source page. The MCP `page`/`pageSize` pair is virtual: the server maps the requested
window to the necessary source pages and slices each source page exactly once. This avoids
the double-offset bug that would otherwise skip rows or return an empty high page.

City paths are canonical and may not look like a plain slug. In particular, Lublin is
published as `miasto_lublin`. `/osobowe/lublin` was verified to broaden to a nationwide
result and did not populate `appliedLocation`; it must not be used.

A city radius is applied with `search[dist]=N`. Verified example:

```
https://www.otomoto.pl/osobowe/mazda/mx-5/miasto_lublin?search[filter_float_price:to]=30000&search[dist]=100
```

The source payload confirmed `city_id=10119`, `dist=100` and an applied city of Lublin.
Radius searches require a city path; a voivodeship-only path applies the region and not
the requested radius.

### Query parameters (verified)

The `search[...]` namespace mirrors the filter component IDs exposed by the page's own
filter schema (`urqlState.filters.components`). Verified working:

| Filter            | Query parameter                                                    | Example                                                                                           |
| ----------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Price range       | `search[filter_float_price:from]`, `search[filter_float_price:to]` | `50000` / `120000`                                                                                |
| Year range        | `search[filter_float_year:from]`, `search[filter_float_year:to]`   | `2015` / `2020`                                                                                   |
| Mileage           | `search[filter_float_mileage:to]` (also `:from`)                   | `150000`                                                                                          |
| Fuel              | `search[filter_enum_fuel_type]`                                    | `petrol`, `petrol-lpg`, `petrol-cng`, `diesel`, `electric`, `hybrid`, `plugin-hybrid`, `hidrogen` |
| Body type         | `search[filter_enum_body_type]`                                    | `sedan`, `combi`, `suv`, `minivan`, `coupe`, `cabrio`, `compact`, `mini`, `city-car`              |
| Gearbox           | `search[filter_enum_gearbox]`                                      | `automatic`, `manual`                                                                             |
| Engine power      | `search[filter_float_engine_power:from]` / `:to`                   | `140`                                                                                             |
| Engine capacity   | `search[filter_float_engine_capacity:from]` / `:to`                | `1500`                                                                                            |
| Generation        | `search[filter_enum_generation]`                                   | `gen-g20-2019`                                                                                    |
| Country of origin | `search[filter_enum_country_origin]`                               | source IDs such as `pl`, `d`, `usa`, `gb`, `nl`                                                   |
| Drivetrain        | `search[filter_enum_transmission]`                                 | `front-wheel`, `rear-wheel`, `all-wheel-auto`, `all-wheel-lock`, `all-wheel-permanent`            |
| Condition         | `search[new_used]`                                                 | `used`, `new`                                                                                     |
| Verified cars     | `search[filter_string_vehicle_verification_status]`                | `1`                                                                                               |
| City radius       | `search[dist]`                                                     | `100`                                                                                             |

The MCP layer accepts friendly values (`petrol`, `kombi`, `Polska`, `awd`, ...) and maps
verified equivalents to the source IDs above. `four-wheel-drive` is sent as all three
`all-wheel-*` values because Otomoto exposes no single combined enum. `lpg` maps to
`petrol-lpg` and `cng` to `petrol-cng`. Values without a verified exact source equivalent
are applied locally and reported as post-filters; an unknown country name is rejected
rather than silently converted to an invalid slug.

The body enum has no exact `crossover` or `mpv` member. The MCP layer therefore does not
silently send `crossover` as `suv` or `mpv` as `minivan`; both are reported as local
post-filters instead. Likewise, only explicit lowercase `gen-...` generation source IDs
(for example `gen-g20-2019`) are sent through `search[filter_enum_generation]`. Other
generation strings are treated as human labels and matched locally against
source-reported generation values. Generation filters always require both make and
model. Local label matching is conservative and token-based: `F30` matches `F30` and
`F30/F31 (2012-2020)` but not `F300`, and `/` separates explicit alternatives
(`F30/F31` matches either reported generation). Single-character labels such as bare
Roman numerals (`I`, `V`) are matched as tokens too.

Sorting uses `search[order]` with the page's own option IDs (verified):

| `search[order]`                           | Meaning                    |
| ----------------------------------------- | -------------------------- |
| `relevance_web`                           | Selected for you (default) |
| `created_at:desc`                         | Featured                   |
| `created_at_first:desc`                   | Newest                     |
| `filter_float_price:asc`                  | Price: lowest first        |
| `filter_float_price:desc`                 | Price: highest first       |
| `filter_float_mileage:asc`                | Lowest mileage             |
| `filter_float_mileage:desc`               | Highest mileage            |
| `filter_float_engine_power:asc` / `:desc` | Lowest / highest power     |

### Filters with no reliable public query parameter

`sellerType` (private vs. business) has **no verified query parameter** — every candidate
(`filter_enum_seller_type`, `private_business`, `filter_enum_private_business`, ...) left the
result count unchanged (20 738 for `/osobowe/bmw`). It is therefore applied as a
**local post-filter** on the parsed results and reported as such.

A free-text `q` parameter also did not change the result set (`/oferty/?q=bmw` returns the
generic 254k listing), so `query` is treated as a best-effort local post-filter too.

## 3. Search results structure

Two complementary sources exist in the same HTML document.

### 3.1 `__NEXT_DATA__` (preferred, structured)

```html
<script id="__NEXT_DATA__" type="application/json">
  {...}
</script>
```

`props.pageProps.urqlState` contains the search payload as JSON strings. The relevant entry
holds `advertSearch`:

```json
{
  "advertSearch": {
    "url": "https://www.otomoto.pl/osobowe/bmw/seria-3",
    "sortedBy": "relevance_web",
    "totalCount": 4107,
    "pageInfo": { "pageSize": 32, "currentOffset": 0 },
    "appliedLocation": null,
    "appliedFilters": [
      { "name": "category_id", "value": "29", "labels": ["Osobowe"] },
      { "name": "filter_enum_make", "value": "bmw", "labels": ["BMW"] },
      { "name": "filter_enum_model", "value": "seria-3", "labels": ["Seria 3"] }
    ],
    "edges": [
      {
        "node": {
          "id": "6151758170",
          "title": "BMW Seria 3 320i xDrive M Sport",
          "createdAt": "2026-11-18T15:40:48Z",
          "shortDescription": "Idealny stan | Gwarancja | Mały przebieg",
          "url": "https://www.otomoto.pl/osobowe/oferta/bmw-seria-3-ID6Ik9jY.html",
          "location": { "city": { "name": "Warszawa" }, "region": { "name": "Mazowieckie" } },
          "thumbnail": { "x1": "...", "x2": "..." },
          "price": {
            "amount": { "units": 53600, "value": "53600", "currencyCode": "PLN" },
            "labels": ["ad-page-negotiable-tag"]
          },
          "parameters": [
            { "key": "make", "displayValue": "BMW", "value": "bmw" },
            { "key": "fuel_type", "displayValue": "Benzyna", "value": "petrol" },
            { "key": "gearbox", "displayValue": "Automatyczna", "value": "automatic" },
            { "key": "mileage", "displayValue": "64846 km", "value": "64846" },
            { "key": "engine_capacity", "displayValue": "1998 cm3", "value": "1998" },
            { "key": "engine_power", "displayValue": "184 KM", "value": "184" },
            { "key": "model", "displayValue": "Seria 3", "value": "seria-3" },
            { "key": "version", "displayValue": "320i xDrive M Sport", "value": "ver-..." },
            { "key": "year", "displayValue": "2018", "value": "2018" }
          ],
          "seller": { "__typename": "ProfessionalSeller", ... },
          "sellerLink": { "name": "WINCARS", ... }
        }
      }
    ]
  }
}
```

This is public structured metadata embedded in the page — preferred per the task hierarchy
because it is exact (no locale-number parsing) and stable across layout changes.

### 3.2 `listing-json-ld` (fallback)

```html
<script id="listing-json-ld" type="application/ld+json">
  {
    "@type": "Webpage",
    "mainEntity": {
      "@type": "OfferCatalog",
      "itemListElement": [
        {
          "@type": "Offer",
          "priceSpecification": { "price": "69500", "priceCurrency": "PLN" },
          "itemOffered": {
            "@type": "Car",
            "name": "Ford S-Max 2.0 EcoBlue TITANIUM",
            "brand": "Ford",
            "fuelType": "Diesel",
            "mileageFromOdometer": { "unitCode": "KMT", "value": "92000" }
          }
        }
      ]
    }
  }
</script>
```

Only 32 items are present and the JSON-LD offers no URL. The parser therefore attaches a
URL only when an item name exactly matches a visible article link in the same document;
otherwise the item is skipped with a warning. Used as a secondary source when
`__NEXT_DATA__` is unavailable. JSON-LD and HTML-card fallbacks do not publish a
source-wide total, so `sourceTotalCount` is `null` unless a valid `advertSearch.totalCount`
was retained from the structured payload.

### 3.3 HTML card markup (last resort)

Each card is an `<article>` containing:

- `h2 a[href]` → listing URL (`https://www.otomoto.pl/osobowe/oferta/<slug>.html`)
- `h2` → title
- `dd[data-parameter="mileage"]`, `[data-parameter="fuel_type"]`,
  `[data-parameter="gearbox"]`, `[data-parameter="year"]` → specs
- price inside `[data-testid="ad-price"]` (list cards also expose `h3.offer-price__number`)
- `li p` → location `City (Region)` and seller type `Firma` / `Prywatny sprzedawca`

Note: emotion CSS class hashes (`ooa-*`, `e1s1gr051`) change between builds and are never
used as selectors. Only `data-testid`, `data-parameter` and semantic tags are used.

## 4. Listing detail page structure

`https://www.otomoto.pl/osobowe/oferta/<slug>.html` returns HTTP 200 with full data.
`__NEXT_DATA__.props.pageProps.advert` contains the complete record:

```json
{
  "id": "6151758170",
  "status": "ACTIVE",
  "title": "BMW Seria 3 320i xDrive M Sport",
  "url": "https://www.otomoto.pl/osobowe/oferta/bmw-seria-3-ID6Ik9jY.html",
  "price": {
    "value": "53600",
    "currency": "PLN",
    "labels": ["ad-page-negotiable-tag"]
  },
  "mainFeatures": ["2018", "64 846 km", "1 998 cm3", "Benzyna"],
  "description": "<p>BMW 320i Edition M Sport Shadow</p>...",
  "createdAt": "2026-11-18T15:40:48Z",
  "updatedAt": "2026-11-18T16:09:57.961281Z",
  "isUsedCar": true,
  "verifiedCar": false,
  "images": { "photos": [{ "url": "https://ireland.apollo.olxcdn.com/..." }] },
  "equipment": [
    {
      "key": "audio_and_computing",
      "label": "Audio i multimedia",
      "values": [{ "key": "apple_carplay", "label": "Apple CarPlay" }]
    }
  ],
  "details": [
    { "key": "make", "label": "Marka pojazdu", "value": "BMW" },
    { "key": "model", "label": "Model pojazdu", "value": "Seria 3" },
    { "key": "version", "label": "Wersja", "value": "320i xDrive M Sport" },
    { "key": "year", "label": "Rok produkcji", "value": "2018" },
    {
      "key": "generation",
      "label": "Generacja",
      "value": "F30/F31 (2012-2020)"
    },
    { "key": "vin", "label": "VIN", "value": "" },
    { "key": "fuel_type", "label": "Rodzaj paliwa", "value": "Benzyna" },
    {
      "key": "engine_capacity",
      "label": "Pojemność skokowa",
      "value": "1 998 cm3"
    },
    { "key": "engine_power", "label": "Moc", "value": "184 KM" },
    { "key": "body_type", "label": "Typ nadwozia", "value": "Sedan" },
    { "key": "gearbox", "label": "Skrzynia biegów", "value": "Automatyczna" },
    { "key": "transmission", "label": "Napęd", "value": "4x4 (stły)" },
    { "key": "mileage", "label": "Przebieg", "value": "64 846 km" },
    { "key": "new_used", "label": "Stan", "value": "Używany" },
    { "key": "no_accident", "label": "Bezwypadkowy", "value": "Tak" }
  ],
  "seller": {
    "type": "PROFESSIONAL",
    "name": "WINCARS",
    "featuresBadges": [
      { "code": "dealer", "label": "Firma" },
      { "code": "registration-date", "label": "Sprzedający na OTOMOTO od 2024" }
    ],
    "location": {
      "city": "Warszawa",
      "region": "Mazowieckie",
      "country": "Polska"
    }
  }
}
```

Notes:

- `details[].value` strings are already Polish but machine-friendly; numeric extraction still
  goes through normalizers because formatting differs (`1 998 cm3`, `64 846 km`, `184 KM`).
- `parametersDict` is used as a fallback for flags that are present in the raw source but
  omitted from the rendered `details` list (notably `damaged`, `is_imported_car` and
  `has_vin`). A detail value always wins over the dictionary.
- `vin.value` is empty unless the seller published it — the server never invents a VIN.
  `hasVin` records whether the source claims a VIN exists, but the actual value remains
  `undefined` when it is not published.
- `generation` comes straight from the source; the server never derives it.
- `seller.type` is `PROFESSIONAL` or `PRIVATE`; `seller.name` may be a display name.
- `country` is the vehicle's **country of origin** (`country_origin`, e.g. `Niemcy`).
  The seller's country is kept separately as `sellerCountry`; it is often empty for
  private sellers.
- `hasRegistration` reflects "Ma numer rejestracyjny", while `registered` reflects
  "Zarejestrowany w Polsce". The two are independent source flags.
- `originalOwner` ("Pierwszy właściciel (od nowości)"), `serviceHistory` ("Serwisowany
  w ASO"), `noAccident` and `damaged` are preserved as booleans, with a readable
  `accidentInformation` summary.
- `gearbox` is separate from `transmission` (which is the drivetrain). Urban and extra-urban
  consumption are parsed as numbers when present. CO2 is supported by the parser but was
  not present in the captured live detail fixture, so treat live CO2 availability as
  unconfirmed rather than guaranteed.
- The HTML fallback for details exists (`[data-testid="make"]` etc.), used only when the
  JSON payload is missing.

## 5. Anti-bot / error behaviour observed

| Situation                 | Observed                                      | Handling                                     |
| ------------------------- | --------------------------------------------- | -------------------------------------------- |
| Valid search page         | HTTP 200, 32 cards                            | parse                                        |
| Non-existent listing slug | HTTP 404 / 410                                | `ListingNotFoundError` (records the removal) |
| Cloudflare origin error   | HTTP 520                                      | retryable `SourceUnavailableError` (no removal recorded) |
| Filter with zero matches  | HTTP 200, "Brak wyników"                      | empty result set, `totalCount: 0`            |
| Rapid requests            | no block observed, but policy is conservative | rate limiter + backoff                       |

HTTP 520 is Cloudflare's transient origin error, not evidence that a listing is gone. A
detail call that receives it fails with a retryable `SOURCE_UNAVAILABLE` and leaves the
lifecycle log untouched, so one transient failure cannot turn into a permanent
`removed` event or a bogus `relisted` event.

The server never bypasses CAPTCHA, login, proxies or access controls. If Otomoto starts
returning `403`/`429`, the tools return a structured error describing the block. Cached
data is not embedded in error payloads and a stale-cache fallback is not guaranteed.

## 6. Chosen acquisition strategy

1. `fetch()` of the public search/listing page with a configurable User-Agent.
2. Parse `__NEXT_DATA__` → `urqlState.advertSearch` / `pageProps.advert` (structured JSON).
3. Fall back to `listing-json-ld` for search results.
4. Fall back to semantic HTML selectors (`data-testid`, `data-parameter`) for both.
5. Normalize into the project's `CarListing` model; never infer missing values.

## 7. Ethical and legal notes

- Only publicly accessible pages are read; nothing behind authentication is touched.
- No private seller data (phone numbers, contact details or the raw advert payload) is
  extracted or stored; only the public display name, public location and seller-published
  description are kept. A seller-authored description can itself contain contact text;
  the server does not extract or separately index that text.
- Requests are throttled to a low rate (default 1 concurrent, 2 s spacing).
- Data is cached locally to minimise load on Otomoto.
- Listing content remains the property of its authors; the server stores only what is needed
  to answer user queries locally.
- Otomoto's own terms apply to any use of the data.

## 8. Secondary source: the curated model-insight corpus

The listing source above is the only source the server reads at runtime. Model opinions
(forums, owner ratings, technical references) live in a **separate, curated corpus**
under `data/model-insights/*.json` and are served by `get_model_insights` and used by
`recommend_cars`.

Rules for this corpus:

- **Offline and version-controlled.** The server never scrapes a forum or an article.
  A record is added by hand, reviewed and committed; the build reads the files.
- **One claim, one source.** Every record points at a single URL and names its
  publisher. Records without a source URL and a date are rejected at load time, and a
  rejected file is reported in the tool warnings instead of disappearing silently.
- **Dated.** `accessedAt` is always present (when the repository verified the source);
  `publishedAt` is added when the source exposes a publication date. `sampleSize` is
  recorded when the source reports one.
- **Opinion is labelled.** `sourceType` distinguishes `official`, `technical` and
  `community`. Community records are owner or forum opinions about a generation; they
  are never presented as verified facts and never as a statement about the condition
  of one specific listing.
- **No score.** The corpus never produces a single reliability rating, a ranking of
  models or a sentiment number.
- **Short excerpts only.** The repository stores a claim, its citation and concrete
  inspection points — never a copy of a full article or thread.

The corpus currently covers the models researched in
[`FORUM_RESEARCH_5_10K.md`](./FORUM_RESEARCH_5_10K.md) (segment B and compact cars in
the 5 000–10 000 PLN budget). Adding a model means adding one JSON file per model and
running the offline test suite; no code change is required.
