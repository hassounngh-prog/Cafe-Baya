# Café Operations App — V1 Context

## 1. Product Purpose

One café, internal use. Workers record product quantities on their own Android devices during their shift; the Owner reviews sales, quantities, and money in a remote dashboard. This is not a platform for multiple businesses.

All dates and times in the app are Tunisia time.

## 2. Operating Context

- One physical location.
- Two fixed shifts: morning 06:00–14:00, afternoon 14:00–22:00, Tunisia time.
- Four staff. Two of them are Workers (one per shift), each with their own credential and device. The other two staff do not use the app.
- Sit-in and takeaway are service modes of the café but are not recorded in V1.
- Payments are cash-only. Workers see quantities only; money figures appear only in the dashboard.

## 3. People and Access

### Owner

Uses the remote dashboard. May read all views and write products, categories, prices, unit labels, opening stock counts, Transfers, and credentials. Cannot create a SaleEntry.

### Worker

A staff member with their own credential on their own device. Records product quantities during their assigned Shift window only. Sees quantities, never Unit Prices or money totals. May Undo only their own last SaleEntry within 2 minutes.

## 4. SaleEntry Recording

- One tap creates one immutable SaleEntry: Product, one unit, Worker, timestamp, and a snapshot of the Product's Unit Price.
- Additional units mean additional taps. There is no quantity picker.
- No Order, Ticket, basket, or service-type field exists in V1.
- Entries are blocked outside the Worker's assigned Shift window.
- The Android app remains usable without an internet connection.

## 5. History and Undo

- The full history is append-only: no record is edited or deleted.
- A Worker may Undo only their own most recent SaleEntry, within 2 minutes of that entry and while their Shift is still open.
- An Undo is recorded as an action in the history. It reverses the quantity, money, and stock effect of the original entry; the original entry remains visible.

## 6. Products, Categories, and Prices

- A Product has a name, a Unit Price, a unit label (e.g. cup, piece), and a Category.
- A Category groups Products, e.g. "coffee" groups expresso, cappuccino, and direct. It is used for grouping and filtering only; no pricing, stock, or workflow rules attach to it.
- The Owner sets one Unit Price per Product. Each SaleEntry snapshots the Unit Price at recording time, so later price changes never alter past figures.

## 7. Stock

- Stock is tracked separately in two locations: Debou (storage, holding most stock) and Comptoir (the counter used for service).
- A Product is itself the stock item: it has one stock quantity in Debou and one in Comptoir. There is no separate ingredient or recipe catalogue.
- Sales deduct from Comptoir only. Deductions are direct: a SaleEntry deducts only the Product recorded on it, with no automatic ingredient or recipe consumption.
- The Owner sets opening stock counts once, before the first SaleEntry. They cannot be edited later.
- The Owner records a Transfer from the dashboard to move an explicit quantity from Debou to Comptoir. There is no automatic low-stock threshold and no stock receiving, purchasing, wastage, or correction workflow.
- A StockMovement records every sales deduction, Undo reversal, Transfer, and opening stock count, so stock activity can be reviewed later.

## 8. Connectivity and Sync

- Each Worker device stores its own SaleEntry records locally and remains usable offline.
- When connectivity is available, entries sync append-only to a central store. The dashboard reads the central store only.
- Remote dashboard access requires connectivity.

## 9. Dashboard

Four views only:

- Money and quantity totals per Shift.
- A Combined Total of money and quantity for a chosen date: the sum of the two Shifts that started on that date.
- Stock quantities by location (Debou and Comptoir).
- The StockMovement list.

All figures come from recorded activity. No guessed or fabricated figures are shown.

## 10. V1 Scope Boundaries

V1 is limited to the rules above. In particular, V1 does not include:

- Sit-in/takeaway tracking, Orders, Tickets, baskets, quantity pickers, or cash-drawer reconciliation.
- Editing or deleting recorded history; the 2-minute Undo is the only correction path.
- Automatic stock thresholds, stock receiving, purchasing, wastage, corrections, or Transfers recorded by Workers.
- Ingredient, recipe, or bill-of-material consumption rules.
- Categories with attached rules.
- More than one café location, or non-cash payments.

## 11. Details Still Open

These are business data or implementation choices, not V1 rules:

- The actual product list, prices, unit labels, category names, and opening stock quantities.
- Which two staff members hold the Worker credentials.
- Technology, storage, sync and credential choices are recorded in `docs/adr/`; this document stays free of implementation detail.
- Exact dashboard layout.

Anything not stated above is not a V1 requirement.
