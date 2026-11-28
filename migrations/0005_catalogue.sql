-- Apply with: wrangler d1 execute coffe-operations-v1 --remote --file=migrations/0005_catalogue.sql
-- Categories and Products live in D1 so every Worker isolate reads the same catalogue.
CREATE TABLE IF NOT EXISTS categories (
  name TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS products (
  name TEXT PRIMARY KEY,
  unit_price REAL NOT NULL,
  unit_label TEXT NOT NULL,
  category TEXT NOT NULL REFERENCES categories(name)
);
