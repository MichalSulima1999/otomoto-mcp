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
`LISTING_NOT_FOUND`, `RESPONSE_TOO_LARGE`, `CACHE_FAILURE`, `DATABASE_FAILURE`, and
`INTERNAL`.

A response larger than `OTOMOTO_MCP_MAX_RESPONSE_BYTES` (default 2 000 000 bytes) is
replaced by a structured `RESPONSE_TOO_LARGE` error that reports the actual and the
allowed size. Responses are never truncated.

`retryable` is advisory: it identifies a failure category for which another attempt may be
appropriate, but it does not guarantee that a retry will succeed. It also does not promise
that cached data will be returned. The server's bounded internal retry loop covers
network-layer failures, request timeouts, HTTP `429`, and transient server statuses. It
uses exponential backoff and honours a bounded `Retry-After` delay when one is supplied.
Every physical attempt, including retries, passes through the same spacing and concurrency
limiter. Immediate access blocks such as HTTP `401`/`403`/`407` and challenge pages are not
retried. HTTP `404` and `410` are ordinary "no page" responses: search treats them as the
end of the result set once a source total is known and as `SOURCE_UNAVAILABLE` otherwise;
detail calls report `LISTING_NOT_FOUND` and record the removal of a listing this server
has observed before. HTTP `520` is Cloudflare's transient origin error: a search treats it
as a missing source page, a detail call reports a retryable `SOURCE_UNAVAILABLE` and
**never** records a removal, because the listing may still exist.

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

`warnings` states what changed between the stored observation and the current one.
A first detail read of a listing that was previously seen only as a search teaser
reports that the observation was *enriched by the detail page* — the teaser publishes
fewer fields than the detail page, and that difference is not a seller-side change.
A difference between two detail observations is reported as a change of the listing.
A price difference is reported separately as `Price changed from … to …`.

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

---

## get_price_history

Return the lifecycle this server observed for one listing.

### Parameters

| Name  | Type   | Notes                    |
| ----- | ------ | ------------------------ |
| `url` | string | Full Otomoto listing URL |

### Result fields

| Field          | Description                                                           |
| -------------- | --------------------------------------------------------------------- |
| `url`          | Canonical listing URL                                                 |
| `known`        | `false` when this server has never observed the listing               |
| `status`       | `active`, `removed` or `unknown`                                      |
| `currentPrice` | Price from the last stored observation, when the source published one |
| `currency`     | Currency of the last observed price                                   |
| `firstSeenAt`  | Timestamp of the first observation (epoch ms)                         |
| `lastSeenAt`   | Timestamp of the last observation (epoch ms)                          |
| `priceChanges` | Number of observed price changes                                      |
| `events`       | Ordered event list                                                    |
| `note`         | Explicit statement about what the history does and does not cover     |

Event kinds: `created`, `price_changed`, `details_changed`, `removed`, `relisted`,
and `unknown` — the last one marks a stored event whose kind this server does not
recognise (for example a row written by a newer version). This server never writes
an `unknown` event.

The history is a **server-side observation log**, not a source-side price archive:

- event timestamps are the moments this server saw the listing, not Otomoto
  publication times;
- an unchanged listing between two observations is not proof that its price stayed
  constant;
- a listing that this server has never fetched is reported as `known: false` and
  `status: unknown` — the absence of a page proves nothing about a listing that was
  never observed;
- events are append-only and are never rewritten by a newer observation;
- a `details_changed` event records that a later observation differed from the
  stored one. A search teaser publishes fewer fields than a detail page, so the
  first detail read of a teaser-observed listing also produces such an event —
  it means "the observation got richer", not "the seller changed something".

---

## get_market_position

Place one listing inside a cohort of comparable offers.

### Parameters

| Name           | Type    | Notes                    |
| -------------- | ------- | ------------------------ |
| `url`          | string  | Full Otomoto listing URL |
| `forceRefresh` | boolean | Bypass the cache         |

### Behaviour

- The subject listing is read from the last stored observation, or from the source
  when `forceRefresh` is set. A detail read served from the local cache is still a
  stored observation, so `listing.source` is `stored_observation` in that case and
  `live_detail` only after a fresh source request.
- The cohort is built from the same source: make, model, year ± 1, an upper mileage
  bound (130 % of the subject mileage, because Otomoto publishes no lower mileage
  bound), fuel type, gearbox, body type and drivetrain.
- The subject listing is not part of the cohort sample. When the source returns the
  subject inside the cohort results, it is removed from the sample and the response
  says so in `warnings`.
- A missing source field widens or disables the cohort and is listed in
  `cohort.missingFields`; no field is invented.

### Result fields

