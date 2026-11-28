# Operations Core interface at one seam

The server-side Operations Core exposes one role-scoped interface at a single seam, used by the dashboard and crossed by tests through an in-memory adapter. The Android client has a narrow tap-recording interface and queues entries offline; the Core validates entries and derives totals when they sync. This deliberately gives up one shared implementation on device and server in exchange for debuggability; small client-side rule drift is the accepted risk.
