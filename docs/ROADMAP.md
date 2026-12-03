# Roadmap

Status: Plan A implemented on 2026-11-30, reviewed and hardened on 2026-12-03; Plan B still
deferred.
Scope: the local Otomoto MCP server in this repository (public Otomoto listings, no account, no
automation of protected flows).

This roadmap splits the work into two plans:

- **Plan A — Now**: the next iterations, in the order they should be implemented.
- **Plan B — Later**: deliberately deferred work, each with the condition that would unlock it.

## Implementation status — Plan A

| Item                                   | Status      | Notes                                                                                                                                                   |
| -------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1 listing lifecycle and price history | Done        | Migration v4 `listing_events`; `get_price_history`; removal detected on `404`/`410`; `520` is a transient origin error and never records a removal; relisting detected on the next observation |
| A2 market position                     | Done        | `get_market_position` with cohort definition, percentile, quartiles, `sampleSize` and `confidence`                                                      |
| A3 batch enrichment                    | Done        | `enrich_offers(urls)` for 2–10 URLs; one URL failure does not fail the batch; request budget is reported                                                |
| A4 curated model insights              | Done        | `data/model-insights/*.json` + `get_model_insights`; records without a source URL and a date are rejected at load time, one bad record does not reject its file |
| A5 `recommend_cars`                    | Done        | Transparent weighted criteria, cited risks, pre-purchase checklist, skipped-offer report; a criterion the source cannot support scores `null`, never `0`       |
| A6 supporting work                     | Done      | MCP annotations on every tool, output schemas for the new tools, `otomoto://health` resource, contract tests, per-call request budgets and a hard response-size cap (`OTOMOTO_MCP_MAX_RESPONSE_BYTES`) |

Two decisions from the original draft were changed during implementation:

- **The corpus is JSON, not YAML.** The repository is dependency-light and adding a YAML
  parser was not worth it; JSON keeps the corpus reviewable and the server free of new
  dependencies.
- **`recommend_cars` may use user-defined weights.** The applied weights are always echoed
  back together with every criterion value, so the ranking stays recomputable by the caller.

## Plan A — Now

### Goal

Make the server answer the three questions a buyer actually asks:

1. **What is on the market right now?** (already covered by `search_offers`)
2. **Is this a good price?** (new: price history and market position)
3. **What should I check before paying?** (new: cited model insights and a recommendation report)

Plan A stays inside the current data-access architecture: public Otomoto pages, local SQLite
cache, offline deterministic tests. It does not add new sources, background schedulers or
outbound messaging.

---

### A1. Listing lifecycle and price history

**Problem.** Every call sees the market as a snapshot. A listing can be repriced, removed and
relisted between calls, and the server currently has no memory of that.

**Scope**

- Append-only migration (v4) with an observations table:
  `listing_events(url, kind, value, observed_at, source)` where `kind` is one of
  `created`, `price_changed`, `details_changed`, `removed`, `relisted`.
- Detect removal when a previously observed URL answers `404`, `410` or `520`, and detect
  relisting when a URL reappears after a `removed` event.
- New tool `get_price_history(url)` returning the ordered event list, current price, first/last
  observation and an explicit `status` (`active`, `removed`, `unknown`).

**Acceptance criteria**

- Offline tests cover: first observation, price change, removal detection, relisting, and a
  URL that was never observed.
- Events are never deleted; a newer detail observation appends rather than rewrites history.
- `docs/TOOLS.md` documents the new tool and the `status` values.

**Risks.** A price change observed between two calls cannot be dated exactly; the event carries
`observed_at`, not a source timestamp, and the docs must say so.

---

### A2. Market position for a single listing

**Problem.** `get_listing_stats` describes a whole query, not one offer. Buyers want to know
whether _this_ price is good for _this_ car.

**Scope**

- New tool `get_market_position(url)` that builds a comparable cohort from the same source:
  make, model, generation when known, year ± 1, mileage band, fuel type, gearbox, body type.
- Report the listing price percentile inside the cohort, the cohort median and interquartile
  range, `sampleSize`, and an explicit `confidence` (`low` / `medium` / `high`).
- Reuse the existing search, cache and statistics layers; do not add a second data path.

**Acceptance criteria**

- The response states the exact cohort definition and the filters that were applied.
- Small samples are never presented as certainty: below a configurable minimum the result is
  flagged as indicative and the response says so in `warnings`.