| Field                        | Description                                                       |
| ---------------------------- | ----------------------------------------------------------------- |
| `listing`                    | The subject listing and where the data came from                  |
| `cohort.definition`          | Human-readable cohort definition                                  |
| `cohort.appliedFilters`      | Filters the source confirmed                                      |
| `cohort.sampleSize`          | Comparable offers observed                                        |
| `cohort.pricedSampleSize`    | Comparable offers that publish a price                            |
| `cohort.sourceTotalCount`    | Total matches reported by the source                              |
| `cohort.sourceRequests`      | Source pages fetched to build the cohort                          |
| `cohort.missingFields`       | Fields the listing did not expose                                 |
| `price.percentile`           | Share of the cohort priced at or below this listing               |
| `price.median/q1/q3/min/max` | Price distribution of the observed cohort                         |
| `price.rating`               | `below_market`, `market`, `above_market` or `unknown`             |
| `confidence`                 | `low` below 10 priced offers, `medium` below 30, otherwise `high` |
| `warnings`                   | Sample-size and data-availability caveats                         |

The result describes the observed sample only. It is not a market-wide valuation.

The cached entry is keyed by the listing URL only. `forceRefresh` is a request
directive, not part of the query: a forced computation replaces the cached entry
instead of creating a second one, so the next call serves the fresh result.

---

## enrich_offers

Resolve a shortlist of offers in one call.

### Parameters

| Name           | Type     | Notes                     |
| -------------- | -------- | ------------------------- |
| `urls`         | string[] | 2–10 Otomoto listing URLs |
| `forceRefresh` | boolean  | Bypass the cache          |

### Result fields

| Field                  | Description                                            |
| ---------------------- | ------------------------------------------------------ |
| `results`              | One entry per URL, in input order                      |
| `results[].ok`         | `true` for an enriched listing, `false` for a failure  |
| `results[].listing`    | Full `CarListing` (same fields as `get_offer_details`) |
| `results[].code`       | Structured error code for a failed URL                 |
| `results[].httpStatus` | Source HTTP status, when the failure carries one       |
| `succeeded` / `failed` | Count of resolved and failed URLs                      |
| `budget`               | `maxUrls`, `requested` and `detailRequests`            |
| `warnings`             | Non-fatal notes                                        |

One failing URL never fails the whole batch: it returns a structured error for that
URL and the remaining listings are still complete. Each URL costs at most one detail
request; the batch shares the standard rate limiter and retry policy.
`budget.detailRequests` counts the source requests that were actually attempted, so a
URL that was rejected locally (for example a non-Otomoto URL) does not consume the
budget. Every result reports the canonical listing URL.

---

## get_model_insights

Return dated, cited knowledge about a make/model from the curated, offline corpus.

### Parameters

| Name         | Type   | Notes                                                     |
| ------------ | ------ | --------------------------------------------------------- |
| `make`       | string | Required                                                  |
| `model`      | string | Required; a generation prefix also matches (e.g. `Yaris`) |
| `generation` | string | Optional; narrows the result to one generation            |
| `engine`     | string | Optional; narrows the result to one engine                |

### Result fields

| Field      | Description                                            |
| ---------- | ------------------------------------------------------ |
| `matched`  | Number of matching records                             |
| `insights` | Matching records with their claim, citation and dates  |
| `sources`  | Distinct sources behind the matched records            |
| `coverage` | Number of records per category                         |
| `note`     | Explicit statement that community entries are opinions |
| `warnings` | Knowledge files that were rejected at load time        |

Record fields: `id`, `make`, `model`, `modelAliases`, `generation`, `engine`, `years`,
`category` (`reliability`, `typical-faults`, `running-costs`, `owner-sentiment`), `claim`,
`language`, `sourceType` (`official`, `technical`, `community`), `sourceUrl`,
`publisher`, `publishedAt`, `accessedAt`, `sampleSize`, `confidence` and
`inspectionPoints`.

The corpus lives in `data/model-insights/*.json` and is reviewed by hand. The server
never scrapes forums or articles at runtime, never copies full articles into the
repository and never produces a reliability score. A record without a source URL and
a date is rejected at load time. Every record is validated on its own, so one
malformed record is rejected while the rest of its file is still served; the rejected
file and record are reported in `warnings` instead of silently disappearing.

Matching is forgiving about case and diacritics, and a model query matches a longer
model name (`Yaris` matches `Yaris II`). A record may declare `modelAliases` — other
names of the same model — and a query for an alias finds it as well (`Micra III`
finds the record curated as `Micra K12`). A `generation` or `engine` filter only
returns records that declare that generation or engine.

`accessedAt` is always present; `publishedAt` is only present when the source
exposes a publication date. The curated corpus currently stores `accessedAt` for
every record, so `sources[].publishedAt` is usually absent — that is a property of
the corpus, not a missing field.

---

## recommend_cars

Return a shortlist of offers with transparent, recomputable reasons.

### Parameters

| Name           | Type    | Notes                                                             |
| -------------- | ------- | ----------------------------------------------------------------- |
| `filters`      | object  | Search filters; the same fields as `search_offers` without paging |
| `preferences`  | object  | Buyer constraints and ranking preferences                         |
| `forceRefresh` | boolean | Bypass the cache                                                  |

`preferences` fields:

