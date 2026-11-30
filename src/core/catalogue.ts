import type { Catalogue, Product } from './seam.ts';

// Minimal structural type: avoids a Workers-only SDK dependency in the seam.
export interface D1CatalogueStatement {
  bind(...values: unknown[]): {
    run(): Promise<unknown>;
    first<T>(): Promise<T | null>;
    all<T>(): Promise<{ results: T[] }>;
  };
  all<T>(): Promise<{ results: T[] }>;
}

export interface D1CatalogueDatabase {
  prepare(sql: string): D1CatalogueStatement;
}

export interface CatalogueStore {
  createCategory(name: string): Promise<void>;
  createProduct(input: Product): Promise<void>;
  renameProduct(currentName: string, newName: string): Promise<void>;
  changeUnitPrice(name: string, unitPrice: number): Promise<void>;
  catalogue(): Promise<Catalogue>;
}

const validPrice = (price: number): boolean => Number.isFinite(price) && price >= 0;

// D1 is the single catalogue source of truth, so every isolate reads the same Products and Categories.
export function createD1CatalogueStore(db: D1CatalogueDatabase): CatalogueStore {
  const read = async (): Promise<Catalogue> => {
    const [categories, products] = await Promise.all([
      db.prepare('SELECT name FROM categories ORDER BY rowid').all<{ name: string }>(),
      db.prepare('SELECT name, unit_price AS unitPrice, unit_label AS unitLabel, category FROM products ORDER BY rowid').all<Product>(),
    ]);
    return {
      categories: categories.results.map((row) => row.name),
      products: products.results,
    };
  };

  return {
    catalogue: read,
    async createCategory(name) {
      if (!name) throw new Error('Category name required');
      if ((await read()).categories.includes(name)) throw new Error('Category already exists');
      await db.prepare('INSERT INTO categories (name) VALUES (?)').bind(name).run();
    },
    async createProduct(input) {
      if (!input?.name || !input.unitLabel) throw new Error('Product name and unit label required');
      const { categories, products } = await read();
      if (products.some((item) => item.name === input.name)) throw new Error('Product already exists');
      if (!categories.includes(input.category)) throw new Error('Unknown category');
      if (!validPrice(input.unitPrice)) throw new Error('Invalid unit price');
      await db
        .prepare('INSERT INTO products (name, unit_price, unit_label, category) VALUES (?, ?, ?, ?)')
        .bind(input.name, input.unitPrice, input.unitLabel, input.category)
        .run();
    },
    async renameProduct(currentName, newName) {
      const { products } = await read();
      if (!products.some((item) => item.name === currentName)) throw new Error('Unknown product');
      if (!newName) throw new Error('Product name required');
      if (newName !== currentName && products.some((item) => item.name === newName)) {
        throw new Error('Product already exists');
      }
      const referenced = await Promise.all(
        ['sale_entries', 'undo_entries', 'stock_movements'].map((table) =>
          db
            .prepare(`SELECT 1 AS used FROM ${table} WHERE product = ? LIMIT 1`)
            .bind(currentName)
            .first<{ used: number }>(),
        ),
      );
      if (referenced.some(Boolean)) {
        throw new Error(`Product '${currentName}' is referenced by recorded history and cannot be renamed`);
      }
      await db.prepare('UPDATE products SET name = ? WHERE name = ?').bind(newName, currentName).run();
    },
    async changeUnitPrice(name, unitPrice) {
      const { products } = await read();
      if (!products.some((item) => item.name === name)) throw new Error('Unknown product');
      if (!validPrice(unitPrice)) throw new Error('Invalid unit price');
      await db.prepare('UPDATE products SET unit_price = ? WHERE name = ?').bind(unitPrice, name).run();
    },
  };
}
