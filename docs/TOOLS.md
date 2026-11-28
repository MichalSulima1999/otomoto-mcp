# Otomoto MCP Server — Tools

On successful calls, all tools return two things:

- `content`: a short human-readable text summary.
- `structuredContent`: the machine-readable JSON payload.

Failures have two distinct shapes:

- **MCP SDK / Zod schema validation:** the arguments are rejected by the advertised input
  schema before the tool handler runs. The SDK returns `isError: true` and a text-only
  `content` result; it does not add `structuredContent`, `code`, or `retryable`.
- **Handler-generated error:** the handler catches an application or unexpected error and
  returns `isError: true`, text `content`, and a structured error such as:

```json
{
  "ok": false,
  "operation": "search_offers",
  "source": "Otomoto",
  "code": "SOURCE_BLOCKED",
  "message": "Otomoto blocked the request.",
  "retryable": false,
  "httpStatus": 403
}
```

The handler-generated structured error codes currently emitted are `INVALID_ARGUMENT`,
`SOURCE_BLOCKED`, `SOURCE_UNAVAILABLE`, `SOURCE_TIMEOUT`, `PARSE_FAILURE`,
`LISTING_NOT_FOUND`, `CACHE_FAILURE`, `DATABASE_FAILURE`, and `INTERNAL`.

`retryable` is advisory: it identifies a failure category for which another attempt may be
appropriate, but it does not guarantee that a retry will succeed. It also does not promise
that cached data will be returned. The server's bounded internal retry loop covers
network-layer failures, request timeouts, HTTP `429`, and transient server statuses. It
uses exponential backoff and honours a bounded `Retry-After` delay when one is supplied.
Every physical attempt, including retries, passes through the same spacing and concurrency
limiter. Immediate access blocks such as HTTP `401`/`403`/`407` and challenge pages are not
retried. HTTP `404`, `410` and `520` are ordinary "no page" responses: search treats
them as the end of the result set once a source total is known and as
`SOURCE_UNAVAILABLE` otherwise; detail calls report `LISTING_NOT_FOUND`.

---

## search_offers

Search public Otomoto listings.

### Parameters

| Name                | Type    | Notes                                                                                                                                                                                            |
| ------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `query`             | string  | Matched locally against title/make/model/version/description (post-filter)                                                                                                                       |
| `make`              | string  | e.g. `BMW`                                                                                                                                                                                       |
| `model`             | string  | e.g. `Seria 3`                                                                                                                                                                                   |
| `generation`        | string  | Requires both `make` and `model`. An exact lowercase source ID such as `gen-g20-2019` is sent as the source enum; any other value is a human label matched locally and reported in `postFilters` |
| `priceMin`          | number  | PLN                                                                                                                                                                                              |
| `priceMax`          | number  | PLN                                                                                                                                                                                              |
| `yearMin`           | integer | 1900–2200                                                                                                                                                                                        |
| `yearMax`           | integer | 1900–2200                                                                                                                                                                                        |
| `mileageMax`        | integer | km                                                                                                                                                                                               |
| `fuelType`          | enum    | `petrol`, `diesel`, `lpg`, `cng`, `electric`, `hybrid`, `plugin-hybrid`, `hydrogen`, `other`                                                                                                     |
| `bodyType`          | enum    | `sedan`, `hatchback`, `kombi`, `suv`, `crossover`, `minivan`, `mpv`, `coupe`, `cabriolet`, `pickup`, `van`, `offroad`, `other`; values without an exact source enum are post-filtered locally    |
| `transmission`      | enum    | `fwd`, `rwd`, `awd`, `four-wheel-drive`, `other`                                                                                                                                                 |
| `gearbox`           | enum    | `manual`, `automatic`; `other` is post-filtered locally                                                                                                                                          |
| `condition`         | enum    | `new` or `used`                                                                                                                                                                                  |
| `powerMin`          | integer | HP                                                                                                                                                                                               |
| `powerMax`          | integer | HP                                                                                                                                                                                               |
| `engineCapacityMin` | integer | cm3                                                                                                                                                                                              |
| `engineCapacityMax` | integer | cm3                                                                                                                                                                                              |
| `country`           | string  | Country of origin, e.g. `Polska`, `Poland`, `Niemcy`, `Germany`, or a source ID such as `pl` / `d`                                                                                               |
| `voivodeship`       | string  | e.g. `mazowieckie`                                                                                                                                                                               |
| `city`              | string  | Friendly city name, e.g. `Warszawa` or `Lublin`; Lublin maps to the canonical `miasto_lublin` path                                                                                               |
| `citySlug`          | string  | Exact Otomoto city path segment; overrides `city`, e.g. `miasto_lublin`                                                                                                                          |
| `radiusKm`          | integer | Radius around the selected city in km (1–300); requires `city` or `citySlug`                                                                                                                     |
| `sellerType`        | enum    | `private` or `professional` — **post-filtered locally**                                                                                                                                          |
| `sortBy`            | enum    | `relevance`, `newest`, `featured`, `price`, `mileage`, `power`                                                                                                                                   |
| `sortOrder`         | enum    | `asc` or `desc` (default `desc`)                                                                                                                                                                 |
| `page`              | integer | Virtual 1-based result page (default `1`)                                                                                                                                                        |
| `pageSize`          | integer | Virtual results per page (default `20`, maximum `50`)                                                                                                                                            |
| `forceRefresh`      | boolean | Bypass the local cache                                                                                                                                                                           |

