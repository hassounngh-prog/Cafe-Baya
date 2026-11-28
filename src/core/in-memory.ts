import { buildSaleEntry, buildTransferMovements, buildUndo, commandRole, LOCATIONS, RoleViolationError } from './seam.ts';
import { buildDayTotals } from './totals.ts';
import type {
  Catalogue,
  Command,
  DayTotals,
  Location,
  OperationsCore,
  OpeningCount,
  OwnerCore,
  Product,
  Role,
  SaleEntry,
  SaleEntryInput,
  StockMovement,
  Undo,
  UndoInput,
  WorkerCore,
} from './seam.ts';

export interface InMemoryCore extends OperationsCore {
  readonly executed: Command[];
  // Role-agnostic reads let seam tests assert recorded activity without leaving the adapter.
  saleEntries(): SaleEntry[];
  stockMovements(): StockMovement[];
  undos(): Undo[];
  totalsForDate(date: string): DayTotals;
}

export interface InMemorySeed {
  categories?: string[];
  products?: Product[];
}

const validPrice = (price: number): boolean => Number.isFinite(price) && price >= 0;

// A seed lets the worker-side seam exercise catalogue-backed rules without an Owner core.
export function createInMemoryCore(role: Role, seed: InMemorySeed = {}): InMemoryCore {
  const executed: Command[] = [];
  const categories: string[] = [...(seed.categories ?? [])];
  const products: Product[] = (seed.products ?? []).map((product) => ({ ...product }));
  const movements: StockMovement[] = [];
  const saleEntries: SaleEntry[] = [];
  const undos: Undo[] = [];
  const undoneIds = new Set<string>();
  const seenKeys = new Set<string>();

  const snapshot = (): Catalogue => ({
    categories: [...categories],
    products: products.map((product) => ({ ...product })),
  });

  // Each new entry deducts only its own Product from Comptoir; replayed keys append nothing.
  const appendSaleEntries = (inputs: SaleEntryInput[]): SaleEntry[] => {
    const recorded: SaleEntry[] = [];
    for (const input of inputs) {
      if (!input) throw new Error('SaleEntry required');
      const product = products.find((item) => item.name === input.product);
      if (!product) throw new Error('Unknown product');
      if (seenKeys.has(input.idempotencyKey)) continue;
      const entry = buildSaleEntry(input, product.unitPrice);
      seenKeys.add(entry.idempotencyKey);
      saleEntries.push(entry);
      movements.push({ product: entry.product, location: 'comptoir', quantity: -1, kind: 'sale' });
      recorded.push(entry);
    }
    return recorded;
  };

  const execute = (command: Command, input?: unknown): unknown => {
    if (commandRole[command] !== role) {
      throw new RoleViolationError(role, `command '${command}'`);
    }

    let result: unknown;

    // Catalogue writes mutate only current state; a SaleEntry's Unit Price snapshot is never edited.
    switch (command) {
      case 'createCategory': {
        const { name } = input as { name: string };
        if (!name) throw new Error('Category name required');
        if (categories.includes(name)) throw new Error('Category already exists');
        categories.push(name);
        break;
      }
      case 'createProduct': {
        const product = input as Product;
        if (!product.name || !product.unitLabel) throw new Error('Product name and unit label required');
        if (products.some((item) => item.name === product.name)) throw new Error('Product already exists');
        if (!categories.includes(product.category)) throw new Error('Unknown category');
        if (!validPrice(product.unitPrice)) throw new Error('Invalid unit price');
        products.push({ ...product });
        break;
      }
      case 'renameProduct': {
        const { currentName, newName } = input as { currentName: string; newName: string };
        const product = products.find((item) => item.name === currentName);
        if (!product) throw new Error('Unknown product');
        if (!newName) throw new Error('Product name required');
        if (newName !== currentName && products.some((item) => item.name === newName)) {
          throw new Error('Product already exists');
        }
        product.name = newName;
        break;
      }
      case 'changeUnitPrice': {
        const { name, unitPrice } = input as { name: string; unitPrice: number };
        const product = products.find((item) => item.name === name);
        if (!product) throw new Error('Unknown product');
        if (!validPrice(unitPrice)) throw new Error('Invalid unit price');
        product.unitPrice = unitPrice;
        break;
      }
      case 'setOpeningCount': {
        const { product, location, quantity } = input as {
          product: string;
          location: Location;
          quantity: number;
        };
        if (!products.some((item) => item.name === product)) throw new Error('Unknown product');
        if (!LOCATIONS.includes(location)) throw new Error('Invalid location');
        if (!Number.isInteger(quantity) || quantity < 0) throw new Error('Invalid opening count');
        // Any recorded stock activity fixes the opening count; opening state derives from movements.
        if (movements.some((movement) => movement.product === product && movement.location === location)) {
          throw new Error('Opening count already set or stock activity recorded');
        }
        movements.push({ product, location, quantity, kind: 'opening' });
        break;
      }
      case 'recordTransfer': {
        const { product, quantity } = input as { product: string; quantity: number };
        if (!products.some((item) => item.name === product)) throw new Error('Unknown product');
        movements.push(...buildTransferMovements({ product, quantity }));
        break;
      }
      case 'recordSaleEntry': {
        result = appendSaleEntries([input as SaleEntryInput])[0];
        break;
      }
      case 'syncSaleEntries': {
        if (!Array.isArray(input)) throw new Error('SaleEntry batch required');
        result = appendSaleEntries(input as SaleEntryInput[]);
        break;
      }
      case 'undoLastSaleEntry': {
        const undo = buildUndo(saleEntries, undoneIds, input as UndoInput);
        undoneIds.add(undo.targetId);
        undos.push(undo);
        // The reversal is its own StockMovement; the original sale stays in the log.
        movements.push({ product: undo.product, location: 'comptoir', quantity: 1, kind: 'undo' });
        result = undo;
        break;
      }
    }

    executed.push(command);
    return result;
  };

  return {
    role,
    executed,
    execute,
    saleEntries: (): SaleEntry[] => saleEntries.map((entry) => ({ ...entry })),
    stockMovements: (): StockMovement[] => movements.map((movement) => ({ ...movement })),
    undos: (): Undo[] => undos.map((undo) => ({ ...undo })),
    totalsForDate: (date: string): DayTotals => buildDayTotals(saleEntries, undos, date),
    asOwner(): OwnerCore {
      if (role !== 'owner') throw new RoleViolationError(role, 'Owner commands');
      return {
        createCategory: (name) => execute('createCategory', { name }),
        createProduct: (input) => execute('createProduct', input),
        renameProduct: (currentName, newName) => execute('renameProduct', { currentName, newName }),
        changeUnitPrice: (name, unitPrice) => execute('changeUnitPrice', { name, unitPrice }),
        setOpeningCount: (product, location, quantity) => execute('setOpeningCount', { product, location, quantity }),
        recordTransfer: (product, quantity) => execute('recordTransfer', { product, quantity }),
        catalogue: snapshot,
        openingCounts: (): OpeningCount[] =>
          movements
            .filter((movement) => movement.kind === 'opening')
            .map(({ product, location, quantity }) => ({ product, location, quantity })),
        stockMovements: (): StockMovement[] => movements.map((movement) => ({ ...movement })),
        saleEntries: (): SaleEntry[] => saleEntries.map((entry) => ({ ...entry })),
        undos: (): Undo[] => undos.map((undo) => ({ ...undo })),
        totalsForDate: (date: string): DayTotals => buildDayTotals(saleEntries, undos, date),
      };
    },
    asWorker(): WorkerCore {
      if (role !== 'worker') throw new RoleViolationError(role, 'Worker commands');
      return {
        recordSaleEntry: (input) => execute('recordSaleEntry', input) as SaleEntry,
        syncSaleEntries: (inputs) => execute('syncSaleEntries', inputs) as SaleEntry[],
        undoLastSaleEntry: (input) => execute('undoLastSaleEntry', input) as Undo,
      };
    },
  };
}
