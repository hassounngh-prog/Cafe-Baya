import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from './index.ts';
import { createD1CatalogueStore, type CatalogueStore, type D1CatalogueDatabase } from '../core/catalogue.ts';
import {
  createSignInRateLimiter,
  type CredentialRecord,
  type D1CredentialDatabase,
  SIGN_IN_FAILURE_LIMIT,
  SIGN_IN_WINDOW_MS,
} from '../core/credentials.ts';
import { createD1SaleStore, type D1SaleDatabase } from '../core/sales.ts';
import { createD1StockStore, type D1StockDatabase } from '../core/stock.ts';
import { buildSaleEntry, type Role, type Shift } from '../core/seam.ts';

// Minimal D1 stub: credentials are inserted/looked up by username; stock counts are an append-only movement log.
type Movement = { id: string; product: string; location: string; quantity: number; kind: string };
type ProductRow = { name: string; unitPrice: number; unitLabel: string; category: string };
type Sale = {
  id: string;
  idempotencyKey: string;
  product: string;
  worker: string;
  shift: string;
  recordedAt: string;
  unitPriceSnapshot: number;
  quantity: number;
};
type Undo = {
  id: string;
  targetId: string;
  worker: string;
  product: string;
  quantity: number;
  unitPriceSnapshot: number;
  undoneAt: string;
};

function fakeD1(failOwnerInsert = false): D1CredentialDatabase & D1StockDatabase & D1SaleDatabase & D1CatalogueDatabase & { batches: { sql: string }[][] } {
  const credentials = new Map<string, CredentialRecord>();
  let failSeed = failOwnerInsert;
  const movements: Movement[] = [];
  const sales: Sale[] = [];
  const undos: Undo[] = [];
  const failures: { ip: string; username: string; failedAt: number }[] = [];
  const categories: string[] = [];
  const products: ProductRow[] = [];
  const statement = (sql: string, values: unknown[]) => ({
    sql,
    bind(...next: unknown[]) {
      return statement(sql, next);
    },
    async run() {
      if (sql.startsWith('INSERT INTO credentials')) {
        if (failSeed) {
          failSeed = false;
          throw new Error('seed unavailable');
        }
        const [id, username, role, passwordHash, shift] = values as [string, string, Role, string, Shift | null];
        credentials.set(username, { id, username, role, passwordHash, ...(shift ? { shift } : {}) });
      } else if (sql.startsWith('INSERT INTO categories')) {
        categories.push(values[0] as string);
      } else if (sql.startsWith('INSERT INTO products')) {
        const [name, unitPrice, unitLabel, category] = values as [string, number, string, string];
        products.push({ name, unitPrice, unitLabel, category });
      } else if (sql.startsWith('UPDATE products SET name')) {
        const [newName, currentName] = values as [string, string];
        const product = products.find((item) => item.name === currentName);
        if (product) product.name = newName;
      } else if (sql.startsWith('UPDATE products SET unit_price')) {
        const [unitPrice, name] = values as [number, string];
        const product = products.find((item) => item.name === name);
        if (product) product.unitPrice = unitPrice;
      } else if (sql.startsWith('INSERT INTO stock_movements')) {
        const [id, product, location, quantity, kind] = values as [string, string, string, number, string];
        movements.push({ id, product, location, quantity, kind });
      } else if (sql.startsWith('INSERT INTO sale_entries')) {
        const [id, idempotencyKey, product, worker, shift, recordedAt, unitPriceSnapshot, quantity] = values as [
          string, string, string, string, string, string, number, number,
        ];
        sales.push({ id, idempotencyKey, product, worker, shift, recordedAt, unitPriceSnapshot, quantity });
      } else if (sql.startsWith('INSERT INTO undo_entries')) {
        const [id, targetId, worker, product, quantity, unitPriceSnapshot, undoneAt] = values as [
          string, string, string, string, number, number, string,
        ];
        undos.push({ id, targetId, worker, product, quantity, unitPriceSnapshot, undoneAt });
      } else if (sql.startsWith('INSERT INTO auth_sign_in_failures')) {
        const [ip, username, failedAt] = values as [string, string, number];
        failures.push({ ip, username, failedAt });
      } else if (sql.startsWith('DELETE FROM auth_sign_in_failures')) {
        const [ip, username] = values as [string, string];
        for (let i = failures.length - 1; i >= 0; i--) {
          if (failures[i].ip === ip && failures[i].username === username) failures.splice(i, 1);
        }
      }
      return undefined;
    },
    async first<T>() {
      if (sql.startsWith('SELECT id, username')) {
        const row = credentials.get(values[0] as string);
        return (row ? { ...row } : null) as T;
      }
      if (sql.startsWith('SELECT id FROM stock_movements')) {
        const [product, location] = values as [string, string];
        const row = movements.find((movement) => movement.product === product && movement.location === location);
        return (row ? { id: row.id } : null) as T;
      }
      if (sql.startsWith('SELECT id FROM sale_entries')) {
        const row = sales.find((sale) => sale.idempotencyKey === values[0]);
        return (row ? { id: row.id } : null) as T;
      }
      if (sql.startsWith('SELECT id FROM undo_entries')) {
        const row = undos.find((undo) => undo.targetId === values[0]);
        return (row ? { id: row.id } : null) as T;
      }
      if (sql.startsWith('SELECT COUNT(*) AS count FROM auth_sign_in_failures')) {
        const [ip, username, cutoff] = values as [string, string, number];
        const count = failures.filter(
          (failure) => failure.ip === ip && failure.username === username && failure.failedAt > cutoff,
        ).length;
        return { count } as T;
      }
      const historyTable = ['sale_entries', 'undo_entries', 'stock_movements'].find((table) =>
        sql.startsWith(`SELECT 1 AS used FROM ${table}`),
      );
      if (historyTable) {
        const rows = historyTable === 'sale_entries' ? sales : historyTable === 'undo_entries' ? undos : movements;
        return (rows.some((row) => row.product === values[0]) ? { used: 1 } : null) as T;
      }
      return null as T;
    },
    async all<T>() {
      if (sql.startsWith('SELECT name FROM categories')) {
        return { results: categories.map((name) => ({ name })) as T[] };
      }
      if (sql.startsWith('SELECT name, unit_price AS unitPrice')) {
        return { results: products.map((product) => ({ ...product })) as T[] };
      }
      if (sql.startsWith('SELECT id, idempotency_key')) {
        return { results: sales.map((sale) => ({ ...sale })) as T[] };
      }
      if (sql.startsWith('SELECT id, target_id AS targetId')) {
        return { results: undos.map((undo) => ({ ...undo })) as T[] };
      }
      if (sql.startsWith('SELECT product, SUM(quantity)')) {
        const totals = new Map<string, number>();
        for (const sale of sales) totals.set(sale.product, (totals.get(sale.product) ?? 0) + sale.quantity);
        for (const undo of undos) totals.set(undo.product, (totals.get(undo.product) ?? 0) + undo.quantity);
        return { results: [...totals].map(([product, quantity]) => ({ product, quantity })) as T[] };
      }
      if (sql.startsWith('SELECT product, location, quantity, kind')) {
        return { results: movements.map((movement) => ({ ...movement })) as T[] };
      }
      if (sql.startsWith('SELECT product, location, quantity')) {
        return {
          results: movements
            .filter((movement) => movement.kind === 'opening')
            .map(({ product, location, quantity }) => ({ product, location, quantity })) as T[],
        };
      }
      return { results: [] as T[] };
    },
  });
  const batches: { sql: string }[][] = [];
  return {
    prepare: (sql) => statement(sql, []),
    async batch(statements: ReturnType<typeof statement>[]) {
      batches.push(statements.map((item) => ({ sql: item.sql })));
      for (const item of statements) await item.run();
      return [];
    },
    batches,
  };
}