### Result fields

| Field                   | Description                                                                                                                              |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `listings`              | Array of normalised `CarListing` objects                                                                                                 |
| `pagination`            | `{ page, pageSize, totalResults, totalPages, hasNextPage }` or `null`                                                                    |
| `url`                   | First exact Otomoto source URL used                                                                                                      |
| `sourceUrls`            | Exact source-page URLs actually fetched                                                                                                  |
| `appliedFilters`        | Combined requested and source-reported filters                                                                                           |
| `requestedFilters`      | Friendly filters encoded in the request                                                                                                  |
| `sourceAppliedFilters`  | Filters confirmed by Otomoto in its structured payload                                                                                   |
| `postFilters`           | Filters applied locally, with an explanatory note                                                                                        |
| `sourceTotalCount`      | Total matches reported by Otomoto, or `null` when the fallback source has no total                                                       |
| `partial`               | `true` when the source reported matches but parsing yielded no listing rows; it is a parse-degradation flag, not a partial row guarantee |
| `warnings`              | Non-fatal source, parsing or post-filter notes                                                                                           |
| `retrievedAt`           | ISO timestamp                                                                                                                            |
| `cached` / `cacheAgeMs` | Cache status                                                                                                                             |

`fuelType`, `bodyType`, `transmission`, `gearbox`, `condition` and `country` accept the
friendly values documented above. Verified equivalents are mapped to Otomoto's public enum
IDs. A value without a verified exact source equivalent (for example `pickup`,
`fuelType: other`, `bodyType: crossover`, or `bodyType: mpv`) is applied as a local
post-filter and listed in `postFilters`; it is not reported as an exact server-applied
filter. In particular, `crossover` is not silently sent as `suv`, and `mpv` is not silently
sent as `minivan`.

Generation accepts either an exact lowercase Otomoto source ID (for example
`gen-g20-2019`) or a human label. Only the explicit `gen-...` source-ID form is sent to
Otomoto. Labels are matched locally against source-reported generation values and are
reported in `postFilters`; both forms still require `make` and `model`.

`page` and `pageSize` define a **virtual** result window. Otomoto source pages contain 32
rows, so the server fetches only the source pages needed to construct the requested window
and reports them in `sourceUrls`. It never applies the virtual offset a second time to an
already paginated source page.

For a radius search, use a city path plus `search[dist]`. The friendly city `Lublin` maps
to `miasto_lublin`; plain `lublin` is not equivalent and broadens the source query. A
radius without a city, or a city combined with a voivodeship, is rejected rather than
silently widened.

---

## get_offer_details

Fetch and normalise one public listing.

### Parameters

| Name           | Type    | Notes                    |
| -------------- | ------- | ------------------------ |
| `url`          | string  | Full Otomoto listing URL |
| `forceRefresh` | boolean | Bypass the cache         |

### Behaviour

- Rejects URLs that are not on `otomoto.pl` (or a subdomain).
- Rejects Otomoto URLs that are not listing pages.
- Returns `LISTING_NOT_FOUND` for missing/removed listings.
- Never invents a VIN, generation, or specification.

### Result fields

`listing` (normalised `CarListing`) plus `cached`, `cacheAgeMs`, `warnings`.

