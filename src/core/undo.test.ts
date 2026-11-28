import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInMemoryCore } from './in-memory.ts';
import { RoleViolationError, type SaleEntryInput, type UndoInput } from './seam.ts';

const SEED = {
  categories: ['coffee'],
  products: [{ name: 'expresso', unitPrice: 2, unitLabel: 'cup', category: 'coffee' }],
};

function tap(id: string, overrides: Partial<SaleEntryInput> = {}): SaleEntryInput {
  return {
    id,
    idempotencyKey: `key-${id}`,
    product: 'expresso',
    worker: 'worker-1',
    shift: 'morning',
    recordedAt: '2026-11-28T08:00:00Z', // 09:00 Tunisia, morning Shift
    ...overrides,
  };
}

function undo(id: string, overrides: Partial<UndoInput> = {}): UndoInput {
  return { id, worker: 'worker-1', undoneAt: '2026-11-28T08:01:00Z', ...overrides };
}

test('Undo records the reversal while the original SaleEntry stays visible', () => {
  const core = createInMemoryCore('worker', SEED);
  const entry = core.asWorker().recordSaleEntry(tap('s1'));
  const reversed = core.asWorker().undoLastSaleEntry(undo('u1', { targetId: 's1' }));

  assert.deepEqual(reversed, {
    id: 'u1',
    targetId: 's1',
    worker: 'worker-1',
    product: 'expresso',
    quantity: -1,
    unitPriceSnapshot: 2,
    undoneAt: '2026-11-28T08:01:00Z',
  });
  assert.ok(Object.isFrozen(reversed));
  assert.deepEqual(core.saleEntries(), [entry]); // history is append-only
  assert.deepEqual(core.undos(), [reversed]);
  assert.deepEqual(core.stockMovements(), [
    { product: 'expresso', location: 'comptoir', quantity: -1, kind: 'sale' },
    { product: 'expresso', location: 'comptoir', quantity: 1, kind: 'undo' },
  ]);
  // Quantity and money effects net to zero: +1 sale with price 2, -1 undo with the same snapshot.
  const netQuantity = core.saleEntries().reduce((sum, item) => sum + item.quantity, 0) +
    core.undos().reduce((sum, item) => sum + item.quantity, 0);
  const netMoney = core.saleEntries().reduce((sum, item) => sum + item.quantity * item.unitPriceSnapshot, 0) +
    core.undos().reduce((sum, item) => sum + item.quantity * item.unitPriceSnapshot, 0);
  assert.equal(netQuantity, 0);
  assert.equal(netMoney, 0);
});

test('Undo is refused for another Worker, whether the target is named or implicit', () => {
  const core = createInMemoryCore('worker', SEED);
  core.asWorker().recordSaleEntry(tap('mine', { worker: 'worker-1', recordedAt: '2026-11-28T08:00:00Z' }));
  core.asWorker().recordSaleEntry(tap('theirs', { worker: 'worker-2', recordedAt: '2026-11-28T08:01:00Z' }));

  assert.throws(
    () => core.asWorker().undoLastSaleEntry(undo('u1', { worker: 'worker-1', targetId: 'theirs' })),
    /Not your SaleEntry/,
  );
  // With no explicit target the last entry wins, and it belongs to the other Worker.
  assert.throws(
    () => core.asWorker().undoLastSaleEntry(undo('u2', { worker: 'worker-1' })),
    /Not your SaleEntry/,
  );
  assert.deepEqual(core.undos(), []);
  assert.equal(core.stockMovements().length, 2);
});

test('Undo is refused after two minutes, but the two-minute boundary is inclusive', () => {
  const core = createInMemoryCore('worker', SEED);
  const worker = core.asWorker();
  worker.recordSaleEntry(tap('s1'));
  assert.throws(
    () => worker.undoLastSaleEntry(undo('late', { undoneAt: '2026-11-28T08:02:01Z' })),
    /Undo window closed/,
  );
  assert.throws(
    () => worker.undoLastSaleEntry(undo('future', { undoneAt: '2026-11-28T07:59:00Z' })),
    /Undo window closed/,
  );
  assert.equal(worker.undoLastSaleEntry(undo('edge', { undoneAt: '2026-11-28T08:02:00Z' })).targetId, 's1');
  assert.equal(core.undos().length, 1);
});

test('Undo is refused once the Shift ends, even inside two minutes', () => {
  const core = createInMemoryCore('worker', SEED);
  const worker = core.asWorker();
  worker.recordSaleEntry(tap('edge', { recordedAt: '2026-11-28T12:59:00Z' })); // 13:59 Tunisia

  assert.throws(
    () => worker.undoLastSaleEntry(undo('u1', { undoneAt: '2026-11-28T13:00:30Z' })), // 14:00:30 Tunisia
    /Shift has ended/,
  );
  assert.equal(core.undos().length, 0);
  assert.equal(core.stockMovements().length, 1);
});

test('Undo targets only the Worker\'s most recent entry and cannot reverse one twice', () => {
  const core = createInMemoryCore('worker', SEED);
  const worker = core.asWorker();
  worker.recordSaleEntry(tap('older', { recordedAt: '2026-11-28T08:00:00Z' }));
  worker.recordSaleEntry(tap('newer', { idempotencyKey: 'key-newer', recordedAt: '2026-11-28T08:01:00Z' }));

  assert.throws(
    () => worker.undoLastSaleEntry(undo('u1', { targetId: 'older', undoneAt: '2026-11-28T08:02:00Z' })),
    /Not your most recent SaleEntry/,
  );
  assert.equal(worker.undoLastSaleEntry(undo('u2', { undoneAt: '2026-11-28T08:02:00Z' })).targetId, 'newer');
  assert.throws(
    () => worker.undoLastSaleEntry(undo('u3', { targetId: 'newer', undoneAt: '2026-11-28T08:02:00Z' })),
    /already undone/,
  );
  assert.deepEqual(core.undos().map((item) => item.targetId), ['newer']);
});

test('Undo requires a recorded SaleEntry and rejects invalid input', () => {
  const core = createInMemoryCore('worker', SEED);
  assert.throws(() => core.asWorker().undoLastSaleEntry(undo('u1')), /No SaleEntry to undo/);
  assert.throws(() => core.asWorker().undoLastSaleEntry(undo('u2', { id: '' })), /Undo id, worker and undoneAt required/);
  assert.throws(() => core.asWorker().undoLastSaleEntry(undo('u3', { undoneAt: 'not-a-date' })), /Invalid undoneAt/);
});

test('Owner cannot reach Undo', () => {
  const owner = createInMemoryCore('owner', SEED);
  assert.throws(() => owner.asWorker(), RoleViolationError);
  assert.throws(() => owner.execute('undoLastSaleEntry', undo('u1')), RoleViolationError);
  assert.deepEqual(owner.executed, []);
});
