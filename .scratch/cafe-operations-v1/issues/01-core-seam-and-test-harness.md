# 01: Core seam and test harness

**What to build:** A running Operations Core with one role-scoped interface that the dashboard, Android client and tests will all use. This ticket creates the TypeScript toolchain and a repeatable local test command; it proves the role boundary before any business behaviour is added.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The Operations Core exposes one role-scoped interface with Owner and Worker roles.
- [ ] `npm test` runs Core behaviour tests through an in-memory adapter with no UI, network or D1 involved.
- [ ] A test proves a Worker cannot reach an Owner command and an Owner cannot reach a Worker command.
- [ ] `npx wrangler dev` starts the local Worker without configuration errors.