`CarListing` fields: `id`, `url`, `title`, `price`, `currency`, `priceNegotiable`, `make`,
`model`, `generation`, `version`, `year`, `mileage`, `fuelType`, `engineCapacity`, `powerHp`,
`transmission`, `gearbox`, `bodyType`, `color`, `colorType`, `doors`, `seats`, `vin`,
`hasVin`, `registration`, `hasRegistration`, `registered`, `firstRegistration`, `condition`,
`sellerType`, `sellerName`, `location`, `voivodeship`, `country` (vehicle country of
origin), `sellerCountry`, `description`, `images`, `equipment`, `accidentInformation`,
`noAccident`, `damaged`, `originalOwner`, `serviceHistory`, `co2Emissions` (g/km),
`urbanFuelConsumption` and `extraUrbanFuelConsumption` (l/100 km), `imported`, `verified`,
`listingCreatedAt`, `listingUpdatedAt`, `retrievedAt`, `source`.

`url` is the canonical listing URL (query string and fragment removed) and is the stable
identity used for deduplication and persistence.

`equipment` is an array of `{ key, label, values: string[] }` grouped as Otomoto groups them.

`registration` is only populated when Otomoto publishes an actual registration number.
`hasRegistration` ("Ma numer rejestracyjny") and `registered` ("Zarejestrowany w Polsce")
are independent source booleans. `country` is the vehicle's country of origin; the
seller's country is `sellerCountry`.

---

## compare_offers

Compare 2–10 listings side by side.

### Parameters

| Name           | Type     | Notes                     |
| -------------- | -------- | ------------------------- |
| `urls`         | string[] | 2–10 Otomoto listing URLs |
| `forceRefresh` | boolean  | Bypass the cache          |

### Result fields

| Field         | Description                                                                  |
| ------------- | ---------------------------------------------------------------------------- |
| `listings`    | `{ url, title, id }` per compared offer, in input order                      |
| `fields`      | One entry per compared dimension: `{ field, label, values, missingIndexes }` |
| `missingData` | Per-URL list of missing field labels                                         |
| `retrievedAt` | ISO timestamp                                                                |

Compared dimensions: price, year, mileage, engine capacity, power, drivetrain, gearbox,
fuel, body type, location, equipment, seller type.

No scores are produced and no missing value is ever filled in.

---

## get_search_url

Build the Otomoto search URL from the same filters as `search_offers`.

### Parameters

Same as `search_offers` minus `forceRefresh`.

### Result fields

| Field            | Description                                      |
| ---------------- | ------------------------------------------------ |
| `url`            | First generated Otomoto source-page URL          |
| `urls`           | All source-page URLs needed for the virtual page |
| `sourcePages`    | Source page numbers represented by `urls`        |
| `appliedFilters` | `{ name, value }` pairs sent to Otomoto          |
| `postFilters`    | Filters that will be applied locally             |

Performs **no network request**.

---

## get_listing_stats

Compute descriptive statistics for an observed sample.

### Parameters

| Name                                     | Type             | Notes                               |
| ---------------------------------------- | ---------------- | ----------------------------------- |
| `make`, `model`                          | string           | Optional                            |
| `yearMin`, `yearMax`                     | integer          | Optional                            |
| `priceMin`, `priceMax`                   | number           | Optional                            |
| `mileageMax`                             | integer          | Optional                            |
| `fuelType`, `bodyType`, `transmission`   | enum             | Optional                            |
| `gearbox`, `condition`                   | enum             | Optional                            |
| `powerMin`, `powerMax`                   | integer          | Optional                            |
| `engineCapacityMin`, `engineCapacityMax` | integer          | Optional                            |
| `country`, `voivodeship`, `city`         | string           | Optional                            |
| `citySlug`, `radiusKm`                   | string / integer | Advanced city path and radius in km |
| `sellerType`                             | enum             | Optional (post-filtered)            |
| `maxListings`                            | integer          | Sample size, 5–200 (default 50)     |
| `forceRefresh`                           | boolean          | Bypass the cache                    |

### Result fields

| Field                         | Description                                                        |
| ----------------------------- | ------------------------------------------------------------------ |
| `sampleSize`                  | Number of listings actually observed                               |
| `sourceTotalCount`            | Total matches reported by Otomoto, or `null`                       |
| `minPrice`, `maxPrice`        | Extremes in PLN                                                    |
| `medianPrice`, `averagePrice` | Central tendency in PLN                                            |
| `medianMileage`               | Median in km                                                       |
| `averagePricePerYear`         | Mean price divided by vehicle age                                  |
| `excludedInvalid`             | Count of listings dropped for invalid prices                       |
| `sampleTooSmall`              | `true` when fewer than 5 listings were observed                    |
| `note`                        | Explicit statement that this is an observed sample, not the market |
| `retrievedAt`                 | ISO timestamp                                                      |
| `filters`                     | Filters Otomoto applied                                            |
