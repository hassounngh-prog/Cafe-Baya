import { buildTransferMovements, LOCATIONS } from './seam.ts';
import type { Location, OpeningCount, StockMovement } from './seam.ts';

// Minimal structural type: avoids a Workers-only SDK dependency in the seam.
export interface D1StockStatement {
  bind(...values: unknown[]): D1StockStatement;
  run(): Promise<unknown>;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
}

export interface D1StockDatabase {
  prepare(sql: string): D1StockStatement;
  batch(statements: D1StockStatement[]): Promise<unknown[]>;
}

export interface StockStore {
  setOpeningCount(product: string, location: Location, quantity: number): Promise<void>;
  transfer(product: string, quantity: number): Promise<void>;
  openingCounts(): Promise<OpeningCount[]>;
  stockMovements(): Promise<StockMovement[]>;
}

// Opening state derives from the append-only movement log, so opening counts are never edited in place.
export function createD1StockStore(db: D1StockDatabase): StockStore {
  return {
    async setOpeningCount(product, location, quantity) {
      if (!LOCATIONS.includes(location)) throw new Error('Invalid location');
      if (!Number.isInteger(quantity) || quantity < 0) throw new Error('Invalid opening count');
      const prior = await db
        .prepare('SELECT id FROM stock_movements WHERE product = ? AND location = ? LIMIT 1')
        .bind(product, location)
        .first<{ id: string }>();
      if (prior) throw new Error('Opening count already set or stock activity recorded');
      await db
        .prepare('INSERT INTO stock_movements (id, product, location, quantity, kind) VALUES (?, ?, ?, ?, ?)')
        .bind(crypto.randomUUID(), product, location, quantity, 'opening')
        .run();
    },
    async transfer(product, quantity) {
      // Two movements keep the log's one-location-per-row shape; one batch keeps them atomic.
      await db.batch(
        buildTransferMovements({ product, quantity }).map((movement) =>
          db
            .prepare('INSERT INTO stock_movements (id, product, location, quantity, kind) VALUES (?, ?, ?, ?, ?)')
            .bind(crypto.randomUUID(), movement.product, movement.location, movement.quantity, movement.kind),
        ),
      );
    },
    async openingCounts() {
      const { results } = await db
        .prepare('SELECT product, location, quantity FROM stock_movements WHERE kind = ?')
        .bind('opening')
        .all<OpeningCount>();
      return results;
    },
    async stockMovements() {
      const { results } = await db
        .prepare('SELECT product, location, quantity, kind FROM stock_movements')
        .all<StockMovement>();
      return results;
    },
  };
}
