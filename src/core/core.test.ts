import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInMemoryCore } from './in-memory.ts';
import { RoleViolationError, type Location } from './seam.ts';

test('Worker cannot reach Owner commands', () => {
  const worker = createInMemoryCore('worker');
  assert.throws(() => worker.asOwner(), RoleViolationError);
  for (const command of ['createCategory', 'createProduct', 'renameProduct', 'changeUnitPrice', 'setOpeningCount', 'recordTransfer'] as const) {
    assert.throws(() => worker.execute(command, {}), RoleViolationError);
  }
  assert.deepEqual(worker.executed, []);
});

test('Owner cannot reach Worker commands', () => {
  const owner = createInMemoryCore('owner');
  assert.throws(() => owner.asWorker(), RoleViolationError);
  assert.throws(() => owner.execute('recordSaleEntry', { product: 'expresso' }), RoleViolationError);
  assert.deepEqual(owner.executed, []);
});

test('Owner facade dispatches Owner commands', () => {
  const owner = createInMemoryCore('owner');
  owner.asOwner().createCategory('coffee');
  owner.asOwner().createProduct({ name: 'expresso', unitPrice: 2, unitLabel: 'cup', category: 'coffee' });
  assert.deepEqual(owner.executed, ['createCategory', 'createProduct']);
});

test('Worker facade dispatches Worker commands', () => {
  const worker = createInMemoryCore('worker', {
    categories: ['coffee'],
    products: [{ name: 'expresso', unitPrice: 2, unitLabel: 'cup', category: 'coffee' }],
  });
  worker.asWorker().recordSaleEntry({
    id: 'e1',
    idempotencyKey: 'k1',
    product: 'expresso',
    worker: 'worker-1',
    shift: 'morning',
    recordedAt: '2026-11-28T08:00:00Z', // 09:00 Tunisia, inside the morning Shift
  });
  assert.deepEqual(worker.executed, ['recordSaleEntry']);
});

function ownerWithCoffee() {
  const owner = createInMemoryCore('owner');
  const catalogue = owner.asOwner();
  catalogue.createCategory('coffee');
  catalogue.createProduct({ name: 'expresso', unitPrice: 2, unitLabel: 'cup', category: 'coffee' });
  return { owner, catalogue };
}

test('Owner creates a Category and a Product with name, Unit Price, unit label and Category', () => {
  const { catalogue } = ownerWithCoffee();
  assert.deepEqual(catalogue.catalogue(), {
    categories: ['coffee'],
    products: [{ name: 'expresso', unitPrice: 2, unitLabel: 'cup', category: 'coffee' }],
  });
});

test('Owner renames a Product without editing recorded history', () => {
  const { catalogue } = ownerWithCoffee();
  // A recorded SaleEntry would hold a snapshot like this; catalogue writes must not touch it.
  const snapshot = { ...catalogue.catalogue().products[0] };
  catalogue.renameProduct('expresso', 'espresso');

  assert.deepEqual(snapshot, { name: 'expresso', unitPrice: 2, unitLabel: 'cup', category: 'coffee' });
  assert.deepEqual(catalogue.catalogue().products, [
    { name: 'espresso', unitPrice: 2, unitLabel: 'cup', category: 'coffee' },
  ]);
});

test('Owner changes Unit Price without editing recorded history', () => {
  const { catalogue } = ownerWithCoffee();
  const snapshot = { ...catalogue.catalogue().products[0] };
  catalogue.changeUnitPrice('expresso', 3);

  assert.equal(snapshot.unitPrice, 2);
  assert.equal(catalogue.catalogue().products[0].unitPrice, 3);
  assert.equal(catalogue.catalogue().products[0].name, 'expresso');
});

test('Products are grouped by Category and a Category carries no rules', () => {
  const { catalogue } = ownerWithCoffee();
  catalogue.createCategory('tea');
  catalogue.createProduct({ name: 'mint tea', unitPrice: 1.5, unitLabel: 'cup', category: 'tea' });

  const data = catalogue.catalogue();
  assert.deepEqual(data.categories, ['coffee', 'tea']);
  assert.deepEqual(
    data.categories.map((category) => ({
      category,
      products: data.products.filter((product) => product.category === category).map((product) => product.name),
    })),
    [
      { category: 'coffee', products: ['expresso'] },
      { category: 'tea', products: ['mint tea'] },
    ],
  );
  assert.deepEqual(Object.keys(data.products[0]).sort(), ['category', 'name', 'unitLabel', 'unitPrice']);
});

