import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInMemoryCore } from './in-memory.ts';
import type { SaleEntryInput } from './seam.ts';

// Tunisia is UTC+1 year-round: 08:00Z is 09:00 local, inside the morning Shift.
const SEED = {
  categories: ['coffee', 'tea'],
  products: [
    { name: 'expresso', unitPrice: 2, unitLabel: 'cup', category: 'coffee' },
    { name: 'mint tea', unitPrice: 1.5, unitLabel: 'cup', category: 'tea' },
  ],
};

const workerCore = () => createInMemoryCore('worker', SEED);

function tap(id: string, overrides: Partial<SaleEntryInput> = {}): SaleEntryInput {
  return {
    id,
    idempotencyKey: `key-${id}`,
    product: 'expresso',
    worker: 'worker-1',
    shift: 'morning',
    recordedAt: '2026-11-28T08:00:00Z',
    ...overrides,
  };
}

test('A tap outside the assigned Shift is rejected; both fixed windows are enforced', () => {
  const core = workerCore();
  const worker = core.asWorker();

  assert.equal(worker.recordSaleEntry(tap('m-in')).quantity, 1); // 09:00 local, morning
  assert.throws(() => worker.recordSaleEntry(tap('m-out', { recordedAt: '2026-11-28T13:00:00Z' })), /outside assigned Shift/); // 14:00 local, end exclusive
  assert.throws(() => worker.recordSaleEntry(tap('a-out', { shift: 'afternoon', recordedAt: '2026-11-28T04:00:00Z' })), /outside assigned Shift/); // 05:00 local
  assert.equal(worker.recordSaleEntry(tap('a-in', { shift: 'afternoon', recordedAt: '2026-11-28T13:00:00Z' })).quantity, 1); // 14:00 local, start inclusive
  assert.throws(() => worker.recordSaleEntry(tap('a-end', { shift: 'afternoon', recordedAt: '2026-11-28T21:00:00Z' })), /outside assigned Shift/); // 22:00 local
  assert.equal(core.saleEntries().length, 2);
});

test('Repeated taps create repeated immutable SaleEntries, with no quantity picker or aggregate', () => {
  const core = workerCore();
  const worker = core.asWorker();

  const first = worker.recordSaleEntry(tap('t1'));
  const second = worker.recordSaleEntry(tap('t2'));

  assert.equal(core.saleEntries().length, 2);
  assert.equal(first.quantity, 1);
  assert.equal(second.quantity, 1);
  assert.notEqual(first.id, second.id);
  assert.ok(Object.isFrozen(first));
  assert.deepEqual(Object.keys(first).sort(), [
    'id',
    'idempotencyKey',
    'product',
    'quantity',
    'recordedAt',
    'shift',
    'unitPriceSnapshot',
    'worker',
  ]);
});

test('A SaleEntry snapshots the Unit Price at record time and later price edits cannot change it', () => {
  const core = workerCore();
  const entry = core.asWorker().recordSaleEntry(tap('p1'));
  assert.equal(entry.unitPriceSnapshot, 2);

  const owner = createInMemoryCore('owner', SEED);
  owner.asOwner().changeUnitPrice('expresso', 7);

  assert.equal(core.saleEntries()[0].unitPriceSnapshot, 2);
  assert.equal(owner.asOwner().catalogue().products[0].unitPrice, 7);
});

test('A SaleEntry deducts only its own Product from Comptoir', () => {
  const core = workerCore();
  core.asWorker().recordSaleEntry(tap('d1'));
  core.asWorker().recordSaleEntry(tap('d2', { product: 'mint tea' }));

  assert.deepEqual(core.stockMovements(), [
    { product: 'expresso', location: 'comptoir', quantity: -1, kind: 'sale' },
    { product: 'mint tea', location: 'comptoir', quantity: -1, kind: 'sale' },
  ]);
  assert.equal(core.stockMovements().some((movement) => movement.location === 'debou'), false);
});

test('Sync is append-only and replaying a batch by idempotency key creates no duplicate SaleEntries', () => {
  const core = workerCore();
  const batch = [tap('s1'), tap('s2'), tap('s3', { product: 'mint tea' })];

  assert.equal(core.asWorker().syncSaleEntries(batch).length, 3);
  assert.deepEqual(core.asWorker().syncSaleEntries(batch), []); // exact replay
  assert.deepEqual(core.asWorker().syncSaleEntries([tap('s4', { idempotencyKey: 'key-s1' })]), []); // new id, same key
  assert.equal(core.saleEntries().length, 3);
  assert.equal(core.stockMovements().length, 3);

  const extra = core.asWorker().syncSaleEntries([tap('s5')]);
  assert.equal(extra.length, 1);
  assert.equal(core.saleEntries().length, 4);
});

test('Owner cannot sync SaleEntries', () => {
  const owner = createInMemoryCore('owner', SEED);
  assert.throws(() => owner.execute('syncSaleEntries', [tap('x1')]), /cannot access/);
  assert.deepEqual(owner.saleEntries(), []);
});
