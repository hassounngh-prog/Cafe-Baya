import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createD1CatalogueStore, type D1CatalogueDatabase } from './catalogue.ts';

type HistoryTable = 'sale_entries' | 'undo_entries' | 'stock_movements';

function catalogueDb(history: Partial<Record<HistoryTable, string[]>> = {}) {
  const products = [{ name: 'expresso', unitPrice: 2, unitLabel: 'cup', category: 'coffee' }];
  const used: Record<HistoryTable, string[]> = {
    sale_entries: history.sale_entries ?? [],
    undo_entries: history.undo_entries ?? [],
    stock_movements: history.stock_movements ?? [],
  };
  const db: D1CatalogueDatabase = {
    prepare(sql) {
      const withValues = (values: unknown[]) => ({
        async run() {
          if (sql.startsWith('UPDATE products SET name')) {
            const [newName, currentName] = values as [string, string];
            const product = products.find((item) => item.name === currentName);
            if (product) product.name = newName;
          }
        },
        async first<T>(): Promise<T | null> {
          const table = (Object.keys(used) as HistoryTable[]).find((name) =>
            sql.startsWith(`SELECT 1 AS used FROM ${name}`),
          );
          if (table) return (used[table].includes(String(values[0])) ? { used: 1 } : null) as T;
          return null;
        },
        async all<T>() {
          return { results: [] as T[] };
        },
      });
      return {
        bind: (...values: unknown[]) => withValues(values),
        async all<T>() {
          if (sql.startsWith('SELECT name FROM categories')) return { results: [{ name: 'coffee' }] as T[] };
          if (sql.startsWith('SELECT name, unit_price')) return { results: products.map((p) => ({ ...p })) as T[] };
          return { results: [] as T[] };
        },
      };
    },
  };
  return { db, products };
}

test('renameProduct is rejected when the name appears in any recorded history table', async () => {
  for (const table of ['sale_entries', 'undo_entries', 'stock_movements'] as const) {
    const { db, products } = catalogueDb({ [table]: ['expresso'] });
    await assert.rejects(
      () => createD1CatalogueStore(db).renameProduct('expresso', 'espresso'),
      /recorded history/,
    );
    assert.equal(products[0].name, 'expresso', table);
  }
});

test('renameProduct succeeds when the name has no recorded history', async () => {
  const { db, products } = catalogueDb();
  await createD1CatalogueStore(db).renameProduct('expresso', 'espresso');
  assert.equal(products[0].name, 'espresso');
});
