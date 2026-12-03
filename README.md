# Otomoto MCP Server

A local, dependency-light **Model Context Protocol (MCP)** server that searches and
retrieves publicly accessible car listings from **Otomoto.pl** (Poland's largest car
marketplace). Built for OpenCode AI agents as part of the _Car Hunter_ project.

- **No paid APIs, no Docker, no cloud, no API keys.**
- Reads only public pages and honours `robots.txt`.
- Uses Otomoto's own embedded structured data (`__NEXT_DATA__`) first, with
  JSON-LD and semantic HTML fallbacks.
- Normalises everything into one consistent `CarListing` model.
- Never fabricates prices, VINs, mileage, specifications or URLs.

Coding agents should start with [`AGENTS.md`](./AGENTS.md); contributor and review
workflows are documented in [`CONTRIBUTING.md`](./CONTRIBUTING.md).

---

## Requirements

| Requirement | Version                                               |
| ----------- | ----------------------------------------------------- |
| Node.js     | **24 LTS or newer** (uses the built-in `node:sqlite`) |
| npm         | 11 or newer                                           |
| OS          | Windows 10/11 (also works on Linux/macOS)             |

Verify:

```powershell
node --version   # v24.x
npm --version
```

---

## Installation

```powershell
git clone <your-repo> F:\LLM\car-search
cd F:\LLM\car-search
npm ci
npm run build
```

That's it. No Docker, no database server, no accounts.

---

## Build

```powershell
npm run build     # tsc -> dist/
npm start         # node dist/index.js  (STDIO MCP server)
```

For development with automatic TS execution:

```powershell
npm run dev       # tsx src/index.ts
```

---

## Development

```powershell
npm run typecheck     # strict TypeScript, no emit
npm run lint          # ESLint
npm run format        # Prettier write
npm run format:check  # Prettier check
npm test              # Vitest (unit + integration, fully offline)
npm run test:watch    # Vitest watch mode
npm run doctor        # environment/config/DB/MCP diagnostics
npm run doctor -- --live   # also performs one live request to Otomoto
npm run smoke:e2e     # offline STDIO MCP smoke test (build first)
npm run check         # typecheck + lint + format check + tests
npm run verify        # check + build + STDIO smoke test
```

The test suite is **deterministic and offline**: all HTTP is intercepted by a fake
`fetch`, and fixtures live under `tests/fixtures/`.

### Live workflow test

`npm run smoke:live:workflow` drives a complete buyer workflow against the real
Otomoto site over the real MCP protocol — search → details → market position →
model insights → recommendations → batch enrichment → comparison → price history.
It spawns a fresh `dist/index.js`, so it always exercises the current build (a
long-lived MCP client keeps serving the code it started with).

```powershell
npm run build
npm run smoke:live:workflow -- --city Lublin --radius 100 --max-price 30000 --limit 5
```

The script is opt-in and never runs in CI. It honours the server's own rate
limiter and retry policy, writes its SQLite state to `.tmp-live/`, prints a
human-readable trace on stderr and a JSON summary on stdout.

---

## Windows setup

1. Install Node.js 24 LTS from <https://nodejs.org> (the installer adds it to `PATH`).
2. Open **PowerShell** in the project folder.
3. Run `npm ci` then `npm run build`.
4. Confirm the build: `Test-Path dist\index.js` should print `True`.
5. Confirm the server starts:

   ```powershell
   node dist\index.js
   ```

   It waits on STDIO (no output on stdout). Press `Ctrl+C` to stop. All logs go to stderr.

6. Optional: copy `.env.example` to `.env` and adjust settings. The server also reads
   `OTOMOTO_MCP_*` environment variables directly.

> The server writes its SQLite database to `.\data\otomoto.db` by default. The `data/`
> directory is created automatically.

---

## OpenCode and agent setup

