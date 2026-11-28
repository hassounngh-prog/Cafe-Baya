-- Apply with: wrangler d1 execute coffe-operations-v1 --file=migrations/0003_sale_entries.sql
-- Append-only SaleEntry log. Each sale also writes a 'sale' StockMovement in stock_movements.
CREATE TABLE IF NOT EXISTS sale_entries (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  product TEXT NOT NULL,
  worker TEXT NOT NULL,
  shift TEXT NOT NULL CHECK (shift IN ('morning', 'afternoon')),
  recorded_at TEXT NOT NULL,
  unit_price_snapshot REAL NOT NULL,
  quantity INTEGER NOT NULL
);
