# Troubleshooting

## The MCP server fails to start

**Symptom:** `opencode mcp list` shows `✗ otomoto failed`, or OpenCode logs a spawn error.

**Checks**

```powershell
node --version                 # must be >= 24
Test-Path dist\index.js        # must be True
node dist\index.js             # starts and waits silently (that is correct)
```

- If `dist\index.js` is missing, run `npm run build`.
- If the path in `command` is wrong, use an absolute path with escaped backslashes:
  `"command": ["node", "F:\\LLM\\car-search\\dist\\index.js"]`.
- The process must not exit immediately. It blocks on STDIO. A clean exit means startup
  threw; run `npm run doctor` to see the underlying error.
- Nothing may be written to **stdout** except MCP protocol frames. All logs go to stderr.
  If you see log lines on stdout, the JSON-RPC stream is corrupted — report it as a bug.

## Node version mismatch

**Symptom:** `ERR_UNKNOWN_BUILTIN_MODULE` or a failure mentioning `node:sqlite`.

Node 24 is required because the server uses the built-in `node:sqlite` module. On older
Node versions, install Node 24 LTS, then reinstall:

```powershell
node --version
nvm install 24
nvm use 24
npm ci
npm run build
```

## Invalid configuration

**Symptom:** unexpected defaults, e.g. a very long timeout or wrong cache TTL.

The server validates every `OTOMOTO_MCP_*` variable. Invalid or out-of-range values fall
back to the default and print a warning to stderr:

```
[otomoto-mcp] config warning: OTOMOTO_MCP_TIMEOUT_MS="abc" is invalid; using 30000
```

Allowed ranges:

| Variable                              | Range                            |
| ------------------------------------- | -------------------------------- |
| `OTOMOTO_MCP_TIMEOUT_MS`              | 1000–300000                      |
| `OTOMOTO_MCP_MIN_REQUEST_INTERVAL_MS` | 0–120000                         |
| `OTOMOTO_MCP_REQUEST_JITTER_MS`       | 0–30000                          |
| `OTOMOTO_MCP_MAX_CONCURRENT_REQUESTS` | 1–8                              |
| `OTOMOTO_MCP_MAX_RETRIES`             | 0–5                              |
| `OTOMOTO_MCP_CACHE_TTL_*_MS`          | 0–86400000                       |
| `OTOMOTO_MCP_MAX_LISTINGS`            | 1–1000                           |
| `OTOMOTO_MCP_LOG_LEVEL`               | `ERROR`, `WARN`, `INFO`, `DEBUG` |

Run `npm run doctor` to print the effective configuration.

## STDIO connection failure

**Symptom:** OpenCode connects then immediately drops, or tool calls hang.

- Confirm the server speaks JSON-RPC on stdout by running the smoke test:
  `node scripts/e2e-smoke.mjs` (expects `initialize ok: otomoto-mcp`).
- Make sure nothing else writes to stdout in `command` (for example `echo` wrappers).
- Check `timeout.startup` in the OpenCode config; the default is 30 s. Use a larger value
  on a cold start:

  ```jsonc
  "mcp": { "timeout": { "startup": 45000 } }
  ```

- On Windows, prefer `node` from `PATH` over an absolute `node.exe` path so the runtime
  matches your shell.

## Tool arguments were rejected by the schema

**Symptom:** the MCP result has `isError: true`, a text message, and no
`structuredContent`.

- The MCP SDK validates arguments against the advertised Zod schema before the tool
  handler runs. These validation failures are text-only SDK error results and do not
  contain an application error `code` or `retryable` field.
- Check the reported field name and its schema bounds. Common examples are `pageSize`
  outside `1..50`, fewer than two or more than ten `compare_offers` URLs, an invalid URL
  string, or an enum value outside the advertised list.
- A syntactically valid but non-Otomoto URL passes schema validation and is rejected by
  the handler instead; that failure has structured content with code `INVALID_ARGUMENT`.

## HTTP 403 (Forbidden)

**Meaning:** Otomoto refused the request. This is a block, not a bug.

- The server returns a structured error with `code: "SOURCE_BLOCKED"`, `retryable: false`
  and `httpStatus: 403`.
- It does **not** retry, rotate proxies, or attempt to bypass anything.
- Block errors do not include listing data. An unexpired cache entry remains available
  only through a later non-forced call whose cache entry has not expired; the block error
  itself does not report cache contents.
- Raise `OTOMOTO_MCP_MIN_REQUEST_INTERVAL_MS` (e.g. `5000`) and lower concurrency to `1`.
- If the block persists, Otomoto has restricted automated access for your network. This is
  a source limitation, not a configuration error.

