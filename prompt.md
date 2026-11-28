# Project: Otomoto MCP Server

## Role

Act as a senior TypeScript backend engineer, MCP specialist, web data engineer, and QA engineer.

Your task is to design, implement, test, and document a production-quality local MCP server for searching and retrieving publicly accessible car listings from Otomoto.pl.

The MCP server will be used primarily by OpenCode AI agents as part of a larger personal project called Car Hunter, which helps find, compare, evaluate, and monitor used cars in Poland.

Do not stop at proposing an architecture or writing a plan. Inspect the environment, investigate the data source, implement the application, run tests, resolve issues, and leave the project in a working state.

---

# 1. Main objectives

Build a locally running MCP server that provides reliable access to publicly accessible car listing data from Otomoto.

The application must:

- Search car listings using configurable filters.
- Retrieve listing details from a specific listing URL.
- Normalize listing data into a consistent schema.
- Support pagination where publicly available.
- Handle missing, malformed, or changed data gracefully.
- Avoid duplicate listings.
- Provide useful error messages to MCP clients.
- Minimize unnecessary requests to Otomoto.
- Be easy to install and run on Windows.
- Integrate with OpenCode through local STDIO transport.
- Never fabricate listing data, prices, VINs, mileage, specifications, or URLs.

The project should be free to run locally without paid API services, subscriptions, Docker, or cloud infrastructure.

---

# 2. Research phase — mandatory

Before implementation, investigate the current state of Otomoto.pl.

Do not assume that old scrapers, outdated GitHub repositories, API endpoints, HTML structures, or selector names still work.

Investigate:

- Current public search URLs.
- Search parameters and filters.
- Listing URL structure.
- Publicly accessible listing pages.
- Structured metadata embedded in HTML.
- JSON-LD data.
- Metadata and page hydration data.
- Pagination.
- Available technical specifications.
- Whether search results contain sufficient information to avoid opening every listing.
- Whether public access is restricted by robots.txt, terms, rate limits, CAPTCHA, authentication, or anti-bot mechanisms.

Prefer, in order:

1. Official documented APIs or permitted public data interfaces.
2. Public structured data embedded in HTML.
3. Public HTML parsing using stable selectors.
4. Other publicly accessible interfaces only when their use is permitted and technically appropriate.

Do not:

- Attempt to bypass CAPTCHA.
- Bypass authentication.
- Evade anti-bot protections.
- Rotate proxies to evade restrictions.
- Circumvent access controls.
- Access private user data.
- Use stolen, leaked, or unauthorized credentials.

If Otomoto blocks automated access, implement graceful failure, explain the limitation, and investigate permitted alternatives. Do not silently substitute another marketplace.

Document the research findings, source limitations, and chosen data acquisition strategy in `docs/DATA_SOURCE.md`.

---

# 3. Technology stack

Use the following stack:

- Node.js 24 LTS
- TypeScript
- npm
- `@modelcontextprotocol/sdk`
- Zod
- Cheerio, if HTML parsing is required
- Undici, or native Node.js fetch where appropriate
- Vitest
- SQLite using a lightweight, actively maintained Node.js SQLite library
- ESLint
- Prettier

Use current stable compatible package versions.

Avoid unnecessary dependencies.

Do not use Python.

Do not use Docker.

Do not use paid external APIs.

The server must work on Windows 10/11 and PowerShell.

---

# 4. Architecture

Use a modular architecture.

Suggested project structure:

otomoto-mcp/
├── src/
│ ├── index.ts
│ ├── server.ts
│ ├── config/
│ │ └── config.ts
│ ├── mcp/
│ │ ├── register-tools.ts
│ │ └── schemas.ts
│ ├── otomoto/
│ │ ├── client.ts
│ │ ├── search.ts
│ │ ├── details.ts
│ │ ├── parser.ts
│ │ ├── selectors.ts
│ │ ├── types.ts
│ │ └── url-builder.ts
│ ├── storage/
│ │ ├── database.ts
│ │ ├── migrations.ts
│ │ ├── listings-repository.ts
│ │ └── searches-repository.ts
│ ├── services/
│ │ ├── search-service.ts
│ │ ├── listing-service.ts
│ │ ├── comparison-service.ts
│ │ └── tracking-service.ts
│ ├── utils/
│ │ ├── retry.ts
│ │ ├── rate-limiter.ts
│ │ ├── normalize.ts
│ │ └── logger.ts
│ └── errors/
│ └── application-errors.ts
├── tests/
│ ├── unit/
│ ├── integration/
│ ├── fixtures/
│ └── mocks/
├── docs/
│ ├── DATA_SOURCE.md
│ ├── TOOLS.md
│ └── TROUBLESHOOTING.md
├── data/
├── .gitignore
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── eslint.config.js
├── README.md
└── opencode.example.json

