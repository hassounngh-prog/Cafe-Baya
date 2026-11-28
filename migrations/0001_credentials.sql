-- Apply with: wrangler d1 execute coffe-operations-v1 --file=migrations/0001_credentials.sql
CREATE TABLE IF NOT EXISTS credentials (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'worker')),
  password_hash TEXT NOT NULL
);
