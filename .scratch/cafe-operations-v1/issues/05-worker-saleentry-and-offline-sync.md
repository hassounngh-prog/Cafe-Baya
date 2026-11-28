# 05: Worker SaleEntry and offline sync

**What to build:** A Worker can tap a Product on their own Android device and record one unit even offline; the entry later appears remotely for the Owner. This is the main tracer bullet: one narrow path through device storage, sync, Core validation, stock deduction and dashboard visibility.

**Blocked by:** 04: Opening stock counts

**Status:** ready-for-agent

- [ ] Worker signs in on their own device and sees Product quantities only, with no Unit Price or money figures.
- [ ] One tap while offline creates one immutable SaleEntry locally; repeated taps create repeated SaleEntries, with no quantity picker, Order, Ticket or basket.
- [ ] A tap outside the Worker's assigned Shift is rejected.
- [ ] Entries sync append-only with client-generated IDs and idempotency keys; replaying the same batch does not duplicate SaleEntries.
- [ ] A synced SaleEntry snapshotted its Unit Price, deducts only its own Product from Comptoir, and its quantity is visible in the dashboard.
- [ ] Core seam tests cover Shift gating, one-tap immutability, Unit Price snapshot and Comptoir-only deduction; offline storage and sync timing are a manual device check.
