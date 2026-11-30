import type { SaleEntry, Undo } from './seam.ts';

// Minimal structural type: avoids a Workers-only SDK dependency in the seam.
export interface D1SaleStatement {
  bind(...values: unknown[]): D1SaleStatement;
  run(): Promise<unknown>;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
}

export interface D1SaleDatabase {
  prepare(sql: string): D1SaleStatement;
  batch(statements: D1SaleStatement[]): Promise<unknown[]>;
}

export interface SaleStore {
  // Returns false when the idempotency key was already synced; nothing is appended then.
  append(entry: SaleEntry): Promise<boolean>;
  // Returns false when this SaleEntry was already undone.
  appendUndo(undo: Undo): Promise<boolean>;
  entries(): Promise<SaleEntry[]>;
  undos(): Promise<Undo[]>;
  quantitiesByProduct(): Promise<{ product: string; quantity: number }[]>;
}

// The append-only log is the single source of truth for synced SaleEntry quantities.
export function createD1SaleStore(db: D1SaleDatabase): SaleStore {
  return {
    async append(entry) {
      const prior = await db
        .prepare('SELECT id FROM sale_entries WHERE idempotency_key = ? LIMIT 1')
        .bind(entry.idempotencyKey)
        .first<{ id: string }>();
      if (prior) return false;
      // The entry and its Comptoir stock movement land in one D1 batch transaction.
      await db.batch([
        db
          .prepare(
            'INSERT INTO sale_entries (id, idempotency_key, product, worker, shift, recorded_at, unit_price_snapshot, quantity) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          )
          .bind(
            entry.id,
            entry.idempotencyKey,
            entry.product,
            entry.worker,
            entry.shift,
            entry.recordedAt,
            entry.unitPriceSnapshot,
            entry.quantity,
          ),
        db
          .prepare('INSERT INTO stock_movements (id, product, location, quantity, kind) VALUES (?, ?, ?, ?, ?)')
          .bind(crypto.randomUUID(), entry.product, 'comptoir', -1, 'sale'),
      ]);
      return true;
    },
    async appendUndo(undo) {
      const prior = await db
        .prepare('SELECT id FROM undo_entries WHERE target_id = ? LIMIT 1')
        .bind(undo.targetId)
        .first<{ id: string }>();
      if (prior) return false;
      // The undo and its reversing stock movement land in one D1 batch transaction.
      await db.batch([
        db
          .prepare(
            'INSERT INTO undo_entries (id, target_id, worker, product, quantity, unit_price_snapshot, undone_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          )
          .bind(undo.id, undo.targetId, undo.worker, undo.product, undo.quantity, undo.unitPriceSnapshot, undo.undoneAt),
        db
          .prepare('INSERT INTO stock_movements (id, product, location, quantity, kind) VALUES (?, ?, ?, ?, ?)')
          .bind(crypto.randomUUID(), undo.product, 'comptoir', 1, 'undo'),
      ]);
      return true;
    },
    async entries() {
      const { results } = await db
        .prepare(
          'SELECT id, idempotency_key AS idempotencyKey, product, worker, shift, recorded_at AS recordedAt, unit_price_snapshot AS unitPriceSnapshot, quantity FROM sale_entries',
        )
        .all<SaleEntry>();
      return results;
    },
    async undos() {
      const { results } = await db
        .prepare(
          'SELECT id, target_id AS targetId, worker, product, quantity, unit_price_snapshot AS unitPriceSnapshot, undone_at AS undoneAt FROM undo_entries',
        )
        .all<Undo>();
      return results;
    },
    async quantitiesByProduct() {
      const { results } = await db
        .prepare(
          'SELECT product, SUM(quantity) AS quantity FROM (SELECT product, quantity FROM sale_entries UNION ALL SELECT product, quantity FROM undo_entries) GROUP BY product',
        )
        .all<{ product: string; quantity: number }>();
      return results;
    },
  };
}
