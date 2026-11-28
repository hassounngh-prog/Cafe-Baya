# 02: Owner credentials and role access

**What to build:** The Owner can sign in remotely and create the two Worker credentials, so every later action is attributable to a real role. Credentials are stored safely and role boundaries hold at the Core seam.

**Blocked by:** 01: Core seam and test harness

**Status:** ready-for-agent

- [ ] Owner can sign in on the dashboard with a credential stored as an Argon2 hash in D1 and receives a short-lived token.
- [ ] Owner can create two Worker credentials, and each Worker can sign in on their own device.
- [ ] A Worker token cannot reach Owner commands; an Owner token cannot record a SaleEntry.
- [ ] Core seam tests cover the role boundaries; no password or token is written to the repo or logs.