OpenCode V2 configures MCP servers under `mcp.servers` (see
<https://opencode.ai/docs/mcp-servers>). The repository already contains a portable
project configuration in [`.opencode/opencode.json`](./.opencode/opencode.json).
It uses paths relative to the repository, so a fresh clone only needs:

```powershell
npm ci
npm run build
```

OpenCode then discovers the configuration automatically. Verify the connection with:

```powershell
opencode mcp list
# ✓ otomoto  connected
```

Tools appear as `otomoto_search_offers`, `otomoto_get_offer_details`, etc. (or under
Code Mode as `tools.otomoto.*`). The project config also includes optional Voxcars
and Cardossier research servers. Its Docker-based OLX server is disabled by default;
enable it only when Docker Desktop is running.

### Option A — CLI

From the repository root:

```powershell
opencode mcp add otomoto -- node ".\dist\index.js"
opencode mcp list
```

### Option B — project configuration

Use the checked-in [`.opencode/opencode.json`](./.opencode/opencode.json). The
essential local server entry is:

```jsonc
{
  "type": "local",
  "command": ["node", "dist/index.js"],
  "cwd": ".",
  "environment": {
    "OTOMOTO_MCP_DB_PATH": "data/otomoto.db",
    "OTOMOTO_MCP_LOG_LEVEL": "INFO",
    "OTOMOTO_MCP_MIN_REQUEST_INTERVAL_MS": "2000",
  },
}
```

### Option C — global configuration

Copy [`opencode.example.json`](./opencode.example.json) into
`~/.config/opencode/opencode.json` and replace the relative command and working
directory with absolute paths for that machine. Use JSON double backslashes for
Windows paths, for example `F:\\LLM\\car-search`.

### Agent commands

The project configuration also provides reusable commands:

- `/verify` — run the complete offline verification workflow.
- `/review` — launch a read-only reviewer for the current diff.
- `/recommend-cars` — prepare a dated recommendation snapshot with the local MCP.

Repository-wide agent rules live in [`AGENTS.md`](./AGENTS.md), and the manual
contribution workflow lives in [`CONTRIBUTING.md`](./CONTRIBUTING.md).

---

## Example MCP calls

### Search

```json
{
  "make": "BMW",
  "model": "Seria 3",
  "priceMax": 90000,
  "fuelType": "diesel",
  "yearMin": 2015,
  "sortBy": "price",
  "sortOrder": "asc",
  "pageSize": 20
}
```

Returns normalised listings plus `url`, `sourceUrls`, `pagination`, requested/source filter
metadata, `postFilters`, `sourceTotalCount` and cache status.

### Search within a radius

```json
{
  "make": "Mazda",
  "model": "MX-5",
  "priceMax": 30000,
  "city": "Lublin",
  "radiusKm": 100
}
```

The server maps Lublin to Otomoto's canonical `miasto_lublin` path and emits
`search[dist]=100`. `page`/`pageSize` are virtual result windows over Otomoto's 32-row
source pages, so high pages do not skip rows.

### Details

```json
{ "url": "https://www.otomoto.pl/osobowe/oferta/bmw-seria-3-ID6Ik9jY.html" }
```

### Compare

```json
{
  "urls": [
    "https://www.otomoto.pl/osobowe/oferta/bmw-seria-3-ID6Ik9jY.html",
    "https://www.otomoto.pl/osobowe/oferta/bmw-seria-3-ID6IjZna.html"
  ]
}
```

### Build a URL (no network)

```json
{ "make": "Toyota", "model": "Corolla", "priceMin": 40000, "priceMax": 90000 }
```

### Statistics

```json
{ "make": "Toyota", "model": "Corolla", "yearMin": 2018, "maxListings": 50 }
```

---

## Tools

| Tool                  | Purpose                                                                      |
| --------------------- | ---------------------------------------------------------------------------- |
| `search_offers`       | Search listings with filters, pagination and structured results              |
| `get_offer_details`   | Fetch and normalise one listing by URL                                       |
| `compare_offers`      | Compare 2–10 listings across key dimensions                                  |
| `get_search_url`      | Build an Otomoto search URL without any request                              |
| `get_listing_stats`   | Descriptive statistics for an observed sample                                |
| `get_price_history`   | Lifecycle and price history observed by this server for one listing          |
| `get_market_position` | Percentile and quartiles of one listing inside a comparable cohort           |
| `enrich_offers`       | Resolve 2–10 listings into full details in one call                          |
| `get_model_insights`  | Cited, dated knowledge about a model from the curated corpus                 |
| `recommend_cars`      | Shortlist with transparent reasons, cited risks and a pre-purchase checklist |

The server also exposes the resource `otomoto://health` with the server version, cache
size, the last successful source observation and the configured limits.

Full parameter and result reference: [`docs/TOOLS.md`](./docs/TOOLS.md).
The planned and deferred work is split into two plans in
[`docs/ROADMAP.md`](./docs/ROADMAP.md).

Dated recommendation snapshots, including the live hatchback shortlist for the Lublin area,
are kept in [`docs/RECOMMENDATIONS.md`](./docs/RECOMMENDATIONS.md). The forum-based buyer's
guide for the 5 000–10 000 zł budget is in
[`docs/FORUM_RESEARCH_5_10K.md`](./docs/FORUM_RESEARCH_5_10K.md), and the fun-car research
for the 30 000 zł budget is in [`docs/FUN_CARS_30K.md`](./docs/FUN_CARS_30K.md). The
curated, cited model knowledge served by `get_model_insights` lives in
`data/model-insights/` and is described in
[`docs/DATA_SOURCE.md`](./docs/DATA_SOURCE.md).

---

## Architecture

```
src/
├── index.ts                  # STDIO entry point, stdout guard
├── config/config.ts          # env parsing + validation
├── mcp/
│   ├── register-tools.ts     # MCP server + 10 tool handlers + health resource
│   └── schemas.ts            # Zod schemas (validation + JSON Schema)
├── otomoto/
│   ├── client.ts             # HTTP: rate limit, retries, blocking detection
│   ├── listing-identity.ts   # canonical listing URL identity/dedupe
│   ├── url-builder.ts        # filters -> public search URL
│   ├── parser.ts             # __NEXT_DATA__ / JSON-LD / HTML fallbacks
│   └── types.ts              # normalised CarListing + Zod schema
├── services/                 # search, listing, comparison, statistics, history,
│                             # market position, enrichment, insights, recommendations
├── knowledge/                # curated model-insight corpus loader + schema
├── storage/                  # SQLite database, cache, listings, listing events
├── utils/                    # normalize, retry, rate-limiter, logger, fingerprint
└── errors/                   # structured error hierarchy

data/
└── model-insights/           # curated, cited, dated model knowledge (JSON)
```

Separation of concerns is strict: HTTP, parsing, MCP protocol, business logic and
persistence never mix. All HTML selectors live in `src/otomoto/parser.ts`.

### Data acquisition strategy

1. Fetch the public page with a configurable User-Agent.
2. Parse `__NEXT_DATA__` → `urqlState.advertSearch` (search) or `pageProps.advert`
   (details) — exact, layout-independent JSON.
3. Fall back to `listing-json-ld`.
4. Fall back to semantic HTML (`data-testid`, `data-parameter`).
5. Normalise into `CarListing`; never infer missing values.

See [`docs/DATA_SOURCE.md`](./docs/DATA_SOURCE.md) for the full research report.

---

## Configuration

| Variable                              | Default           | Purpose                         |
| ------------------------------------- | ----------------- | ------------------------------- |
| `OTOMOTO_MCP_TIMEOUT_MS`              | `30000`           | HTTP timeout                    |
| `OTOMOTO_MCP_MIN_REQUEST_INTERVAL_MS` | `2000`            | Minimum gap between requests    |
| `OTOMOTO_MCP_REQUEST_JITTER_MS`       | `750`             | Random extra delay              |
| `OTOMOTO_MCP_MAX_CONCURRENT_REQUESTS` | `1`               | Concurrency cap                 |
| `OTOMOTO_MCP_MAX_RETRIES`             | `2`               | Retries for transient failures  |
| `OTOMOTO_MCP_CACHE_TTL_SEARCH_MS`     | `300000`          | Search cache TTL (5 min)        |
| `OTOMOTO_MCP_CACHE_TTL_DETAILS_MS`    | `900000`          | Details cache TTL (15 min)      |
| `OTOMOTO_MCP_CACHE_TTL_STATS_MS`      | `600000`          | Statistics cache TTL (10 min)   |
| `OTOMOTO_MCP_DB_PATH`                 | `data/otomoto.db` | SQLite location                 |
| `OTOMOTO_MCP_USER_AGENT`              | Chrome UA         | Outgoing User-Agent             |
| `OTOMOTO_MCP_LOG_LEVEL`               | `INFO`            | `ERROR`/`WARN`/`INFO`/`DEBUG`   |
| `OTOMOTO_MCP_MAX_LISTINGS`            | `200`             | Cap for statistics samples      |
| `OTOMOTO_MCP_MAX_RESPONSE_BYTES`      | `2000000`         | Cap for one structured response |

Invalid or out-of-range values fall back to the default with a warning on stderr.

---

## Testing

```powershell
npm test
```

23 suites, 280 tests covering:

- URL builder (path/query mapping, sorting, post-filters, URL validation)
- Normalisers (Polish number formats, mileage, capacity, power, price, entities)
- Rate limiter (spacing, concurrency, release on error)
- Retry (backoff, Retry-After, max retries, abort)
- Parser (real Otomoto fixtures, synthetic valid/sparse/malformed/changed/empty cases)
- Statistics, fingerprints, config
- Integration: search/details/comparison/statistics services with a fake HTTP layer,
  SQLite persistence, cache TTL, and MCP server registration
- Integration: listing lifecycle and price history, market position, batch enrichment,
  the curated model-insight corpus and the recommendation service
- Contract tests for every MCP tool, the `otomoto://health` resource and the response
  size limit

No test touches the live network.

---

## Troubleshooting

See [`docs/TROUBLESHOOTING.md`](./docs/TROUBLESHOOTING.md) for the full guide. Quick
checks:

```powershell
node --version          # must be >= 24
npm run doctor          # config, DB, MCP server
npm run doctor -- --live
opencode mcp list
```

---

## Known limitations

- **No public seller-type filter.** Otomoto exposes no documented query parameter for
  private vs. business sellers, so `sellerType` is applied locally and reported as a
  post-filter.
- **No public free-text `q` parameter.** `query` is likewise matched locally against
  title/make/model/version/description.
- **VIN is usually hidden.** Otomoto only publishes a VIN when the seller opts in; the
  server reports it as missing rather than guessing.
- **Fallback totals are unknown.** If Otomoto's structured search payload is unavailable,
  JSON-LD/HTML rows are still returned but `sourceTotalCount` is `null` rather than
  guessing the total from the number of visible cards.
- **Sample statistics only.** `get_listing_stats` describes the listings it actually
  observed, not the whole Polish market.
- **Data source volatility.** Otomoto can change markup or block automated access. The
  server then returns a structured error (`SOURCE_BLOCKED`, `PARSE_FAILURE`) instead of
  fabricating data.
- **No anti-bot evasion.** CAPTCHAs, logins and access controls are never bypassed.

---

## Ethical and responsible usage

- Only publicly accessible pages are read; nothing behind authentication is touched.
- Requests are throttled (1 concurrent, 2 s spacing by default) and cached locally.
- No private seller fields are extracted or retained: the raw advert payload is not stored,
  and only the public display name, public location and seller-published description are
  kept. Seller-authored descriptions can themselves contain contact text; the server does
  not extract or separately index that text.
- Listing content remains the property of its authors; Otomoto's terms apply to any use
  of the data.
- If Otomoto blocks access, the server reports it and stops rather than working around it.

---

## Project layout

```
.
├── .github/            # CI workflow and pull-request template
├── .opencode/          # project MCP config, agents and commands
├── docs/{DATA_SOURCE,TOOLS,TROUBLESHOOTING,ROADMAP,RECOMMENDATIONS,FORUM_RESEARCH_5_10K,FUN_CARS_30K}.md
├── scripts/            # fixture generation + smoke tests (not shipped)
├── src/
├── tests/{unit,integration,fixtures,mocks}
├── data/
│   ├── model-insights/ # curated, cited model knowledge (version-controlled)
│   └── *.db            # runtime SQLite database (git-ignored)
├── .env.example
├── AGENTS.md           # persistent coding-agent instructions
├── CONTRIBUTING.md     # human/agent contribution workflow
├── opencode.example.json
├── eslint.config.js
├── tsconfig.json
├── vitest.config.ts
└── package.json
```

## License

Personal project. Respect Otomoto's terms of service and robots.txt.