- Missing source fields (mileage, gearbox) widen or disable the cohort rather than being
  invented; the response reports which fields were unavailable.

---

### A3. Batch enrichment for a shortlist

**Problem.** `search_offers` returns teaser cards. The fields that decide a purchase
(equipment, damage flags, VIN, service history, photos) only appear on the detail page, and
fetching them one by one is slow and noisy.

**Scope**

- New tool `enrich_offers(urls)` accepting 2–10 listing URLs, reusing the detail parsing path.
- One request budget per call, the same rate limiter and retry policy as single detail calls.
- Per-offer outcome: either the enriched listing or a structured error for that URL; one failing
  URL must not fail the whole call.

**Acceptance criteria**

- Offline tests use the fake HTTP layer: mixed success/failure, budget exhaustion, and a URL
  that returns `404`.
- Enrichment never downgrades stored detail data (existing provenance rules keep holding).

---

### A4. Model insights from curated, cited sources

**Problem.** The repository already contains manually researched notes about models
(`docs/RECOMMENDATIONS.md`, `docs/FORUM_RESEARCH_5_10K.md`, `docs/FUN_CARS_30K.md`). They are
prose snapshots that an agent cannot query or cite programmatically.

**Scope**

- A versioned knowledge base under `data/model-insights/*.yaml` with a fixed record shape:
  `make`, `model`, `generation`, `engine`, `years`, `category` (`reliability`, `typical-faults`,
  `running-costs`, `owner-sentiment`), `claim`, `sourceType` (`official`, `technical`,
  `community`), `sourceUrl`, `publisher`, `publishedAt`, `sampleSize`, `confidence`.
- New tool `get_model_insights(make, model, generation?, engine?)` returning matching records
  with their citations, sorted by confidence and recency.
- Curated by hand in pull requests. The build reads the files; the server does not fetch them.
- A short "how to use" section in `docs/DATA_SOURCE.md` stating that community opinions are
  opinions, that entries are dated, and that the tool never produces a single reliability score.

**Acceptance criteria**

- Tests assert lookup, filtering by model and generation, and that a record without a source URL
  and date is rejected at load time.
- Every returned claim carries its citation and date; no claim is synthesised at runtime.

**Explicitly not in this step.** No automated forum or article scraping, no crawling behind
logins, no copying full articles into the repository, no sentiment scores.

---

### A5. `recommend_cars` (version 1)

**Problem.** The server can find and compare offers, but the reasoning that turns data into a
shortlist still lives in the agent's prompt.

**Scope**

- New tool `recommend_cars(filters, preferences)` that returns a shortlist with, per listing:
  the objective reasons it was selected (price vs cohort, year/mileage fit, equipment match),
  the cited risks from A4, and an inspection checklist drawn from the category of the claim.
- Criteria are transparent and ordered; there is no opaque composite score. If the tool reports a
  ranking, it reports the criteria values that produced it.
- The output includes the caveats: sample size, missing fields, dated opinions.

**Acceptance criteria**

- Tests use deterministic fixtures and assert the reasons, not a numeric score.
- The tool never states that a car is "safe", "problem-free" or "the best"; it states what the
  data supports.

---

### A6. Supporting work (runs alongside A1–A5)

- Tool metadata: MCP annotations (`readOnlyHint`, `openWorldHint`, `idempotentHint`) and output
  schemas for the new tools.
- A `health` resource exposing server version, cache size, last successful source observation and
  configured limits.
- Contract tests asserting the structured response keys of every tool.
- Per-call request budgets and response size limits, surfaced as structured errors.
- `docs/TOOLS.md`, `docs/TROUBLESHOOTING.md` and `README.md` updated with every new tool in the
  same change.

### Sequencing

1. **Milestone 1 — price and value**: A1 + A2.
2. **Milestone 2 — facts and context**: A3 + A4.
3. **Milestone 3 — synthesis**: A5 + A6 polish.

Each milestone is a separate pull request series and ends with `npm run verify` green.

### Definition of done for Plan A

- Every new tool has offline, deterministic tests; no test touches the network.
- Public tool names, argument semantics and structured response keys are stable and documented.
- Migrations are append-only; the SQLite schema keeps URL as the listing identity.
- `AGENTS.md` rules hold: no fabricated prices, damage status, seller claims or opinions.
- `npm run verify` passes (typecheck, lint, format, tests, build, STDIO smoke).

