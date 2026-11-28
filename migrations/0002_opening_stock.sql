-- Apply with: wrangler d1 execute coffe-operations-v1 --file=migrations/0002_opening_stock.sql
-- Opening counts are recorded as StockMovements; current stock is derived from this append-only log.
CREATE TABLE IF NOT EXISTS stock_movements (
  id TEXT PRIMARY KEY,
  product TEXT NOT NULL,
  location TEXT NOT NULL CHECK (location IN ('debou', 'comptoir')),
  quantity INTEGER NOT NULL,
  kind TEXT NOT NULL
);