const env = {
  ASSETS: { async fetch() { return new Response('asset'); } },
  DB: fakeD1(),
  OWNER_USERNAME: 'owner',
  OWNER_PASSWORD: 'owner-password',
  TOKEN_SECRET: crypto.randomUUID(),
};

function request(path: string, method: string, body: object, token?: string): Promise<Response> {
  return worker.fetch(
    new Request(`https://example.test${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(method === 'GET' ? {} : { body: JSON.stringify(body) }),
    }),
    env,
  );
}

function makeEnv(overrides: Partial<typeof env> = {}): typeof env {
  return {
    ASSETS: { async fetch() { return new Response('asset'); } },
    DB: fakeD1(),
    OWNER_USERNAME: 'owner',
    OWNER_PASSWORD: 'owner-password',
    TOKEN_SECRET: crypto.randomUUID(),
    ...overrides,
  };
}

function requestFrom(
  target: typeof env,
  path: string,
  method: string,
  body: object,
  token?: string,
  ip?: string,
): Promise<Response> {
  return worker.fetch(
    new Request(`https://example.test${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(ip ? { 'CF-Connecting-IP': ip } : {}),
      },
      ...(method === 'GET' ? {} : { body: JSON.stringify(body) }),
    }),
    target,
  );
}

test('Owner drives the catalogue over HTTP; unauthenticated and Worker access is blocked', async () => {
  const signedIn = await request('/auth/sign-in', 'POST', {
    username: env.OWNER_USERNAME,
    password: env.OWNER_PASSWORD,
  });
  assert.equal(signedIn.status, 200);
  const { token } = (await signedIn.json()) as { token: string };

  assert.equal((await request('/catalogue', 'GET', {}, 'not-a-token')).status, 401);
  assert.equal((await request('/catalogue', 'GET', {})).status, 401);

  assert.equal((await request('/catalogue/categories', 'POST', { name: 'coffee' }, token)).status, 201);
  assert.equal(
    (await request('/catalogue/products', 'POST', {
      name: 'expresso',
      unitPrice: 2,
      unitLabel: 'cup',
      category: 'coffee',
    }, token)).status,
    201,
  );

  const listed = await request('/catalogue', 'GET', {}, token);
  assert.equal(listed.status, 200);
  assert.deepEqual(await listed.json(), {
    categories: ['coffee'],
    products: [{ name: 'expresso', unitPrice: 2, unitLabel: 'cup', category: 'coffee' }],
  });

  assert.equal(
    (await request('/catalogue/products/price', 'POST', { name: 'expresso', unitPrice: 3 }, token)).status,
    201,
  );
  assert.equal(
    (await request('/catalogue/products/rename', 'POST', { currentName: 'expresso', newName: 'espresso' }, token)).status,
    201,
  );
  const updated = await (await request('/catalogue', 'GET', {}, token)).json();
  assert.deepEqual(updated, {
    categories: ['coffee'],
    products: [{ name: 'espresso', unitPrice: 3, unitLabel: 'cup', category: 'coffee' }],
  });

  const workerCredential = { username: 'worker', password: 'worker-password', shift: 'morning' as const };
  assert.equal((await request('/auth/worker-credentials', 'POST', workerCredential, token)).status, 201);
  const workerSignedIn = await request('/auth/sign-in', 'POST', workerCredential);
  const { token: workerToken } = (await workerSignedIn.json()) as { token: string };
  assert.equal((await request('/catalogue', 'GET', {}, workerToken)).status, 403);
});