---

## Plan B — Later (deferred)

| Item                                                            | Why it is deferred                                                                                                          | What would unlock it                                                                            |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Automated forum/article ingestion (crawling, refresh, diffing)  | Copyright, robots policy, prompt-injection and reliability risks; the curated knowledge base already answers most questions | A reviewed ingestion design with an allow-list, citation-only storage and a human approval step |
| Price and availability alerts (e-mail, SMS, push)               | Requires an outbound channel, scheduling and user identity, which a local MCP server should not own                         | A separate notifier service that polls the server's public API                                  |
| Background schedulers inside the MCP server                     | Breaks the "one process, one request at a time" model and complicates the rate policy                                       | A decision on long-running operation, with a documented data directory and lifecycle            |
| Full TCO calculator (insurance, depreciation, servicing)        | Needs assumptions the server cannot verify; risk of presenting estimates as facts                                           | Explicit user-supplied assumptions plus a cited cost source for each term                       |
| Relisting detection, dealer inventory analytics, seller scoring | Easy to misread as accusations about real sellers; needs an objective signal and a fairness review                          | An agreed, documented signal set and wording that never implies fraud                           |
| Multi-market federation (Otomoto + Voxcars and other sources)   | Sources have different semantics, identity rules and freshness; merging them silently would be misleading                   | Separate per-market servers plus an explicit comparison layer, or a shared identity contract    |
| Streamable HTTP transport and multi-user access                 | Adds authentication, tenant isolation and deployment concerns                                                               | A concrete deployment target and a threat model                                                 |
| Observability, metrics and automated schema-drift detection     | Useful at scale, but the current fixture and CI workflow already catches regressions                                        | Live traffic volume or a scheduled monitoring need                                              |
| Embedding-based retrieval over model insights                   | Overkill for a small curated corpus; keyword lookup is enough                                                               | The corpus outgrowing simple matching                                                           |

## Non-goals (not planned)

- Bypassing CAPTCHA, logins, robots rules or rate limits.
- Fabricated prices, mileage, VINs, damage status, seller claims or opinions.
- A single "reliability score" for a model derived from forum opinions.
- Copying full articles or forum threads into the repository.
- Sending e-mails, SMS or push notifications from the MCP server.
- Silently mixing offers from different marketplaces in one result set.

## Open questions

1. Should listing lifecycle be observed only when a user asks for that URL, or should the server
   also refresh a small set of watched URLs on demand during other calls? — **Decided for now:**
   observation stays request-driven. A watchlist would need the scheduler that Plan B defers.
2. Which makes and models should the curated knowledge base cover first? — **Decided for now:**
   the models already researched in `docs/FORUM_RESEARCH_5_10K.md` (segment B and compact cars
   in the 5 000–10 000 PLN budget). The next batch should follow a new, dated research
   document rather than guesswork.
3. Should `recommend_cars` remain advisory only, or may it apply a user-defined weighting of
   transparent criteria? — **Decided:** it may, and the applied weights plus every criterion
   value are returned so the ranking can be recomputed.

## Independent review (2026-12-03)

Plan A was reviewed against the rules in `AGENTS.md` (no fabricated values, no opaque scores,
deterministic offline tests, documented contract). The review found no critical issue and no
contract mismatch; the important findings were fixed in the same release:

- a criterion the source cannot support was scored as `0` instead of `null` (equipment and
  documentation) — a parse gap could now look like a negative fact about the car;
- the shortlist was cut before the detail pages were read, so the final criteria could only
  reorder the preselected subset — the two-stage selection is now documented and
  `skipped.droppedByCut` reports how many offers the cut dropped;
- `budget.searchRequests` reported the cached request count — both halves of the budget now
  count the source requests that were actually attempted;
- the weight schema rejected invalid overrides before the documented warning could be produced;
- HTTP `520` (Cloudflare origin error) recorded a permanent `removed` event;
- `get_market_position` labelled a cached detail read as `live_detail`;
- two corpus records were unreachable under the name used by their source (`Micra III`,
  `Corsa C/D`) — records may now declare `modelAliases`.

The minor findings were fixed as well: the tool count in the startup log, the error-detail
spread order, the `RESPONSE_TOO_LARGE` code for oversized responses, the absolute corpus path
in the health resource, the equipment word-boundary matching, the unknown event kind, the
"cheaper than N %" wording and the missing risks and checklist in the text summary.
