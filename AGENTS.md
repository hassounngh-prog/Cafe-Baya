# Coffe — Café Operations App

Internal café operations app. The repo currently holds documentation only — no application code or toolchain.

## Repo state

- No source code, package.json, pyproject.toml, Cargo.toml, go.mod, Makefile, CI configs, lockfiles, or tests.
- No build, test, lint, or dev-server commands exist. Do not invent them; add them here only when a toolchain is actually introduced.
- No env vars, ports, generated files, or credentials are defined.

## Required agent behavior in this repo

Load and apply these three skills at the start of every task here, without being asked:

1. `ponytail` — Hermes: `skill_view(name="ponytail:ponytail")`. Full level: smallest complete change, skip unrequested scope, finish the whole task, end with skipped/risk line.
2. `i-have-adhd` — Hermes: `skill_view(name="i-have-adhd")`. Action first, numbered steps, one concrete next action, no preamble/recap/closers.
3. `karpathy-guidelines` — Hermes: `skill_view(name="karpathy-guidelines")`. State assumptions, surface tradeoffs, minimum code, surgical edits, verifiable success criteria.

Non-Hermes agents: apply the same behaviors natively. If the skills conflict, keep all three; ponytail's final skipped/risk line stays.

## Pitfalls

- With no toolchain present, "run the tests" has no concrete command here. Check the repo before claiming any verification ran.

## Agent skills

### Issue tracker

Issues and specs live as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical roles, each with a same-named label: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one GLOSSARY.md and docs/adr/ at the repo root. See `docs/agents/domain.md`.