test('Owner sets immutable opening counts in D1; Worker and unauthenticated access is blocked', async () => {
  const signedIn = await request('/auth/sign-in', 'POST', {
    username: env.OWNER_USERNAME,
    password: env.OWNER_PASSWORD,
  });
  const { token } = (await signedIn.json()) as { token: string };

  assert.equal((await request('/catalogue/categories', 'POST', { name: 'tea' }, token)).status, 201);
  assert.equal(
    (await request('/catalogue/products', 'POST', {
      name: 'mint tea',
      unitPrice: 1.5,
      unitLabel: 'cup',
      category: 'tea',
    }, token)).status,
    201,
  );

  assert.equal(
    (await request('/stock/opening-count', 'POST', { product: 'mint tea', location: 'debou', quantity: 40 }, token)).status,
    201,
  );
  assert.equal(
    (await request('/stock/opening-count', 'POST', { product: 'mint tea', location: 'comptoir', quantity: 8 }, token)).status,
    201,
  );
  // A later change to an already-set count is rejected.
  assert.equal(
    (await request('/stock/opening-count', 'POST', { product: 'mint tea', location: 'debou', quantity: 99 }, token)).status,
    400,
  );

  const stock = (await (await request('/stock', 'GET', {}, token)).json()) as {
    openingCounts: { product: string; location: string; quantity: number }[];
    stockMovements: { kind: string }[];
  };
  assert.deepEqual(stock.openingCounts, [
    { product: 'mint tea', location: 'debou', quantity: 40 },
    { product: 'mint tea', location: 'comptoir', quantity: 8 },
  ]);
  assert.equal(stock.stockMovements.length, 2);
  assert.ok(stock.stockMovements.every((movement: { kind: string }) => movement.kind === 'opening'));

  assert.equal((await request('/stock', 'GET', {})).status, 401);
  assert.equal((await request('/stock', 'GET', {}, 'not-a-token')).status, 401);
  assert.equal(
    (await request('/stock/opening-count', 'POST', { product: 'mint tea', location: 'debou', quantity: 1 })).status,
    401,
  );

  const workerCredential = { username: 'worker-opening', password: 'worker-password', shift: 'morning' as const };
  assert.equal((await request('/auth/worker-credentials', 'POST', workerCredential, token)).status, 201);
  const workerSignedIn = await request('/auth/sign-in', 'POST', workerCredential);
  const { token: workerToken } = (await workerSignedIn.json()) as { token: string };
  assert.equal((await request('/stock', 'GET', {}, workerToken)).status, 403);
  assert.equal(
    (await request('/stock/opening-count', 'POST', { product: 'mint tea', location: 'debou', quantity: 1 }, workerToken)).status,
    403,
  );
});

test('Offline SaleEntries sync append-only: Shift gating, price snapshot, Comptoir deduction and dashboard quantity', async () => {
  const signedIn = await request('/auth/sign-in', 'POST', {
    username: env.OWNER_USERNAME,
    password: env.OWNER_PASSWORD,
  });
  const { token } = (await signedIn.json()) as { token: string };

  assert.equal((await request('/catalogue/categories', 'POST', { name: 'sync-coffee' }, token)).status, 201);
  assert.equal(
    (await request('/catalogue/products', 'POST', {
      name: 'latte',
      unitPrice: 4,
      unitLabel: 'cup',
      category: 'sync-coffee',
    }, token)).status,
    201,
  );
  assert.equal((await request('/stock/opening-count', 'POST', { product: 'latte', location: 'debou', quantity: 20 }, token)).status, 201);
  assert.equal((await request('/stock/opening-count', 'POST', { product: 'latte', location: 'comptoir', quantity: 5 }, token)).status, 201);

  const credential = { username: 'worker-sync', password: 'worker-password', shift: 'morning' as const };
  assert.equal((await request('/auth/worker-credentials', 'POST', credential, token)).status, 201);
  const workerSignIn = await request('/auth/sign-in', 'POST', credential);
  const { token: workerToken } = (await workerSignIn.json()) as { token: string };

  // Owner cannot create a SaleEntry; unauthenticated reads are blocked.
  assert.equal((await request('/sale-entries/sync', 'POST', { entries: [] }, token)).status, 403);
  assert.equal((await request('/sale-entries', 'GET', {})).status, 401);
  assert.equal((await request('/sale-entries', 'GET', {}, workerToken)).status, 403);

  const entry = (id: string, recordedAt: string) => ({
    id,
    idempotencyKey: `sync-key-${id}`,
    product: 'latte',
    worker: 'worker-sync',
    shift: 'morning',
    recordedAt,
  });
  const batch = [entry('h1', '2026-11-28T08:00:00Z'), entry('h2', '2026-11-28T09:00:00Z')];

  const synced = await request('/sale-entries/sync', 'POST', { entries: batch }, workerToken);
  assert.equal(synced.status, 200);
  assert.deepEqual(await synced.json(), { recorded: 2 });

  // Replaying the same batch, with the same client IDs and keys, appends nothing.
  assert.deepEqual(await (await request('/sale-entries/sync', 'POST', { entries: batch }, workerToken)).json(), { recorded: 0 });

  // A tap outside the assigned Shift (14:00 Tunisia) is rejected and does not deduct stock.
  const outside = await request('/sale-entries/sync', 'POST', { entries: [entry('h3', '2026-11-28T13:00:00Z')] }, workerToken);
  assert.equal(outside.status, 400);

  // A later price change does not alter earlier snapshots.
  assert.equal((await request('/catalogue/products/price', 'POST', { name: 'latte', unitPrice: 9 }, token)).status, 201);
  assert.deepEqual(await (await request('/sale-entries/sync', 'POST', { entries: [entry('h4', '2026-11-28T10:00:00Z')] }, workerToken)).json(), { recorded: 1 });

  const sales = (await (await request('/sale-entries', 'GET', {}, token)).json()) as {
    entries: { product: string; unitPriceSnapshot: number; quantity: number }[];
    totalQuantity: number;
  };
  const lattes = sales.entries.filter((item) => item.product === 'latte');
  assert.equal(lattes.length, 3);
  assert.equal(sales.totalQuantity >= 3, true);
  assert.deepEqual(lattes.map((item) => item.unitPriceSnapshot).sort(), [4, 4, 9]);
  assert.ok(lattes.every((item) => item.quantity === 1));

  const stock = (await (await request('/stock', 'GET', {}, token)).json()) as {
    stockMovements: { product: string; location: string; quantity: number; kind: string }[];
  };
  const deductions = stock.stockMovements.filter((movement) => movement.product === 'latte' && movement.kind === 'sale');
  assert.equal(deductions.length, 3);
  assert.ok(deductions.every((movement) => movement.location === 'comptoir' && movement.quantity === -1));

  // A Worker sees Product quantities only: no Unit Price or money figures.
  const workerProducts = (await (await request('/worker/products', 'GET', {}, workerToken)).json()) as {
    products: { name: string; quantity: number; unitPrice?: number }[];
  };
  const shown = workerProducts.products.find((product) => product.name === 'latte');
  assert.equal(shown?.quantity, 3);
  assert.equal(shown?.unitPrice, undefined);
  assert.equal((await request('/worker/products', 'GET', {}, token)).status, 403);
});

