# Contributing

Thanks for improving the Otomoto MCP server. This guide covers local development,
validation, commits and pull requests. Coding agents should also read
[`AGENTS.md`](./AGENTS.md), which contains the authoritative repository rules.

## Prerequisites

- Node.js 24 or newer
- npm 11 or newer
- Git

## Local setup

```powershell
npm ci
npm run build
npm run verify
```

Use `npm install` only when intentionally changing dependencies; commit the updated
`package-lock.json` together with `package.json`.

The SQLite database is created under `data/` and is intentionally ignored. Copy
`.env.example` to `.env` only when local overrides are needed; `.env` is never
committed.

## Development workflow

1. Start from an up-to-date branch and inspect `git status`.
2. Make one focused change, including tests and relevant documentation.
3. Run `npm run check` while iterating.
4. Run `npm run verify` before committing.
5. Use `npm run doctor -- --live` only for an intentional live-source check.

The normal test suite is fully offline. Live requests are reserved for explicit
source validation and recommendation snapshots.

## Branches and commits

Use short, descriptive branch names, for example:

- `feature/search-city-filters`
- `fix/parser-sparse-details`
- `docs/agent-workflow`

Use Conventional Commit messages:

```text
feat: add a listing provenance field
fix: preserve unknown gearbox values
docs: document the recommendation snapshot format
test: cover sparse search payloads
refactor: isolate listing normalization
chore: update CI workflow
```

Keep commits focused. Do not mix generated files, dependency upgrades and unrelated
refactoring in the same commit.

## Pull request checklist

- [ ] The change is scoped and described in the PR.
- [ ] Tests cover the new or fixed behavior.
- [ ] `npm run verify` passes.
- [ ] Public MCP schemas, `docs/TOOLS.md` and examples remain consistent.
- [ ] No secrets, local databases, `dist/`, `node_modules/` or live logs are included.
- [ ] Live-data claims include their retrieval date and source limitations.
- [ ] Recommendation snapshots are appended rather than silently rewriting history.

## Live car recommendation changes

Recommendation documents must:

- use the local Otomoto MCP for live offers;
- record filters, retrieval time and direct offer URLs;
- distinguish seller declarations from independently verified facts;
- state model/engine reputation separately from the condition of an example;
- include concrete inspection risks before purchase;
- append a new dated section to `docs/RECOMMENDATIONS.md`.

## Reporting a bug

Include the command or tool call, expected and actual behaviour, Node/npm versions,
relevant structured error output, and a minimal reproduction. Redact personal data,
cookies, tokens and contact details from logs and screenshots.