| Field               | Notes                                                        |
| ------------------- | ------------------------------------------------------------ |
| `maxPrice`          | Hard budget; also sent to the source as a price filter       |
| `minYear`           | Minimum production year                                      |
| `maxMileage`        | Maximum mileage                                              |
| `preferredMakes`    | Accepted makes                                               |
| `preferredModels`   | Accepted models                                              |
| `requiredEquipment` | Equipment terms matched against the published equipment list |
| `sellerType`        | `private` or `professional`                                  |
| `limit`             | Shortlist size, 1–10 (default 5)                             |
| `enrich`            | Fetch detail pages for the shortlist (default `true`)        |
| `weights`           | Optional per-criterion weight overrides                      |

### Result fields

| Field                                   | Description                                                 |
| --------------------------------------- | ----------------------------------------------------------- |
| `recommendations`                       | Ranked shortlist                                            |
| `recommendations[].score.total`         | Weighted total of the applicable criteria, or `null`        |
| `recommendations[].score.criteria`      | One entry per criterion with `weight`, `score` and `detail` |
| `recommendations[].reasons`             | Human-readable reasons derived from the evaluated criteria  |
| `recommendations[].risks`               | Cited, dated model-level insights                           |
| `recommendations[].inspectionChecklist` | Pre-purchase checks                                         |
| `cohort`                                | The observed sample the price criterion is based on         |
| `preferences`                           | The preferences as applied                                  |
| `weights`                               | The weights as applied                                      |
| `skipped`                               | How many offers were dropped and why                        |
| `skipped.droppedByCut`                  | Offers left out because the shortlist was already full       |
| `budget`                                | `searchRequests`, `detailRequests` and `maxDetailRequests`  |

Criteria: `price` (percentile inside the observed cohort), `year`, `mileage`,
`equipment`, `seller` and `documentation` (VIN, registration, service history,
accident information and photos).

Every score is in the 0–1 range and is computable from the reported values:

- `price` = 1 − (share of the cohort priced at or below this offer), so the most
  expensive offer scores 0 and the cheapest one scores highest;
- `year` = 1 when the production year meets the requested minimum, otherwise 0;
- `mileage` = 1 − (mileage ÷ requested maximum), clamped to 0–1;
- `equipment` = share of the requested equipment terms found in the published list,
  matched on whole words;
- `seller` = 1 when the seller type matches the request, otherwise 0;
- `documentation` = share of the documentation signals **the listing actually
  publishes** that are present: a signal the source never mentions is not evidence
  that it is missing, and it does not lower the score.

The weighted total is the weighted mean of the criteria that could be evaluated;
criteria with `score: null` are excluded from both the numerator and the divisor.

Rules:

- every criterion reports its own value, weight and source, and the applied weights
  are echoed back, so the ranking can be recomputed by the caller;
- a criterion that the source data cannot support has `score: null` and is excluded
  from the weighted total — it is never scored as zero and never guessed. A detail
  page that publishes no equipment list makes the `equipment` criterion `null`, not
  `0`; the same applies to a listing that publishes no documentation field at all;
- `enrich: false` skips the detail pages, so `equipment` and `documentation` stay
  `null` and the response says so;
- the price cohort is the observed market sample, so it contains the evaluated offer
  itself; the reported percentile is therefore the share of the sample priced at or
  below that offer;
- the shortlist is selected in two steps: the candidates are first ordered by price,
  year and mileage, the best `limit` of them are read in detail, and only then are
  the equipment, seller and documentation criteria applied. An offer that the first
  step left out never enters the final ranking; `skipped.droppedByCut` reports how
  many offers that was;
- a preference (`maxPrice`, `minYear`, `maxMileage`, `sellerType`) overrides the
  filter field of the same name, and the override is listed in `warnings`;
- a weight override that is negative or not a finite number is rejected, the default
  weight is kept and the response lists the rejected override in `warnings`;
- an offer that does not publish the field a preference refers to (for example the
  make) is kept, and the offer's own `warnings` state that the preference could not
  be verified;
- when the curated corpus has no record for the generation the listing publishes,
  the model-level records are used and the offer warns that they cover a different
  generation;
- `budget.searchRequests` and `budget.detailRequests` count the source requests
  that were actually attempted: a cached result costs nothing;
- model risks come from the curated corpus and describe a generation, never the
  condition of one listing;
- the tool never states that a car is safe, problem-free or the best option.

---

## Health resource

`otomoto://health` returns a JSON snapshot of the server state:

| Field                        | Description                                              |
| ---------------------------- | -------------------------------------------------------- |
| `status`                     | `ok`                                                     |
| `server`                     | Server name and version                                  |
| `source`                     | Configured source base URL                               |
| `database.listings`          | Number of listings stored                                |
| `database.lastObservationAt` | Last successful observation (ISO)                        |
| `cache.entries`              | Number of cache entries                                  |
| `knowledge`                  | Knowledge corpus directory (relative), record count and load errors |
| `limits`                     | Configured timeouts, rate limits and cache TTLs          |
