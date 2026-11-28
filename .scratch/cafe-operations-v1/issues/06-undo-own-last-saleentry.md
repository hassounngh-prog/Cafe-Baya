# 06: Undo own last SaleEntry

**What to build:** A Worker can correct a wrong tap quickly without editing history. The correction is itself recorded and reverses the quantity, money and stock effect while the original SaleEntry stays visible.

**Blocked by:** 05: Worker SaleEntry and offline sync

**Status:** ready-for-agent

- [ ] Worker can Undo only their own most recent SaleEntry while their Shift is open and within 2 minutes of that entry.
- [ ] Undo is refused for another Worker's SaleEntry, after 2 minutes, and after the Shift ends.
- [ ] The original SaleEntry stays visible; the Undo is recorded in history and reverses quantity, money and the Comptoir deduction.
- [ ] Core seam tests cover each refusal case and the reversal; a device check confirms the Worker's Undo action.
