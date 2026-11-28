# 09: StockMovement list

**What to build:** The Owner can review every stock change in one place: opening counts, sales deductions, Undo reversals and Transfers. The history stays append-only.

**Blocked by:** 06: Undo own last SaleEntry, 07: Owner Transfer from Debou to Comptoir

**Status:** ready-for-agent

- [ ] Dashboard lists every StockMovement: opening count, sales deduction, Undo reversal and Transfer.
- [ ] The list reflects recorded activity only; no entry in it can be edited or deleted.
- [ ] Core seam tests assert list completeness after an opening count, SaleEntry, Undo and Transfer.
