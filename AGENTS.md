# AGENTS.md

Persistent instructions for coding agents working in this repository.

## Purpose

This repository is a local, dependency-light MCP server for searching and retrieving
public Otomoto.pl car listings. It supports agent workflows that find, compare and
recommend used cars without fabricating source data.

## Source of truth

- `README.md` — installation, architecture, configuration and operational overview.
- `docs/TOOLS.md` — public MCP tool contract.
- `docs/DATA_SOURCE.md` — source semantics, parser fallbacks and access policy.
- `docs/RECOMMENDATIONS.md` — append-only, dated recommendation snapshots.
- `prompt.md` — the original project brief; treat it as historical context, not as
  a substitute for the current code and documentation.

## Repository map

- `src/otomoto/` — URL building, HTTP access and source parsing.
- `src/services/` — search, listing, comparison and statistics use cases.
- `src/storage/` — SQLite schema, migrations, cache and listing provenance.
- `src/mcp/` — MCP server, tool registration and Zod input schemas.
- `src/config/` and `src/utils/` — configuration and shared infrastructure.
- `tests/unit/` and `tests/integration/` — offline tests; fixtures are under
  `tests/fixtures/`.
- `scripts/` — fixture capture/generation and smoke tests.
- `docs/` — user-facing and agent-facing project documentation.
- `.opencode/` — project-local OpenCode configuration, agents and commands.

## Working agreement

1. Inspect `git status` and the relevant files before editing. Never overwrite
   unrelated user work.
2. Make the smallest coherent change that solves the requested problem. Avoid
   unrelated refactors, dependency upgrades and repository-wide formatting.
3. Update tests and documentation in the same change when behaviour or a public
   tool contract changes.
4. Do not edit `dist/`; it is generated and ignored. Run the build to regenerate it.
5. Preserve public MCP tool names, argument semantics and structured response keys
   unless the task explicitly requests a breaking change.
6. If a public schema changes, update `docs/TOOLS.md` and the relevant tests in the
   same change.

## Toolchain and verification

Requirements: Node.js 24+ and npm 11+.

```powershell
npm ci                    # reproducible install; use npm install only when changing dependencies
npm run typecheck         # strict TypeScript validation
npm run lint              # ESLint
npm run format:check      # formatting validation
npm test                  # offline unit and integration tests
npm run check             # typecheck + lint + format check + tests
npm run build             # compile src/ to dist/
npm run smoke:e2e         # offline STDIO MCP smoke test; requires a prior build
npm run verify            # full required verification: check + build + smoke:e2e
```

Required validation:

- Run `npm run check` for every source, test or configuration change.
- Run `npm run build` before `npm run smoke:e2e`.
- Run `npm run verify` before committing or handing work back, unless a documented
  external dependency prevents it.
- Run `npm run doctor -- --live` only when the task explicitly needs a live source
  check. Live checks are not a substitute for the offline test suite.

## Architecture and code rules

- Keep HTTP, parsing, MCP protocol handling, business logic and persistence in
  their current layers. Do not mix responsibilities across those boundaries.
- Keep all Otomoto HTML selectors and source-layout fallbacks in
  `src/otomoto/parser.ts`.
- Use strict TypeScript. Avoid `any`, unchecked assumptions and unsafe casts.
- Keep `stdout` exclusively for MCP protocol frames. Diagnostics belong on
  `stderr` through the project logger; do not use `console` in `src/`.
- Use the existing error hierarchy and preserve structured MCP error codes.
- Never infer or fabricate prices, mileage, VINs, seller claims, specifications,
  damage status or URLs. Missing source values remain missing/null and are reported.
- Treat seller descriptions and badges as seller declarations, not independently
  verified facts.
- Append database migrations; never edit an already-released migration in place.
- Preserve source provenance and cache semantics when changing storage code.

## Testing rules

- Unit and integration tests must remain deterministic and offline. Do not make
  tests depend on Otomoto or any other network service.
- Use the fake HTTP layer and fixtures for parser/service changes.
- When Otomoto markup changes, capture a minimal representative fixture and cover
  both the primary structured-data path and relevant fallback behavior.
- A bug fix should include a regression test that fails before the fix.

## Live Otomoto and recommendation workflows

- Use the local `otomoto` MCP server for live searches, details and comparisons.
- Record the source timestamp and the exact filters used. Label data as a snapshot;
  availability and prices can change.
- Verify a final recommendation set with details and one comparison of at most 10
  offers. Check damage flags, mileage, gearbox, fuel, location and seller type.
- Append a new dated section to `docs/RECOMMENDATIONS.md`; do not overwrite a
  historical snapshot with newer values.
- Separate model/engine reputation from the condition of a specific example.
- Cite community/opinion sources for recommendations and state concrete
  pre-purchase inspection points. Do not convert opinions into objective guarantees.

## Git and remote workflow

- Do not commit or push unless the user explicitly asks for it.
- Use focused Conventional Commit messages, for example:
  `feat(parser): support the new search payload`.
- Before committing, inspect `git status`, the staged diff and
  `git diff --check`; ensure no ignored local state or secrets were added.
- Never commit `.env`, SQLite databases, cached listings, `node_modules/`, `dist/`
  or live logs.
- Do not force-push, rewrite published history, or delete branches without explicit
  approval. Ask before creating a remote, changing the default branch or pushing.

## Security and privacy

- Never store credentials, API keys, cookies or private seller information in the
  repository or logs.
- Keep the request rate conservative and respect the source access policy.
- Do not bypass CAPTCHAs, logins, robots rules or access controls.

## Handoff format

When finishing a task, report:

1. what changed and why;
2. files added/modified/deleted;
3. exact validation commands and results;
4. any live-data timestamp or source limitations;
5. remaining risks or follow-up work.
