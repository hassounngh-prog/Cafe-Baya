-- Apply with: wrangler d1 execute coffe-operations-v1 --file=migrations/0004_undo_entries.sql
-- An Undo is its own recorded action; quantity -1 cancels the unit, money and Comptoir stock.
CREATE TABLE IF NOT EXISTS undo_entries (
  id TEXT PRIMARY KEY,
  target_id TEXT NOT NULL UNIQUE,
  worker TEXT NOT NULL,
  product TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  unit_price_snapshot REAL NOT NULL,
  undone_at TEXT NOT NULL
);