Adjust the structure if necessary, but maintain clear separation of concerns.

The application must not mix:

- HTTP communication.
- HTML parsing.
- MCP protocol handling.
- Business logic.
- Database persistence.

---

# 5. Listing data model

Create a normalized listing model.

Every field should be optional when the source does not provide it.

Suggested model:

CarListing:

- id
- url
- title
- price
- currency
- priceNegotiable
- make
- model
- generation
- version
- year
- mileage
- fuelType
- engineCapacity
- powerHp
- transmission
- drivetrain
- bodyType
- color
- doors
- seats
- vin
- registration
- firstRegistration
- condition
- sellerType
- sellerName
- location
- voivodeship
- country
- description
- images
- equipment
- accidentInformation
- imported
- listingCreatedAt
- listingUpdatedAt
- retrievedAt
- source
- rawData

Requirements:

- Use proper types.
- Avoid stringly typed data where enums are appropriate.
- Preserve the original listing URL.
- Store prices as numeric values, not formatted strings.
- Store mileage as kilometers.
- Store engine capacity in cubic centimeters.
- Store power in horsepower.
- Preserve unknown fields where possible.
- Distinguish missing values from zero.
- Never infer a VIN from other data.
- Never fabricate a vehicle generation.
- Never treat seller claims as independently verified facts.

Create a normalized schema and Zod validation.

---

# 6. MCP tools

Implement the following MCP tools.

## Tool 1: search_offers

Search for car listings on Otomoto.

Parameters:

- query: optional string
- make: optional string
- model: optional string
- generation: optional string
- priceMin: optional number
- priceMax: optional number
- yearMin: optional integer
- yearMax: optional integer
- mileageMax: optional integer
- fuelType: optional enum
- bodyType: optional enum
- transmission: optional enum
- powerMin: optional integer
- powerMax: optional integer
- engineCapacityMin: optional integer
- engineCapacityMax: optional integer
- country: optional string
- voivodeship: optional string
- city: optional string
- sellerType: optional enum
- sortBy: optional enum
- sortOrder: optional enum
- page: optional integer
- pageSize: optional integer

Defaults:

- page = 1
- pageSize = 20
- maximum pageSize = 50

The tool must:

1. Validate input.
2. Convert filters into the appropriate public search URL or query.
3. Fetch results.
4. Parse available listings.
5. Normalize listing data.
6. Deduplicate results.
7. Return structured listings.
8. Return pagination metadata if available.
9. Return the actual URL used for the search.
10. Clearly report partial results if parsing or access is incomplete.

Do not claim a filter has been applied if the source does not support it.

If some filters can only be applied locally after fetching results, explicitly identify them as post-filtered.

---

## Tool 2: get_offer_details

Parameters:

- url: string

Requirements:

- Validate that the URL belongs to Otomoto.
- Reject invalid or unrelated domains.
- Fetch the public listing page.
- Parse all publicly accessible details.
- Return a normalized CarListing.
- Return the description.
- Return image URLs.
- Return equipment where available.
- Return seller information where publicly available.
- Include retrieval timestamp.
- Report unavailable fields rather than guessing.

---

## Tool 3: compare_offers

Parameters:

- urls: array of 2–10 Otomoto listing URLs

Requirements:

- Retrieve the listings, respecting rate limits.
- Normalize the results.
- Produce a comparison table-friendly structure.
- Compare:
  - Price.
  - Year.
  - Mileage.
  - Engine.
  - Power.
  - Transmission.
  - Fuel.
  - Body type.
  - Location.
  - Equipment.
  - Seller type.
- Identify missing data.
- Do not provide fabricated scores.

---

## Tool 4: get_search_url

Parameters:

- Same filters as search_offers.

Return:

- A valid Otomoto search URL.
- A readable summary of the applied filters.

This tool should work without fetching the page.

---

## Tool 5: get_listing_stats

Parameters:

- make
- model
- yearMin
- yearMax
- optional additional filters
- maxListings

Requirements:

- Retrieve listings using the existing search service.
- Calculate:
  - Number of observed listings.
  - Minimum price.
  - Maximum price.
  - Median price.
  - Average price.
  - Mileage median.
  - Price per year where useful.
- Clearly label the results as statistics from the observed sample.
- Do not imply that the sample represents the entire Polish market.
- Exclude invalid values from calculations.
- Explain when the sample is too small.

---

# 7. Data freshness

Data freshness is critical.

