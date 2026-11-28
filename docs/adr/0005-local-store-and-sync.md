# Local encrypted SQLite with append-only sync

Each device keeps SaleEntry records in SQLCipher-encrypted SQLite with keys in the Android Keystore, and syncs append-only batches with client-generated IDs and idempotency keys to D1. Entries are immutable and owned by one device, so there is no merge conflict to solve and no CRDT is needed. This protects a lost device without adding a server-side secret and keeps sync inspectable.