## HTTP 429 (Too Many Requests)

**Meaning:** rate limited.

- The current HTTP client treats `429` as transient. It retries with exponential backoff up
  to `OTOMOTO_MCP_MAX_RETRIES` and honours `Retry-After`, with each supplied delay capped
  at 30 seconds.
- If those attempts are exhausted, the tool returns `code: "SOURCE_BLOCKED"`,
  `retryable: false`, and `httpStatus: 429`.
- Slow down: increase `OTOMOTO_MCP_MIN_REQUEST_INTERVAL_MS` and set
  `OTOMOTO_MCP_MAX_CONCURRENT_REQUESTS=1`.
- Unexpired cached search results remain available while their cache TTL lasts; a block
  does not guarantee a stale-cache fallback.

## Timeout

**Symptom:** `code: "SOURCE_TIMEOUT"`, `retryable: true`.

- Increase `OTOMOTO_MCP_TIMEOUT_MS` (default 30000).
- The server retries a timed-out request up to `OTOMOTO_MCP_MAX_RETRIES` times. If the
  attempts are exhausted, `retryable: true` tells the MCP caller that another attempt may
  be appropriate; it does not guarantee success.
- If Otomoto is slow or unreachable, the error message states the timeout in ms.

## HTML parser failure

**Symptom:** `code: "PARSE_FAILURE"`, or `partial: true` in a search result.

- The server tries three sources in order: `__NEXT_DATA__` JSON, `listing-json-ld`, then
  semantic HTML selectors.
- A `PARSE_FAILURE` means none of them yielded data. Check `warnings` in the response for
  details (e.g. `Next.js payload (__NEXT_DATA__) present but not valid JSON`).
- Confirm the page is still reachable: open the reported `url` in a browser.
- Run `npm run doctor -- --live` to verify a live request succeeds.
- If the failure reproduces, capture a fresh fixture and add a parser test.

## Otomoto changes page structure

**Symptom:** parsing suddenly returns nothing or wrong values.

- Selectors are centralised in `src/otomoto/parser.ts`. Emotion CSS class hashes
  (`ooa-*`) are never used; only `data-testid`, `data-parameter` and semantic tags.
- Update fixtures:
  `node scripts/capture-fixtures.mjs` (requires network), then `npm test`.
- If the structured payload changed shape, update the interfaces in
  `src/otomoto/parser.ts` (`RawSearchNode`, `RawAdvertSearch`).
- `docs/DATA_SOURCE.md` documents the exact JSON shapes the parser expects.

## SQLite database locked

**Symptom:** `code: "DATABASE_FAILURE"`, or "database is locked" in stderr.

- The server uses WAL mode, `synchronous = NORMAL` and `busy_timeout = 5000`, and a single
  connection per process.
- Avoid running two server instances against the same `OTOMOTO_MCP_DB_PATH`. Use a
  different path per instance:

  ```jsonc
  "environment": { "OTOMOTO_MCP_DB_PATH": "F:\\LLM\\car-search\\data\\otomoto-a.db" }
  ```

- If the file is corrupted, stop the server, back it up, and delete it — it is only a
  cache and will be rebuilt:

  ```powershell
  Remove-Item data\otomoto.db, data\otomoto.db-wal, data\otomoto.db-shm -ErrorAction SilentlyContinue
  ```

- Ensure the directory exists and is writable (the server creates it if missing).

## Radius search was ignored or widened

**Symptom:** `city: "Lublin"` with `radiusKm` returns offers far outside the radius.

- Inspect the URL from `get_search_url`. The correct city segment is
  `miasto_lublin`, not plain `lublin`:
  `https://www.otomoto.pl/osobowe/.../miasto_lublin?...&search[dist]=100`.
- Use `city: "Lublin"` for the friendly form, or `citySlug: "miasto_lublin"` for the
  exact source form.
- A radius requires a city. Combining a city with a voivodeship is rejected because
  Otomoto's path semantics would otherwise apply only the broader region.

## Generation filter is rejected or returns no matches

`generation` requires both `make` and `model`; a generation-only request returns the
handler-generated structured error `INVALID_ARGUMENT`.

- For an exact source filter, pass the lowercase Otomoto generation ID, for example
  `gen-g20-2019`. Only IDs in the explicit `gen-...` form are sent as the source enum.