Otomoto listings may disappear or change.

Implement:

- `retrievedAt` timestamp.
- Listing URL.
- Optional content fingerprint.
- Detection of changed listing information when retrieving the same URL again.
- A reasonable local cache.
- A cache TTL configurable through environment variables.

Default cache behavior:

- Search results: 5 minutes.
- Listing details: 15 minutes.
- Search statistics: 10 minutes.

Do not return stale cached results without indicating that they are cached.

Support a `forceRefresh` option where appropriate.

---

# 8. SQLite persistence

Use SQLite for:

- Cached listings.
- Search history.
- Listing content fingerprints.
- Retrieval timestamps.

Database location:

- Default: `./data/otomoto.db`
- Allow overriding through environment variable `OTOMOTO_MCP_DB_PATH`.

Implement migrations.

Ensure:

- The database directory is created automatically.
- Database connections are properly closed.
- The database is not committed to Git.
- Concurrent access is handled safely.

Do not store unnecessary personal information about sellers.

---

# 9. HTTP client

Implement a robust HTTP client.

Requirements:

- Configurable request timeout.
- User-Agent configuration.
- Accept and language headers.
- Limited retries.
- Exponential backoff for transient failures.
- Respect Retry-After.
- Rate limiting.
- Abort requests on timeout.
- Clear error messages.

Do not implement aggressive parallel scraping.

Suggested default:

- Maximum 1 concurrent request.
- Minimum 2 seconds between requests.
- Randomized delay within a small, configurable range.
- Maximum 2 retries.
- Respect HTTP 429 and 503.

Do not retry indefinitely.

If the source blocks the request, report that the request was blocked.

Never attempt to bypass access controls or anti-bot mechanisms.

---

# 10. Parsing strategy

Parsing must be resilient.

Prefer:

1. JSON-LD.
2. Embedded structured metadata.
3. Known page hydration JSON.
4. Stable semantic HTML selectors.
5. Fallback selectors.

Requirements:

- Isolate selectors in one place.
- Avoid spreading HTML selectors throughout the project.
- Validate extracted data.
- Handle missing fields.
- Handle malformed JSON.
- Handle changes to page structure.
- Do not return an empty success response if parsing failed.

Use fixtures for parser tests.

Include sample HTML fixtures based on publicly accessible structure or synthetic HTML.

Clearly distinguish synthetic test fixtures from actual listing data.

---

# 11. MCP implementation

Use the official MCP TypeScript SDK.

Transport:

- STDIO.

The MCP server must:

- Start using `node dist/index.js`.
- Register all tools.
- Validate arguments with Zod.
- Return structured JSON content.
- Return human-readable summaries.
- Handle exceptions without crashing the process.
- Write logs only to stderr.
- Never write regular logs to stdout, because stdout is reserved for MCP protocol messages.

Implement tool error handling.

Example:

If Otomoto is unavailable:

Return a structured error stating:

- Source: Otomoto.
- Operation: search_offers.
- Reason: connection timeout, HTTP 403, HTTP 429, parsing failure, etc.
- Whether retry is appropriate.
- Whether cached data exists.

Do not return fabricated fallback listings.

---

# 12. Configuration

Support environment variables:

- OTOMOTO_MCP_TIMEOUT_MS
- OTOMOTO_MCP_MIN_REQUEST_INTERVAL_MS
- OTOMOTO_MCP_CACHE_TTL_SEARCH_MS
- OTOMOTO_MCP_CACHE_TTL_DETAILS_MS
- OTOMOTO_MCP_DB_PATH
- OTOMOTO_MCP_USER_AGENT
- OTOMOTO_MCP_LOG_LEVEL

Provide:

- `.env.example`
- Configuration validation.
- Safe defaults.

Do not require API keys.

Do not commit `.env`.

---

# 13. Testing

Use Vitest.

Write tests for:

### Unit tests

- URL builder.
- Filter validation.
- Data normalization.
- Currency parsing.
- Mileage parsing.
- Engine capacity parsing.
- Power parsing.
- Price statistics.
- Deduplication.
- Cache TTL.
- Rate limiter.
- Retry logic.

### Parser tests

- Valid listing HTML.
- Missing fields.
- Malformed JSON.
- Changed HTML structure.
- Empty search results.
- Invalid price.
- Multiple currencies.
- Missing images.

### Integration tests

- MCP server initialization.
- Tool registration.
- Tool parameter validation.
- Search service using mocked HTTP.
- Details service using mocked HTTP.
- SQLite persistence.
- Error handling.

Never make live Otomoto requests in automated tests.

Mock HTTP requests using fixtures.