test('A Worker undoes their own last SaleEntry over HTTP; identity comes from the token and the reversal is recorded', async () => {
  const signedIn = await request('/auth/sign-in', 'POST', {
    username: env.OWNER_USERNAME,
    password: env.OWNER_PASSWORD,
  });
  const { token } = (await signedIn.json()) as { token: string };

  assert.equal((await request('/catalogue/categories', 'POST', { name: 'undo-coffee' }, token)).status, 201);
  assert.equal(
    (await request('/catalogue/products', 'POST', {
      name: 'cortado',
      unitPrice: 3,
      unitLabel: 'cup',
      category: 'undo-coffee',
    }, token)).status,
    201,
  );

  const credential = { username: 'worker-undo', password: 'worker-password', shift: 'morning' as const };
  const other = { username: 'worker-other', password: 'worker-password', shift: 'afternoon' as const };
  assert.equal((await request('/auth/worker-credentials', 'POST', credential, token)).status, 201);
  assert.equal((await request('/auth/worker-credentials', 'POST', other, token)).status, 201);
  const { token: workerToken } = (await (await request('/auth/sign-in', 'POST', credential)).json()) as { token: string };
  const { token: otherToken } = (await (await request('/auth/sign-in', 'POST', other)).json()) as { token: string };
  const workerId = (issued: string): string =>
    (JSON.parse(Buffer.from(issued.slice(0, issued.indexOf('.')), 'base64url').toString('utf8')) as { sub: string }).sub;

  const mine = {
    id: 'u1',
    idempotencyKey: 'undo-key-u1',
    product: 'cortado',
    worker: workerId(workerToken),
    shift: 'morning',
    recordedAt: '2026-11-28T08:00:00Z',
  };
  assert.equal((await request('/sale-entries/sync', 'POST', { entries: [mine] }, workerToken)).status, 200);

  const undoBody = { id: 'undo-1', targetId: 'u1', undoneAt: '2026-11-28T08:01:00Z' };
  const foreign = await request('/sale-entries/undo', 'POST', undoBody, otherToken);
  assert.equal(foreign.status, 400);
  assert.match(await foreign.text(), /Not your SaleEntry/);
  assert.equal((await request('/sale-entries/undo', 'POST', undoBody, token)).status, 403);

  const done = await request('/sale-entries/undo', 'POST', undoBody, workerToken);
  assert.equal(done.status, 200);
  assert.deepEqual(await done.json(), {
    undo: {
      id: 'undo-1',
      targetId: 'u1',
      worker: workerId(workerToken),
      product: 'cortado',
      quantity: -1,
      unitPriceSnapshot: 3,
      undoneAt: '2026-11-28T08:01:00Z',
    },
  });
  assert.equal((await request('/sale-entries/undo', 'POST', undoBody, workerToken)).status, 400);

  const sales = (await (await request('/sale-entries', 'GET', {}, token)).json()) as {
    entries: { id: string }[];
    undos: { targetId: string }[];
    totalQuantity: number;
  };
  assert.equal(sales.entries.some((entry) => entry.id === 'u1'), true); // original stays visible
  assert.deepEqual(sales.undos.map((undo) => undo.targetId), ['u1']);

  const workerProducts = (await (await request('/worker/products', 'GET', {}, workerToken)).json()) as {
    products: { name: string; quantity: number }[];
  };
  assert.equal(workerProducts.products.find((product) => product.name === 'cortado')?.quantity, 0);

  const stock = (await (await request('/stock', 'GET', {}, token)).json()) as {
    stockMovements: { product: string; location: string; quantity: number; kind: string }[];
  };
  const reversals = stock.stockMovements.filter((movement) => movement.product === 'cortado' && movement.kind === 'undo');
  assert.equal(reversals.length, 1);
  assert.deepEqual(
    { location: reversals[0].location, quantity: reversals[0].quantity },
    { location: 'comptoir', quantity: 1 },
  );
});

