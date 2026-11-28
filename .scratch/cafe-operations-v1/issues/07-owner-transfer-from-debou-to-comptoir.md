# 07: Owner Transfer from Debou to Comptoir

**What to build:** The Owner can replenish the Comptoir explicitly from the dashboard when stock runs low. The Transfer is a human decision, not an automatic threshold, and it is fully recorded.

**Blocked by:** 04: Opening stock counts

**Status:** ready-for-agent

- [ ] Owner can record a Transfer moving an explicit quantity of one Product from Debou to Comptoir.
- [ ] The Transfer decreases Debou and increases Comptoir by that quantity and is recorded as a StockMovement.
- [ ] Workers cannot record a Transfer and no automatic low-stock threshold exists.
- [ ] Core seam tests cover the stock changes and StockMovement recording.
