# Spec: Café Operations App V1

Status: ready-for-agent

## Problem Statement

The café owner and two on-duty Workers need to record product quantities quickly, even without internet, and later review reliable sales, stock, and money figures remotely. Today there is no app. The rules were gathered and sharpened in `V1_CONTEXT.md` and must be built without inventing extra business rules.

## Solution

Build a V1 app with a thin Kotlin Android client that records taps offline and a React 19 + Astryx dashboard, both talking to a TypeScript Operations Core on Cloudflare Workers with D1. The Core enforces rules behind one role-scoped interface, validates synced entries and derives all dashboard figures from recorded activity. No Order, basket, edit, or delete is introduced.

## User Stories

1. As a Worker, I want to tap a Product once so that one unit is recorded as a SaleEntry during my Shift.
2. As a Worker, I want repeated taps to add repeated units so that I can record several units without a quantity picker.
3. As a Worker, I want to use my own credential on my own device so that every SaleEntry is attributable to me.
4. As a Worker, I want entries blocked outside my assigned Shift window so that no one records sales when their Shift is not active.
5. As a Worker, I want to see quantities only so that I am not shown Unit Prices or money figures.
6. As a Worker, I want to record while offline so that connectivity never blocks the core workflow.
7. As a Worker, I want my offline SaleEntry records to sync when connectivity returns so that the Owner can see them remotely.
8. As a Worker, I want to Undo my own last SaleEntry within 2 minutes so that a wrong tap can be corrected quickly.
9. As a Worker, I want Undo blocked for another Worker's SaleEntry so that I cannot change someone else's record.
10. As a Worker, I want Undo blocked after 2 minutes so that corrections stay inside the short window.
11. As a Worker, I want Undo blocked after my Shift ends so that history is not altered afterwards.
12. As a Worker, I want the original SaleEntry to remain visible after an Undo so that full history is preserved.
13. As a Worker, I want the Undo recorded as an action so that the reversal is auditable.
14. As a Worker, I want an Undo to reverse the Comptoir stock deduction so that stock returns to its recorded level.
15. As a Worker, I want an Undo to reverse quantity and money figures so that reports stay accurate.
16. As an Owner, I want to create Products with a name, Unit Price, unit label and Category so that recording and reporting have a catalogue.
17. As an Owner, I want to rename a Product so that the catalogue can be maintained.
18. As an Owner, I want to change a Unit Price so that prices can be updated without rewriting past SaleEntry snapshots.
19. As an Owner, I want Categories to group Products so that I can filter the dashboard.
20. As an Owner, I want Categories with no attached rules so that grouping never changes pricing or stock behaviour.
21. As an Owner, I want to set opening stock counts once for Debou and Comptoir before the first SaleEntry so that V1 starts from known quantities.
22. As an Owner, I want opening counts to be immutable afterwards so that history stays reliable.
23. As an Owner, I want to record a Transfer from Debou to Comptoir with an explicit quantity so that counter stock can be replenished from storage.
24. As an Owner, I want every Transfer recorded as a StockMovement so that stock activity is reviewable.
25. As an Owner, I want no automatic low-stock threshold so that Transfers stay a human decision.
26. As an Owner, I want to manage credentials for the two Workers so that only assigned Workers can record.
27. As an Owner, I want to see money and quantity totals per Shift so that I can compare the morning and afternoon.
28. As an Owner, I want a Combined Total of money and quantity for a chosen date, summing the two Shifts that started that date, so that I can see the whole day.
29. As an Owner, I want stock quantities shown separately for Debou and Comptoir so that I know where stock sits.
30. As an Owner, I want a StockMovement list so that I can review every deduction, Undo, Transfer and opening count.
31. As an Owner, I want all figures derived from recorded activity so that no guessed numbers are shown.
32. As an Owner, I want to view the dashboard remotely when connected so that I can oversee the café away from it.
33. As an Owner, I want to be unable to create a SaleEntry so that recording stays with Workers.
34. As a system, I want all dates and times in Tunisia time so that Shift windows and Combined Total dates are unambiguous.
35. As a system, I want an append-only history with no edits or deletes so that full history is preserved.
36. As a system, I want a SaleEntry to deduct only its own Product from Comptoir so that no recipe assumptions are made.
37. As a system, I want a SaleEntry to snapshot its Unit Price so that later price edits leave past figures unchanged.
38. As a Worker, I want no Order, Ticket, basket or quantity picker so that entry stays one tap.
39. As a café, I want sit-in and takeaway left unrecorded so that no unasked fields are captured.
40. As a system, I want each Worker device's records stored locally and synced append-only so that offline work is never lost.