test('Owner reads per-Shift and Combined Totals derived from synced SaleEntries and Undos', async () => {
  const signedIn = await request('/auth/sign-in', 'POST', {
    username: env.OWNER_USERNAME,
    password: env.OWNER_PASSWORD,
  });
  const { token } = (await signedIn.json()) as { token: string };
  const date = '2026-12-01'; // unique date: the shared D1 stub holds entries from earlier tests

  assert.equal((await request('/catalogue/categories', 'POST', { name: 'totals-coffee' }, token)).status, 201);
  assert.equal((await request('/catalogue/products', 'POST', {
    name: 'flat white', unitPrice: 3, unitLabel: 'cup', category: 'totals-coffee',
  }, token)).status, 201);

  const morningWorker = { username: 'worker-totals-am', password: 'worker-password', shift: 'morning' as const };
  const afternoonWorker = { username: 'worker-totals-pm', password: 'worker-password', shift: 'afternoon' as const };
  assert.equal((await request('/auth/worker-credentials', 'POST', morningWorker, token)).status, 201);
  assert.equal((await request('/auth/worker-credentials', 'POST', afternoonWorker, token)).status, 201);
  const { token: morningToken } = (await (await request('/auth/sign-in', 'POST', morningWorker)).json()) as { token: string };
  const { token: afternoonToken } = (await (await request('/auth/sign-in', 'POST', afternoonWorker)).json()) as { token: string };
  const workerId = (issued: string): string =>
    (JSON.parse(Buffer.from(issued.slice(0, issued.indexOf('.')), 'base64url').toString('utf8')) as { sub: string }).sub;

  const entry = (id: string, shift: string, recordedAt: string, worker: string) => ({
    id,
    idempotencyKey: `totals-key-${id}`,
    product: 'flat white',
    worker,
    shift,
    recordedAt,
  });
  const batch = [
    entry('tm', 'morning', `${date}T08:00:00Z`, workerId(morningToken)), // 09:00 Tunisia
    entry('ta', 'afternoon', `${date}T13:00:00Z`, workerId(afternoonToken)), // 14:00 Tunisia
  ];
  assert.equal((await request('/sale-entries/sync', 'POST', { entries: [batch[0]] }, morningToken)).status, 200);
  assert.equal((await request('/sale-entries/sync', 'POST', { entries: [batch[1]] }, afternoonToken)).status, 200);

  const undo = await request('/sale-entries/undo', 'POST', {
    id: 'totals-undo', targetId: 'ta', undoneAt: `${date}T13:01:00Z`,
  }, afternoonToken);
  assert.equal(undo.status, 200);

  assert.equal((await request(`/totals?date=${date}`, 'GET', {})).status, 401);
  assert.equal((await request(`/totals?date=${date}`, 'GET', {}, morningToken)).status, 403);
  assert.equal((await request('/totals', 'GET', {}, token)).status, 400);

  const totals = await request(`/totals?date=${date}`, 'GET', {}, token);
  assert.equal(totals.status, 200);
  assert.deepEqual(await totals.json(), {
    date,
    morning: { quantity: 1, money: 3 },
    afternoon: { quantity: 0, money: 0 },
    combined: { quantity: 1, money: 3 },
  });

  const otherDate = (await (await request('/totals?date=2026-12-02', 'GET', {}, token)).json()) as {
    combined: { quantity: number; money: number };
  };
  assert.deepEqual(otherDate.combined, { quantity: 0, money: 0 });
});

test('Owner records a Transfer over HTTP; Workers and unauthenticated callers are blocked', async () => {
  const signedIn = await request('/auth/sign-in', 'POST', {
    username: env.OWNER_USERNAME,
    password: env.OWNER_PASSWORD,
  });
  const { token } = (await signedIn.json()) as { token: string };

  assert.equal((await request('/catalogue/categories', 'POST', { name: 'transfer-coffee' }, token)).status, 201);
  assert.equal(
    (await request('/catalogue/products', 'POST', {
      name: 'americano',
      unitPrice: 2,
      unitLabel: 'cup',
      category: 'transfer-coffee',
    }, token)).status,
    201,
  );
  assert.equal(
    (await request('/stock/opening-count', 'POST', { product: 'americano', location: 'debou', quantity: 10 }, token)).status,
    201,
  );
  assert.equal(
    (await request('/stock/opening-count', 'POST', { product: 'americano', location: 'comptoir', quantity: 1 }, token)).status,
    201,
  );

  const credential = { username: 'worker-transfer', password: 'worker-password', shift: 'morning' as const };
  assert.equal((await request('/auth/worker-credentials', 'POST', credential, token)).status, 201);
  const { token: workerToken } = (await (await request('/auth/sign-in', 'POST', credential)).json()) as { token: string };

  assert.equal((await request('/stock/transfer', 'POST', { product: 'americano', quantity: 3 })).status, 401);
  assert.equal((await request('/stock/transfer', 'POST', { product: 'americano', quantity: 3 }, workerToken)).status, 403);
  assert.equal((await request('/stock/transfer', 'POST', { product: 'americano', quantity: 0 }, token)).status, 400);
  assert.equal((await request('/stock/transfer', 'POST', { product: 'missing', quantity: 3 }, token)).status, 400);
  assert.equal((await request('/stock/transfer', 'POST', { product: 'americano', quantity: 3 }, token)).status, 201);

  const stock = (await (await request('/stock', 'GET', {}, token)).json()) as {
    stockMovements: { product: string; location: string; quantity: number; kind: string }[];
  };
  const transfers = stock.stockMovements.filter((movement) => movement.kind === 'transfer');
  assert.deepEqual(
    transfers.map(({ location, quantity }) => ({ location, quantity })),
    [
      { location: 'debou', quantity: -3 },
      { location: 'comptoir', quantity: 3 },
    ],
  );
});

