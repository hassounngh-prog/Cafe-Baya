# Issue tracker: Local Markdown

Issues and specs for this repo live as markdown files in `.scratch/`.

## Conventions

- One feature per directory: `.scratch/<feature-slug>/`
- Spec: `.scratch/<feature-slug>/spec.md`
- Tickets: `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from 01, one file per ticket
- Triage state: a `Status:` line near the top of each issue file
- Comments append under `## Comments`

## Skill operations

- Publish to tracker: create a new file under `.scratch/<feature-slug>/`
- Fetch a ticket: read the referenced file path

## Wayfinding (`/wayfinder`)

- Map: `.scratch/<effort>/map.md`
- Child tickets: `.scratch/<effort>/issues/NN-<slug>.md` with `Type:` and `Blocked by:` lines
- Claim: set `Status: claimed` and save before work
- Resolve: append `## Answer`, set `Status: resolved`, add a pointer to the map's Decisions-so-far
