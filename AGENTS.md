# Coffe — Café Operations App

Internal café operations app. Workers record SaleEntries offline on Android; the Owner uses a React dashboard on Cloudflare Workers and D1.

## Repo state

- Source, tests, lockfiles and CI exist: TypeScript Core, Worker API, React dashboard, Kotlin Android client.
- Verification commands: `npm test`, `npm run typecheck`, `npm run typecheck:dashboard`, `npm run check:dashboard`.
- Migrations: `node scripts/apply-migrations.mjs --local` or `--remote`. Runtime secrets are set with Wrangler, never committed.

## Required agent behavior in this repo

Load and apply these three skills at the start of every task here, without being asked:

1. `ponytail` — Hermes: `skill_view(name="ponytail:ponytail")`. Full level: smallest complete change, skip unrequested scope, finish the whole task, end with skipped/risk line.
2. `i-have-adhd` — Hermes: `skill_view(name="i-have-adhd")`. Action first, numbered steps, one concrete next action, no preamble/recap/closers.
3. `karpathy-guidelines` — Hermes: `skill_view(name="karpathy-guidelines")`. State assumptions, surface tradeoffs, minimum code, surgical edits, verifiable success criteria.

Non-Hermes agents: apply the same behaviors natively. If the skills conflict, keep all three; ponytail's final skipped/risk line stays.

## Pitfalls

- Run `npm test` plus the relevant typechecks before claiming verification; CI runs the same gates before deploy.

## Agent skills

### Issue tracker

Issues and specs live as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical roles, each with a same-named label: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one GLOSSARY.md and docs/adr/ at the repo root. See `docs/agents/domain.md`.