test('Catalogue state is shared by independent store instances, not held per caller', async () => {
  const db = fakeD1();
  const writer: CatalogueStore = createD1CatalogueStore(db);
  const reader: CatalogueStore = createD1CatalogueStore(db);
  await writer.createCategory('coffee');
  await writer.createProduct({ name: 'expresso', unitPrice: 2.5, unitLabel: 'cup', category: 'coffee' });
  assert.deepEqual(await reader.catalogue(), {
    categories: ['coffee'],
    products: [{ name: 'expresso', unitPrice: 2.5, unitLabel: 'cup', category: 'coffee' }],
  });
  await writer.createProduct({ name: 'cappuccino', unitPrice: 3, unitLabel: 'cup', category: 'coffee' });
  assert.equal((await reader.catalogue()).products.length, 2);
});

test('The server derives a Worker Shift from the credential and refuses taps outside that window', async () => {
  const signedIn = await request('/auth/sign-in', 'POST', {
    username: env.OWNER_USERNAME,
    password: env.OWNER_PASSWORD,
  });
  const { token } = (await signedIn.json()) as { token: string };
  assert.equal((await request('/catalogue/categories', 'POST', { name: 'shift-coffee' }, token)).status, 201);
  assert.equal((await request('/catalogue/products', 'POST', {
    name: 'shift latte', unitPrice: 5, unitLabel: 'cup', category: 'shift-coffee',
  }, token)).status, 201);

  const morning = { username: 'worker-shift-am', password: 'worker-password', shift: 'morning' as const };
  const afternoon = { username: 'worker-shift-pm', password: 'worker-password', shift: 'afternoon' as const };
  assert.equal((await request('/auth/worker-credentials', 'POST', morning, token)).status, 201);
  assert.equal((await request('/auth/worker-credentials', 'POST', afternoon, token)).status, 201);
  const { token: morningToken } = (await (await request('/auth/sign-in', 'POST', morning)).json()) as { token: string };
  const { token: afternoonToken } = (await (await request('/auth/sign-in', 'POST', afternoon)).json()) as { token: string };
  const idOf = (issued: string): string =>
    (JSON.parse(Buffer.from(issued.slice(0, issued.indexOf('.')), 'base64url').toString('utf8')) as { sub: string }).sub;
  const tap = (id: string, recordedAt: string, shift: string, worker: string) => ({
    id, idempotencyKey: `shift-key-${id}`, product: 'shift latte', worker, shift, recordedAt,
  });

  // A morning Worker claiming the afternoon Shift is accepted as morning: the body does not choose the Shift.
  const inside = await request('/sale-entries/sync', 'POST', {
    entries: [tap('s-am', '2026-12-03T08:00:00Z', 'afternoon', idOf(morningToken))], // 09:00 Tunisia
  }, morningToken);
  assert.equal(inside.status, 200);
  const entries = ((await (await request('/sale-entries', 'GET', {}, token)).json()) as {
    entries: { id: string; shift: string }[];
  }).entries;
  assert.equal(entries.find((entry) => entry.id === 's-am')?.shift, 'morning');

  // The same Worker tapping in the afternoon window is refused, even with a morning body Shift.
  const outside = await request('/sale-entries/sync', 'POST', {
    entries: [tap('s-late', '2026-12-03T13:00:00Z', 'morning', idOf(morningToken))], // 14:00 Tunisia
  }, morningToken);
  assert.equal(outside.status, 400);
  assert.match(await outside.text(), /outside assigned Shift/);

  // An afternoon Worker may tap at that same instant; the stored Shift is the assigned one, not the body's.
  assert.equal((await request('/sale-entries/sync', 'POST', {
    entries: [tap('s-pm', '2026-12-03T13:00:00Z', 'morning', idOf(afternoonToken))],
  }, afternoonToken)).status, 200);
  const after = ((await (await request('/sale-entries', 'GET', {}, token)).json()) as {
    entries: { id: string; shift: string }[];
  }).entries;
  assert.equal(after.find((entry) => entry.id === 's-pm')?.shift, 'afternoon');
});

test('Known API routes keep their responses when the client sends Accept: application/json', async () => {
  const health = await worker.fetch(
    new Request('https://example.test/health', { headers: { Accept: 'application/json' } }),
    env,
  );
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ok', role: 'owner' });

  const catalogue = await worker.fetch(
    new Request('https://example.test/catalogue', { headers: { Accept: 'application/json' } }),
    env,
  );
  assert.equal(catalogue.status, 401); // still routed to auth, not swallowed by the 404 branch
});