test('Catalogue writes reject unknown categories, duplicate names and invalid prices', () => {
  const { catalogue } = ownerWithCoffee();
  assert.throws(() => catalogue.createProduct({ name: 'latte', unitPrice: 3, unitLabel: 'cup', category: 'missing' }), /Unknown category/);
  assert.throws(() => catalogue.createProduct({ name: 'expresso', unitPrice: 3, unitLabel: 'cup', category: 'coffee' }), /already exists/);
  assert.throws(() => catalogue.changeUnitPrice('expresso', -1), /Invalid unit price/);
  assert.throws(() => catalogue.createCategory('coffee'), /already exists/);
  assert.deepEqual(catalogue.catalogue().products, [
    { name: 'expresso', unitPrice: 2, unitLabel: 'cup', category: 'coffee' },
  ]);
});

test('Owner sets an opening count for a Product in Debou and Comptoir', () => {
  const { owner, catalogue } = ownerWithCoffee();
  catalogue.setOpeningCount('expresso', 'debou', 40);
  catalogue.setOpeningCount('expresso', 'comptoir', 8);

  assert.deepEqual(catalogue.openingCounts(), [
    { product: 'expresso', location: 'debou', quantity: 40 },
    { product: 'expresso', location: 'comptoir', quantity: 8 },
  ]);
  assert.deepEqual(owner.executed, ['createCategory', 'createProduct', 'setOpeningCount', 'setOpeningCount']);
});

test('Each opening count is recorded as a StockMovement in the Core activity', () => {
  const { catalogue } = ownerWithCoffee();
  catalogue.setOpeningCount('expresso', 'debou', 12);

  assert.deepEqual(catalogue.stockMovements(), [
    { product: 'expresso', location: 'debou', quantity: 12, kind: 'opening' },
  ]);
});

test('An opening count cannot be edited once set', () => {
  const { owner, catalogue } = ownerWithCoffee();
  catalogue.setOpeningCount('expresso', 'comptoir', 5);

  assert.throws(() => catalogue.setOpeningCount('expresso', 'comptoir', 99), /already set/);
  assert.deepEqual(catalogue.openingCounts(), [{ product: 'expresso', location: 'comptoir', quantity: 5 }]);
  assert.deepEqual(catalogue.stockMovements(), [
    { product: 'expresso', location: 'comptoir', quantity: 5, kind: 'opening' },
  ]);
  assert.deepEqual(owner.executed, ['createCategory', 'createProduct', 'setOpeningCount']);
});

test('Opening counts reject unknown products, invalid locations and invalid quantities', () => {
  const { catalogue } = ownerWithCoffee();
  assert.throws(() => catalogue.setOpeningCount('missing', 'debou', 1), /Unknown product/);
  assert.throws(() => catalogue.setOpeningCount('expresso', 'store' as Location, 1), /Invalid location/);
  assert.throws(() => catalogue.setOpeningCount('expresso', 'debou', -1), /Invalid opening count/);
  assert.throws(() => catalogue.setOpeningCount('expresso', 'debou', 1.5), /Invalid opening count/);
  assert.deepEqual(catalogue.openingCounts(), []);
});

test('Owner Transfer decreases Debou, increases Comptoir and is recorded as StockMovements', () => {
  const { owner, catalogue } = ownerWithCoffee();
  catalogue.setOpeningCount('expresso', 'debou', 10);
  catalogue.setOpeningCount('expresso', 'comptoir', 1);

  // Low Comptoir stock alone triggers nothing: a Transfer is always an explicit command.
  assert.equal(catalogue.stockMovements().some((movement) => movement.kind === 'transfer'), false);

  catalogue.recordTransfer('expresso', 3);

  const transfers = catalogue.stockMovements().filter((movement) => movement.kind === 'transfer');
  assert.deepEqual(transfers, [
    { product: 'expresso', location: 'debou', quantity: -3, kind: 'transfer' },
    { product: 'expresso', location: 'comptoir', quantity: 3, kind: 'transfer' },
  ]);

  // Stock by location derives from the append-only movement log.
  const totals: Record<Location, number> = { debou: 0, comptoir: 0 };
  for (const movement of catalogue.stockMovements()) totals[movement.location] += movement.quantity;
  assert.deepEqual(totals, { debou: 7, comptoir: 4 });
  assert.deepEqual(owner.executed, [
    'createCategory',
    'createProduct',
    'setOpeningCount',
    'setOpeningCount',
    'recordTransfer',
  ]);
});

test('Transfer requires a known Product and an explicit positive integer quantity', () => {
  const { catalogue } = ownerWithCoffee();
  assert.throws(() => catalogue.recordTransfer('missing', 1), /Unknown product/);
  assert.throws(() => catalogue.recordTransfer('expresso', 0), /Invalid transfer quantity/);
  assert.throws(() => catalogue.recordTransfer('expresso', -2), /Invalid transfer quantity/);
  assert.throws(() => catalogue.recordTransfer('expresso', 1.5), /Invalid transfer quantity/);
  assert.deepEqual(catalogue.stockMovements(), []);
});