## Implementation Decisions

- The system has three deployments: a TypeScript Operations Core on Cloudflare Workers with D1, a React 19 + Astryx dashboard hosted by Cloudflare, and a thin Kotlin Android client with a local SQLite adapter.
- The Core exposes one role-scoped interface at a single seam; the dashboard and tests cross it. The Android client has a narrow tap-recording interface that queues entries locally; the Core validates entries and derives totals when they sync. This gives up one shared implementation across device and server in favour of debuggability (ADR-0004).
- Core commands include: record SaleEntry, undo own last SaleEntry, set opening stock counts, record Transfer, manage Products/Categories/Unit Prices/credentials. Core queries include: per-Shift totals, Combined Total for a date, stock by location, StockMovement list. Writer credentials cannot reach Owner commands; the Owner cannot record a SaleEntry.
- A SaleEntry is immutable: Product, one unit, Worker, timestamp in Tunisia time, and a snapshot of the Product's Unit Price. Repeated units are repeated taps — no quantity picker.
- History is append-only. An Undo is a recorded action reversing the original SaleEntry's Comptoir deduction, quantity and money effect; the original entry stays visible. No edit or delete exists.
- A Product is the stock item. Each Product has one stock quantity in Debou and one in Comptoir. Sales deduct Comptoir only, directly and without recipe or ingredient rules. Opening counts are set once by the Owner before the first SaleEntry. Only the Owner records Transfers from Debou to Comptoir.
- Sync is append-only in batches with client-generated IDs and idempotency keys, from encrypted local SQLite to D1; the dashboard reads D1 only. Offline records remain usable on the device until sync (ADR-0005).
- All dates and times, including Shift boundaries and Combined Total dates, use Tunisia time.
- Technology is settled: TypeScript on Workers with D1, React 19 + Astryx dashboard, Kotlin Android client, SQLCipher local store, Argon2 credential hashes (ADR-0003 to ADR-0006). Rust is not in V1; `rust-anything` remains a later migration aid.
- Existing ADRs are binding: one tap = one SaleEntry with no Order/Ticket (ADR-0001); append-only history with recorded Undo instead of delete or edit (ADR-0002).

## Testing Decisions

- A good test calls the Core's role-scoped interface through its public commands and queries and asserts externally observable behaviour. No test inspects D1 internals, sync internals, UI widgets, or private state.
- The only seam is the Core's role-scoped interface, with an in-memory adapter for tests. No UI or network is involved.
- The Operations Core is the module under test. Prior art: none — this repo currently holds documentation only.
- Behaviours to cover at the seam: Shift-window gating; one tap creating one immutable SaleEntry with a Unit Price snapshot; Comptoir-only deduction; Undo restricted to the Worker's own last entry, inside 2 minutes, while the Shift is open; original entry retained after Undo; Owner-only opening counts and Transfers; per-Shift totals and Combined Total for a date in Tunisia time; StockMovement list completeness.
- Writer client ergonomics (one tap, visible quantities only), offline sync timing and dashboard layout are manual checks; they are outside the single seam.

## Out of Scope

- Sit-in/takeaway tracking, Orders, Tickets, baskets, quantity pickers, and cash-drawer reconciliation.
- Editing or deleting history; the 2-minute Undo is the only correction path.
- Automatic stock thresholds, stock receiving, purchasing, wastage, corrections, or Transfers recorded by Workers.
- Ingredient, recipe or bill-of-material consumption, and categories with attached rules.
- Multiple café locations and non-cash payments.
- Choosing the actual product list, prices, unit labels, category names, opening quantities, which staff hold credentials, and the exact dashboard layout.

## Further Notes

- Source of truth for V1 behaviour: `V1_CONTEXT.md`; vocabulary: `GLOSSARY.md`; decisions: `docs/adr/`.
- This spec uses the glossary's canonical term Worker. `V1_CONTEXT.md` currently says Writer; the two names should be unified in a later cleanup.
- The git root is `C:\Users\asus` while this repo's docs live in `Desktop\Coffe`; re-root the repo before implementation starts, or `/implement` will commit from the wrong place.