test('An unknown API path with Accept: application/json returns a JSON 404, not the SPA shell', async () => {
  const response = await worker.fetch(
    new Request('https://example.test/api/does-not-exist', { headers: { Accept: 'application/json' } }),
    env,
  );
  assert.equal(response.status, 404);
  assert.match(response.headers.get('Content-Type') ?? '', /application\/json/);
  const body = (await response.json()) as { message?: string };
  assert.match(body.message ?? '', /route does not exist/i);
});

test('A non-GET request to an unknown path returns a JSON 404 without Accept: application/json', async () => {
  const response = await worker.fetch(
    new Request('https://example.test/does-not-exist', { method: 'DELETE', headers: { Accept: 'text/html' } }),
    env,
  );
  assert.equal(response.status, 404);
  assert.match(response.headers.get('Content-Type') ?? '', /application\/json/);
  const body = (await response.json()) as { message?: string };
  assert.match(body.message ?? '', /route does not exist/i);
});

test('Unknown browser GET and HEAD still delegate to the SPA assets', async () => {
  const get = await worker.fetch(
    new Request('https://example.test/dashboard/unknown', { headers: { Accept: 'text/html' } }),
    env,
  );
  assert.equal(get.status, 200);
  assert.equal(await get.text(), 'asset');

  const head = await worker.fetch(new Request('https://example.test/dashboard/unknown', { method: 'HEAD' }), env);
  assert.equal(head.status, 200);
});

test('Direct browser refresh on page URLs that share API paths serves the SPA shell', async () => {
  for (const path of ['/catalogue', '/stock', '/sale-entries', '/totals']) {
    const response = await worker.fetch(
      new Request(`https://example.test${path}`, { headers: { Accept: 'text/html' } }),
      env,
    );
    assert.equal(response.status, 200, path);
    assert.equal(await response.text(), 'asset', path);
  }
});

test('Sync records the worker from the token, ignoring a different worker id in the body', async () => {
  const signedIn = await request('/auth/sign-in', 'POST', {
    username: env.OWNER_USERNAME,
    password: env.OWNER_PASSWORD,
  });
  const { token } = (await signedIn.json()) as { token: string };

  assert.equal((await request('/catalogue/categories', 'POST', { name: 'identity-coffee' }, token)).status, 201);
  assert.equal((await request('/catalogue/products', 'POST', {
    name: 'identity latte', unitPrice: 2, unitLabel: 'cup', category: 'identity-coffee',
  }, token)).status, 201);

  const credential = { username: 'worker-identity', password: 'worker-password', shift: 'morning' as const };
  assert.equal((await request('/auth/worker-credentials', 'POST', credential, token)).status, 201);
  const { token: workerToken } = (await (await request('/auth/sign-in', 'POST', credential)).json()) as { token: string };
  const tokenWorkerId = (
    JSON.parse(Buffer.from(workerToken.slice(0, workerToken.indexOf('.')), 'base64url').toString('utf8')) as { sub: string }
  ).sub;

  const claimed = 'attacker-worker-id';
  assert.equal((await request('/sale-entries/sync', 'POST', {
    entries: [{
      id: 'identity-sale', idempotencyKey: 'identity-key', product: 'identity latte',
      worker: claimed, shift: 'morning', recordedAt: '2026-11-28T08:00:00Z',
    }],
  }, workerToken)).status, 200);

  const sales = (await (await request('/sale-entries', 'GET', {}, token)).json()) as {
    entries: { id: string; worker: string }[];
  };
  const stored = sales.entries.find((entry) => entry.id === 'identity-sale');
  assert.ok(stored);
  assert.equal(stored.worker, tokenWorkerId);
  assert.notEqual(stored.worker, claimed);
});

test('sale append and its stock movement are written in one atomic D1 batch', async () => {
  const db = fakeD1();
  const store = createD1SaleStore(db);
  const entry = buildSaleEntry({
    id: 'atomic-sale', idempotencyKey: 'atomic-sale-key', product: 'atomic product',
    worker: 'worker-x', shift: 'morning', recordedAt: '2026-11-28T08:00:00Z',
  }, 2);
  assert.equal(await store.append(entry), true);
  const batches = (db as unknown as { batches: { sql: string }[][] }).batches;
  assert.equal(batches?.length, 1);
  assert.equal(batches[0].length, 2);
});

test('undo append and its stock movement are written in one atomic D1 batch', async () => {
  const db = fakeD1();
  const store = createD1SaleStore(db);
  const undo = {
    id: 'atomic-undo', targetId: 'atomic-target', worker: 'worker-x',
    product: 'atomic product', quantity: -1 as const, unitPriceSnapshot: 2, undoneAt: '2026-11-28T08:01:00Z',
  };
  assert.equal(await store.appendUndo(undo), true);
  const batches = (db as unknown as { batches: { sql: string }[][] }).batches;
  assert.equal(batches?.length, 1);
  assert.equal(batches[0].length, 2);
});

test('transfer two stock movements are written in one atomic D1 batch', async () => {
  const db = fakeD1();
  const store = createD1StockStore(db);
  await store.transfer('atomic product', 2);
  const batches = (db as unknown as { batches: { sql: string }[][] }).batches;
  assert.equal(batches?.length, 1);
  assert.equal(batches[0].length, 2);
  assert.deepEqual((await store.stockMovements()).map((move) => [move.location, move.quantity]), [
    ['debou', -2],
    ['comptoir', 2],
  ]);
});


