-- Apply with: wrangler d1 execute coffe-operations-v1 --remote --file=migrations/0007_auth_rate_limit.sql
-- One row per failed sign-in; the Worker counts recent rows per IP+username and deletes them on success.
CREATE TABLE IF NOT EXISTS auth_sign_in_failures (
  ip TEXT NOT NULL,
  username TEXT NOT NULL,
  failed_at INTEGER NOT NULL
);
