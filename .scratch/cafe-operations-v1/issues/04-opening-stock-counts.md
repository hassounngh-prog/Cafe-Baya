# 04: Opening stock counts

**What to build:** The Owner can start V1 from known stock quantities by setting each Product's opening count in Debou and Comptoir once. This establishes the stock state that all later SaleEntry, Undo and Transfer activity changes.

**Blocked by:** 03: Product and Category catalogue

**Status:** ready-for-agent

- [ ] Owner can set an opening stock count for each Product in Debou and Comptoir before the first SaleEntry.
- [ ] An opening count cannot be edited once set; a later change is rejected.
- [ ] Each opening count is recorded as a StockMovement in the Core's recorded activity.
- [ ] The dashboard shows the opening state and offers no edit after it is set.