test('sign-in is rate limited by IP and username: five failures block with 429', async () => {
  const ip = '198.51.100.10';
  const username = 'rate-limit-blocked';
  for (let i = 0; i < SIGN_IN_FAILURE_LIMIT; i++) {
    const attempt = await requestFrom(env, '/auth/sign-in', 'POST', { username, password: 'wrong' }, undefined, ip);
    assert.equal(attempt.status, 401);
  }
  const blocked = await requestFrom(env, '/auth/sign-in', 'POST', { username, password: 'wrong' }, undefined, ip);
  assert.equal(blocked.status, 429);
  assert.match(await blocked.text(), /too many requests/i);

  // The same username from another IP has its own counter.
  const otherIp = await requestFrom(
    env, '/auth/sign-in', 'POST', { username, password: 'wrong' }, undefined, '198.51.100.11',
  );
  assert.equal(otherIp.status, 401);
  // The same IP with another username is unaffected.
  const otherUser = await requestFrom(
    env, '/auth/sign-in', 'POST', { username: 'rate-limit-other', password: 'wrong' }, undefined, ip,
  );
  assert.equal(otherUser.status, 401);
});

test('sign-in without CF-Connecting-IP falls back to one shared key per username', async () => {
  const username = 'rate-limit-fallback';
  for (let i = 0; i < SIGN_IN_FAILURE_LIMIT; i++) {
    assert.equal((await requestFrom(env, '/auth/sign-in', 'POST', { username, password: 'wrong' })).status, 401);
  }
  assert.equal((await requestFrom(env, '/auth/sign-in', 'POST', { username, password: 'wrong' })).status, 429);
});

test('a successful sign-in clears that IP+username failure counter', async () => {
  const owner = await requestFrom(env, '/auth/sign-in', 'POST', {
    username: env.OWNER_USERNAME,
    password: env.OWNER_PASSWORD,
  });
  const { token } = (await owner.json()) as { token: string };
  const credential = { username: 'rate-limit-clear', password: 'correct', shift: 'morning' as const };
  assert.equal((await requestFrom(env, '/auth/worker-credentials', 'POST', credential, token)).status, 201);

  const ip = '198.51.100.12';
  for (let i = 0; i < SIGN_IN_FAILURE_LIMIT - 1; i++) {
    assert.equal(
      (await requestFrom(env, '/auth/sign-in', 'POST', { username: credential.username, password: 'wrong' }, undefined, ip)).status,
      401,
    );
  }
  assert.equal(
    (await requestFrom(env, '/auth/sign-in', 'POST', { username: credential.username, password: credential.password }, undefined, ip)).status,
    200,
  );
  for (let i = 0; i < SIGN_IN_FAILURE_LIMIT - 1; i++) {
    assert.equal(
      (await requestFrom(env, '/auth/sign-in', 'POST', { username: credential.username, password: 'wrong' }, undefined, ip)).status,
      401,
    );
  }
  assert.equal(
    (await requestFrom(env, '/auth/sign-in', 'POST', { username: credential.username, password: credential.password }, undefined, ip)).status,
    200,
  );
});

test('failures older than the window no longer block sign-in', async () => {
  let current = 1_000_000;
  const limiter = createSignInRateLimiter(fakeD1(), () => current);
  const key = { ip: 'window-ip', username: 'window-user' };
  for (let i = 0; i < SIGN_IN_FAILURE_LIMIT; i++) await limiter.recordFailure(key);
  assert.equal(await limiter.blocked(key), true);
  current += SIGN_IN_WINDOW_MS + 1;
  assert.equal(await limiter.blocked(key), false);
  await limiter.clear(key);
  assert.equal(await limiter.blocked(key), false);
});

test('authFor keys its cache by owner credentials and token secret', async () => {
  const a = makeEnv({ TOKEN_SECRET: crypto.randomUUID() });
  const b = makeEnv({ TOKEN_SECRET: crypto.randomUUID() });
  const signedIn = await requestFrom(a, '/auth/sign-in', 'POST', {
    username: a.OWNER_USERNAME,
    password: a.OWNER_PASSWORD,
  });
  assert.equal(signedIn.status, 200);
  const { token } = (await signedIn.json()) as { token: string };
  assert.equal((await requestFrom(a, '/catalogue', 'GET', {}, token)).status, 200);
  assert.equal((await requestFrom(b, '/catalogue', 'GET', {}, token)).status, 401);
});

test('authFor seeds the owner for each distinct credential set', async () => {
  const a = makeEnv({ OWNER_USERNAME: 'owner-a', OWNER_PASSWORD: 'pw-a' });
  const b = makeEnv({ OWNER_USERNAME: 'owner-b', OWNER_PASSWORD: 'pw-b' });
  assert.equal(
    (await requestFrom(a, '/auth/sign-in', 'POST', { username: 'owner-a', password: 'pw-a' })).status,
    200,
  );
  assert.equal(
    (await requestFrom(b, '/auth/sign-in', 'POST', { username: 'owner-b', password: 'pw-b' })).status,
    200,
  );
});

test('a failed owner seed is not cached: the next sign-in retries', async () => {
  const target = makeEnv({
    DB: fakeD1(true),
    OWNER_USERNAME: 'flaky-owner',
    OWNER_PASSWORD: 'pw',
  });
  await assert.rejects(
    () => requestFrom(target, '/auth/sign-in', 'POST', { username: 'flaky-owner', password: 'pw' }),
    /seed unavailable/,
  );
  assert.equal(
    (await requestFrom(target, '/auth/sign-in', 'POST', { username: 'flaky-owner', password: 'pw' })).status,
    200,
  );
});