- A human label such as `G20/G21 (2019-)` is not sent as an invented source enum. It is
  matched locally against source-reported generation values and is listed in `postFilters`.
  The match is token-based, so `F30` does not match `F300`, and `/` separates
  alternatives: both `G20` and `G21` match `G20/G21`.
- Search cards do not always expose generation. A local label filter can therefore return
  no rows even when the source query has matches; inspect `warnings`, `postFilters`, and
  `sourceTotalCount` before treating that as proof that no generation exists.

## Body type was narrowed locally

`crossover` and `mpv` do not have verified exact public Otomoto body enums. They are
not silently mapped to `suv` and `minivan`; instead they are listed in `postFilters` and
matched locally against source-reported body types. Inspect `postFilters` to distinguish
an exact source filter from a local one.

## Fallback parser has no total

When `__NEXT_DATA__` is unavailable and JSON-LD or semantic HTML cards are used, those
formats expose only the rows on the current page, not a source-wide count. The response
therefore contains `sourceTotalCount: null` and `pagination: null`; it does not invent a
total from the number of observed rows.

## No listings returned

**Possible causes**

1. **Filters are too narrow.** Remove filters one at a time, or use `get_search_url` to
   inspect the generated URL.
2. **Genuinely no matches.** Otomoto reports `sourceTotalCount: 0` and the server returns
   an empty list — this is correct, not an error.
3. **Post-filtering removed everything.** `sellerType`, `query`, human generation labels,
   and friendly values with no exact Otomoto equivalent (e.g. `pickup`,
   `fuelType: other`, `gearbox: other`, `bodyType: crossover`, or `bodyType: mpv`) are
   applied locally; check `warnings` and `postFilters` in the response.
4. **Pagination beyond the end.** A page beyond the source's reported result count returns
   no rows. Pages inside the result range are virtual windows over 32-row source pages and
   are not offset twice.
5. **Source blocked.** Look for `code: "SOURCE_BLOCKED"` and `httpStatus`.
6. **Partial parse.** `partial: true` means Otomoto reported matches but parsing found
   no listing rows. It is a parse-degradation flag, not a promise of a partial row set;
   check `warnings` and treat it as a parsing issue.

## The response was rejected as too large

**Symptom.** A tool returns `isError: true` with `code: "RESPONSE_TOO_LARGE"` and a
message about the response size limit.

**Cause.** The structured response exceeded `OTOMOTO_MCP_MAX_RESPONSE_BYTES`
(default 2 000 000 bytes). The response is replaced by an error — it is never
truncated, so the payload always stays parseable.

**Fix.** Narrow the request: a smaller `pageSize`, fewer `urls` in
`enrich_offers`, a smaller `limit` in `recommend_cars`, or a narrower model query in
`get_model_insights`. Raise the limit only if the caller can handle a larger payload.

## The curated model insights are empty or missing

**Symptom.** `get_model_insights` returns `matched: 0` and a warning that no curated
insight is available.

**Cause.** The corpus covers only the models researched so far (see
`docs/FORUM_RESEARCH_5_10K.md`). An empty result means "nothing is curated for this
model", not "this model has no known issues".

**Fix.** Query a broader model name (a generation prefix matches, e.g. `Yaris` matches
`Yaris II`), or a name the record declares as an alias (`Micra III` finds the record
curated as `Micra K12`), or add a new, cited JSON file under `data/model-insights/`. A
record without a source URL and a date is rejected at load time and reported in
`warnings`; the `otomoto://health` resource shows the record count and the number of
rejected files.

## Cache seems stale

- Search: 5 min, details: 15 min, statistics: 10 min (configurable).
- Cached responses are always flagged: `cached: true` plus `cacheAgeMs`.
- Force fresh data with `forceRefresh: true` on any tool that supports it.
- Clear everything: stop the server and delete `data/otomoto.db`.

## Diagnostic commands

```powershell
node --version
npm run doctor                 # node, config, DB, MCP server
npm run doctor -- --live       # + one live Otomoto request
opencode mcp list              # connection status
node scripts/e2e-smoke.mjs     # MCP handshake + tools/list + one tool call
npm run smoke:live:workflow   # full buyer workflow against live Otomoto
npm run check                  # typecheck + lint + format + tests
```

`npm run smoke:live:workflow` starts a fresh `dist/index.js` (build first) and
runs search → details → market position → insights → recommendations → enrichment
→ comparison → price history against the live site. It writes its database to
`.tmp-live/` and prints a JSON summary on stdout.

If you still cannot connect, capture stderr from the server process and the output of
`opencode mcp list`, then file an issue with your Node version and OS.
