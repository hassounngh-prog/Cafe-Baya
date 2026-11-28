import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInMemoryCore } from './in-memory.ts';
import type { SaleEntryInput, UndoInput } from './seam.ts';

const SEED = {
  categories: ['coffee'],
  products: [{ name: 'expresso', unitPrice: 2, unitLabel: 'cup', category: 'coffee' }],
};

const tap: SaleEntryInput = {
  id: 's1',
  idempotencyKey: 'key-s1',
  product: 'expresso',
  worker: 'worker-1',
  shift: 'morning',
  recordedAt: '2026-11-28T08:00:00Z', // 09:00 Tunisia, inside the morning Shift
};

const undoInput: UndoInput = {
  id: 'u1',
  worker: 'worker-1',
  targetId: 's1',
  undoneAt: '2026-11-28T08:01:00Z',
};

test('StockMovement list is complete after an opening count, SaleEntry, Undo and Transfer', () => {
  const ownerCore = createInMemoryCore('owner', SEED);
  const owner = ownerCore.asOwner();
  owner.setOpeningCount('expresso', 'debou', 10);
  owner.recordTransfer('expresso', 3);

  const workerCore = createInMemoryCore('worker', SEED);
  const worker = workerCore.asWorker();
  worker.recordSaleEntry(tap);
  worker.undoLastSaleEntry(undoInput);

  // The two role-scoped halves together are the full recorded history, as in the shared D1 log.
  const movements = [...ownerCore.stockMovements(), ...workerCore.stockMovements()];
  assert.deepEqual(movements.map((movement) => movement.kind), [
    'opening',
    'transfer',
    'transfer',
    'sale',
    'undo',
  ]);
  assert.deepEqual(
    movements.map(({ product, location, quantity }) => ({ product, location, quantity })),
    [
      { product: 'expresso', location: 'debou', quantity: 10 },
      { product: 'expresso', location: 'debou', quantity: -3 },
      { product: 'expresso', location: 'comptoir', quantity: 3 },
      { product: 'expresso', location: 'comptoir', quantity: -1 },
      { product: 'expresso', location: 'comptoir', quantity: 1 },
    ],
  );
});

test('StockMovement list is a read-only snapshot of recorded activity', () => {
  const owner = createInMemoryCore('owner', SEED).asOwner();
  owner.setOpeningCount('expresso', 'debou', 10);

  const first = owner.stockMovements();
  first[0].quantity = 999;
  first.push({ product: 'expresso', location: 'comptoir', quantity: 5, kind: 'opening' });

  assert.deepEqual(owner.stockMovements(), [
    { product: 'expresso', location: 'debou', quantity: 10, kind: 'opening' },
  ]);
});
