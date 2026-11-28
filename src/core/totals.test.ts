import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInMemoryCore } from './in-memory.ts';
import type { SaleEntryInput } from './seam.ts';

const SEED = {
  categories: ['coffee'],
  products: [
    { name: 'expresso', unitPrice: 2, unitLabel: 'cup', category: 'coffee' },
    { name: 'mint tea', unitPrice: 1.5, unitLabel: 'cup', category: 'coffee' },
  ],
};

const DATE = '2026-11-28';
const core = () => createInMemoryCore('worker', SEED);

function tap(id: string, overrides: Partial<SaleEntryInput> = {}): SaleEntryInput {
  return {
    id,
    idempotencyKey: `key-${id}`,
    product: 'expresso',
    worker: 'worker-1',
    shift: 'morning',
    recordedAt: '2026-11-28T05:00:00Z', // 06:00 Tunisia, morning start
    ...overrides,
  };
}

test('Shift boundaries attribute 06:00 to morning and 14:00 to afternoon; Combined Total sums both', () => {
  const app = core();
  const worker = app.asWorker();
  worker.recordSaleEntry(tap('m-start')); // 06:00 Tunisia
  worker.recordSaleEntry(tap('m-end', { id: 'm-end', idempotencyKey: 'key-m-end', recordedAt: '2026-11-28T12:59:00Z' })); // 13:59
  worker.recordSaleEntry(tap('a-start', {
    id: 'a-start', idempotencyKey: 'key-a-start', product: 'mint tea', shift: 'afternoon', recordedAt: '2026-11-28T13:00:00Z', // 14:00
  }));
  worker.recordSaleEntry(tap('a-end', {
    id: 'a-end', idempotencyKey: 'key-a-end', product: 'mint tea', shift: 'afternoon', recordedAt: '2026-11-28T20:59:00Z', // 21:59
  }));
  assert.throws(
    () => worker.recordSaleEntry(tap('too-late', {
      id: 'too-late', idempotencyKey: 'key-too-late', shift: 'afternoon', recordedAt: '2026-11-28T21:00:00Z', // 22:00, exclusive
    })),
    /outside assigned Shift/,
  );

  assert.deepEqual(app.totalsForDate(DATE), {
    date: DATE,
    morning: { quantity: 2, money: 4 },
    afternoon: { quantity: 2, money: 3 },
    combined: { quantity: 4, money: 7 },
  });
});

test('Combined Total reflects Undos in both Shifts while original SaleEntries stay in history', () => {
  const app = core();
  const worker = app.asWorker();
  worker.recordSaleEntry(tap('m1', { id: 'm1', idempotencyKey: 'key-m1' })); // morning, worker-1, 2
  worker.recordSaleEntry(tap('m2', { id: 'm2', idempotencyKey: 'key-m2' })); // morning, worker-1, 2
  worker.recordSaleEntry(tap('a1', {
    id: 'a1', idempotencyKey: 'key-a1', worker: 'worker-2', shift: 'afternoon', recordedAt: '2026-11-28T13:00:00Z',
  })); // afternoon, worker-2, 1.5

  worker.undoLastSaleEntry({ id: 'u-m', worker: 'worker-1', undoneAt: '2026-11-28T05:01:00Z', targetId: 'm2' });
  worker.undoLastSaleEntry({ id: 'u-a', worker: 'worker-2', undoneAt: '2026-11-28T13:01:00Z', targetId: 'a1' });

  assert.equal(app.saleEntries().length, 3); // append-only history
  assert.equal(app.undos().length, 2);
  assert.deepEqual(app.totalsForDate(DATE), {
    date: DATE,
    morning: { quantity: 1, money: 2 },
    afternoon: { quantity: 0, money: 0 },
    combined: { quantity: 1, money: 2 },
  });
});

test('Totals are scoped to the chosen Tunisia date and use the snapshotted Unit Price', () => {
  const app = core();
  app.asWorker().recordSaleEntry(tap('today'));
  app.asWorker().recordSaleEntry(tap('tomorrow', {
    id: 'tomorrow', idempotencyKey: 'key-tomorrow', recordedAt: '2026-11-29T08:00:00Z', // 09:00 Tunisia, next day
  }));

  const totals = app.totalsForDate(DATE);
  assert.equal(totals.morning.money, app.saleEntries()[0].unitPriceSnapshot);
  assert.deepEqual(totals, {
    date: DATE,
    morning: { quantity: 1, money: 2 },
    afternoon: { quantity: 0, money: 0 },
    combined: { quantity: 1, money: 2 },
  });
  assert.deepEqual(app.totalsForDate('2026-11-29').morning, { quantity: 1, money: 2 });
});

test('A date with no recorded activity returns zero figures, never guessed ones', () => {
  const empty = { quantity: 0, money: 0 };
  assert.deepEqual(core().totalsForDate(DATE), {
    date: DATE,
    morning: empty,
    afternoon: empty,
    combined: empty,
  });
  assert.deepEqual(createInMemoryCore('owner', SEED).asOwner().totalsForDate(DATE), {
    date: DATE,
    morning: empty,
    afternoon: empty,
    combined: empty,
  });
});