Tests must be deterministic and offline.

---

# 14. Logging and diagnostics

Implement structured logging.

Levels:

- ERROR
- WARN
- INFO
- DEBUG

Do not log:

- Entire HTML pages.
- Cookies.
- Authorization headers.
- Private personal data.
- Secrets.

Create a diagnostic command or npm script that checks:

- Node version.
- Configuration.
- Database connectivity.
- MCP server initialization.
- Data source availability, using one low-impact request if permitted.

---

# 15. OpenCode integration

Create `opencode.example.json` with the correct local MCP configuration.

Example:

{
"$schema": "https://opencode.ai/config.json",
"mcp": {
"otomoto": {
"type": "local",
"command": [
"node",
"ABSOLUTE_PATH_TO_PROJECT/dist/index.js"
],
"enabled": true,
"timeout": 60000
}
}
}

Verify the current OpenCode MCP configuration format before finalizing the documentation.

Explain how to configure the path on Windows.

The server should not require Docker.

---

# 16. Documentation

Create a comprehensive README containing:

- Project overview.
- Requirements.
- Installation.
- Build.
- Development.
- Testing.
- Windows setup.
- OpenCode setup.
- Example MCP calls.
- Tool descriptions.
- Troubleshooting.
- Known limitations.
- Data source limitations.
- Ethical and responsible usage.

Create `docs/TOOLS.md` with detailed descriptions of every MCP tool and its parameters.

Create `docs/TROUBLESHOOTING.md` containing common issues:

- MCP server fails to start.
- Node version mismatch.
- Invalid configuration.
- STDIO connection failure.
- HTTP 403.
- HTTP 429.
- Timeout.
- HTML parser failure.
- Otomoto changes page structure.
- SQLite database locked.
- No listings returned.

---

# 17. Code quality

Requirements:

- Strict TypeScript.
- `strict: true`.
- No `any` unless justified and documented.
- Avoid unnecessary abstractions.
- Prefer readable code.
- Small, testable modules.
- Dependency injection where useful.
- No unused code.
- No dead code.
- No placeholder implementations.
- No fake API responses in production code.
- No hardcoded machine-specific paths.
- No secrets in the repository.

Run:

- TypeScript compilation.
- ESLint.
- Prettier check.
- Unit tests.
- Integration tests.

Resolve errors before finishing.

---

# 18. Development workflow

Follow this workflow:

## Phase 1 — Inspect

- Inspect the working directory.
- Check Node.js and npm versions.
- Inspect existing files.
- Determine whether the repository is empty or contains existing code.
- Do not overwrite existing work without understanding it.

## Phase 2 — Research

- Investigate the current public Otomoto data source.
- Validate the proposed data acquisition method.
- Document limitations.

## Phase 3 — Plan

Create a short implementation checklist.

## Phase 4 — Implement

Implement the application in incremental steps.

Do not stop after creating files.

## Phase 5 — Test

Run tests and static checks.

Fix failures.

## Phase 6 — Verify

Verify:

- Build succeeds.
- MCP server starts.
- MCP tools are registered.
- Tool schemas are valid.
- Tests pass.
- OpenCode configuration is documented.

If live access is blocked, do not claim that live searching works. Verify the MCP protocol independently and document the limitation.

## Phase 7 — Final report

Provide:

- Implemented features.
- Project structure.
- How to build.
- How to run.
- How to connect OpenCode.
- Available tools.
- Test results.
- Remaining limitations.
- Next recommended features.

---

# 19. Future extensibility

Keep the architecture ready for future tools, but do not implement unnecessary features now.

Potential future modules:

- OLX.
- Allegro Lokalnie.
- Car comparison.
- Listing monitoring.
- Price tracking.
- Search alerts.
- Duplicate detection across marketplaces.
- VIN analysis.
- CEPiK integration, only through permitted data sources.
- Vehicle reliability knowledge base.
- AI-assisted purchase evaluation.
- Ownership cost estimation.
- Negotiation assistance.
- Export to CSV/Excel.

Do not implement these features unless they are necessary for the initial MVP.

---

# 20. Definition of done

The task is complete only if:

- The project exists on disk.
- Dependencies are installed.
- TypeScript compiles.
- MCP server starts.
- All five tools are registered.
- Tests are written and pass.
- Documentation is complete.
- OpenCode integration is documented.
- No Docker is required.
- No paid service is required.
- No fake listings are used.
- Data source limitations are documented.

Start by inspecting the environment and researching Otomoto. Then implement the complete MVP.

Do not merely return code snippets or an architecture proposal. Work directly in the project directory and leave the application ready for local use.
