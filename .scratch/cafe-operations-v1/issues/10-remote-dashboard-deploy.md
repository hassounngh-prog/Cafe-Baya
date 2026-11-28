# 10: Remote dashboard deploy

**What to build:** The Owner can open the dashboard away from the café and the Worker's recorded SaleEntries reach it through the deployed Operations Core. CI deploys with a secret that never enters the repo or chat.

**Blocked by:** 08: Shift and Combined Total views, 09: StockMovement list

**Status:** ready-for-agent

- [ ] The Operations Core and dashboard deploy to Cloudflare with D1 bound.
- [ ] CI deploy uses CLOUDFLARE_API_TOKEN from Actions secrets; no token is in the repo or logs.
- [ ] A manual end-to-end check records a SaleEntry on a device and reads it in the remote dashboard.
