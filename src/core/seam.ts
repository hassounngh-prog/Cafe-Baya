export type Role = 'owner' | 'worker';

export type Command =
  | 'createCategory'
  | 'createProduct'
  | 'renameProduct'
  | 'changeUnitPrice'
  | 'setOpeningCount'
  | 'recordTransfer'
  | 'recordSaleEntry'
  | 'syncSaleEntries'
  | 'undoLastSaleEntry';

export const commandRole: Record<Command, Role> = {
  createCategory: 'owner',
  createProduct: 'owner',
  renameProduct: 'owner',
  changeUnitPrice: 'owner',
  setOpeningCount: 'owner',
  recordTransfer: 'owner',
  recordSaleEntry: 'worker',
  syncSaleEntries: 'worker',
  undoLastSaleEntry: 'worker',
};

export class RoleViolationError extends Error {
  constructor(role: Role, target: string) {
    super(`Role '${role}' cannot access ${target}`);
    this.name = 'RoleViolationError';
  }
}

export interface Product {
  name: string;
  unitPrice: number;
  unitLabel: string;
  category: string;
}

// Categories group Products for display only; no pricing, stock or workflow rules attach.
export interface Catalogue {
  categories: string[];
  products: Product[];
}

// Stock is tracked separately in Debou (storage) and Comptoir (counter).
export type Location = 'debou' | 'comptoir';

export const LOCATIONS: readonly Location[] = ['debou', 'comptoir'];

// An opening count is itself recorded as a StockMovement, so opening state derives from activity.
export interface OpeningCount {
  product: string;
  location: Location;
  quantity: number;
}

export interface StockMovement {
  product: string;
  location: Location;
  quantity: number;
  kind: 'opening' | 'sale' | 'undo' | 'transfer';
}

// A Transfer has one location per recorded movement, so moving stock needs a pair of them.
export interface TransferInput {
  product: string;
  quantity: number;
}

// Shared validation so the in-memory seam and the D1 transfer path record the same pair.
export function buildTransferMovements(input: TransferInput): StockMovement[] {
  if (!input?.product) throw new Error('Product required');
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) throw new Error('Invalid transfer quantity');
  return [
    { product: input.product, location: 'debou', quantity: -input.quantity, kind: 'transfer' },
    { product: input.product, location: 'comptoir', quantity: input.quantity, kind: 'transfer' },
  ];
}

// One of the two fixed recording windows, in Tunisia time (Africa/Tunis, UTC+1 year-round).
export type Shift = 'morning' | 'afternoon';

export const SHIFTS: readonly Shift[] = ['morning', 'afternoon'];

export const SHIFT_WINDOWS: Record<Shift, { start: number; end: number }> = {
  morning: { start: 6, end: 14 },
  afternoon: { start: 14, end: 22 },
};

// A tap recorded on the device before sync. IDs and idempotency keys are client-generated.
export interface SaleEntryInput {
  id: string;
  idempotencyKey: string;
  product: string;
  worker: string;
  shift: Shift;
  recordedAt: string;
}

// Immutable: quantity is always one unit and the Unit Price is snapshotted by the Core at sync.
export interface SaleEntry extends SaleEntryInput {
  unitPriceSnapshot: number;
  readonly quantity: 1;
}

export function tunisiaHour(recordedAt: string): number {
  const date = new Date(recordedAt);
  if (Number.isNaN(date.getTime())) throw new Error('Invalid recordedAt');
  const hour = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Tunis',
    hour: '2-digit',
    hourCycle: 'h23',
  })
    .formatToParts(date)
    .find((part) => part.type === 'hour')?.value;
  return Number(hour);
}

// Calendar date of a timestamp in Tunisia time; both Shifts start on the same date as their entries.
export function tunisiaDate(recordedAt: string): string {
  const date = new Date(recordedAt);
  if (Number.isNaN(date.getTime())) throw new Error('Invalid recordedAt');
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Tunis',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: string): string => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

// A tap outside the assigned Shift is rejected. The window starts inclusive, ends exclusive.
export function isWithinShift(recordedAt: string, shift: Shift): boolean {
  const window = SHIFT_WINDOWS[shift];
  if (!window) throw new Error('Invalid shift');
  const hour = tunisiaHour(recordedAt);
  return hour >= window.start && hour < window.end;
}

// Shared validation so the in-memory seam and the D1 sync path enforce the same rules.
export function buildSaleEntry(input: SaleEntryInput, unitPrice: number): SaleEntry {
  if (!input || !input.id || !input.idempotencyKey || !input.product || !input.worker) {
    throw new Error('SaleEntry id, idempotency key, product and worker required');
  }
  if (!isWithinShift(input.recordedAt, input.shift)) throw new Error('Tap outside assigned Shift');
  if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new Error('Invalid unit price');
  const { id, idempotencyKey, product, worker, shift, recordedAt } = input;
  return Object.freeze({
    id,
    idempotencyKey,
    product,
    worker,
    shift,
    recordedAt,
    unitPriceSnapshot: unitPrice,
    quantity: 1 as const,
  });
}

export interface UndoInput {
  id: string;
  // The calling Worker; the HTTP boundary takes this from the token, never from the body.
  worker: string;
  undoneAt: string;
  // When omitted the last un-undone SaleEntry is targeted; an explicit id must be the caller's own last.
  targetId?: string;
}

// An Undo is its own recorded action: quantity -1 cancels the one unit, money and stock included.
export interface Undo {
  id: string;
  targetId: string;
  worker: string;
  product: string;
  quantity: -1;
  unitPriceSnapshot: number;
  undoneAt: string;
}

export const UNDO_WINDOW_MS = 2 * 60 * 1000;

// Shared validation: the in-memory seam and the D1 undo route enforce the same rules.
export function buildUndo(
  entries: readonly SaleEntry[],
  undoneIds: ReadonlySet<string>,
  input: UndoInput,
): Undo {
  if (!input?.id || !input.worker || !input.undoneAt) {
    throw new Error('Undo id, worker and undoneAt required');
  }
  const undoneAt = new Date(input.undoneAt);
  if (Number.isNaN(undoneAt.getTime())) throw new Error('Invalid undoneAt');

  const newest = (rows: readonly SaleEntry[]): SaleEntry | undefined =>
    [...rows].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt)).at(-1);

  let target: SaleEntry | undefined;
  if (input.targetId) {
    target = entries.find((entry) => entry.id === input.targetId);
    if (!target) throw new Error('Unknown SaleEntry');
    if (target.worker !== input.worker) throw new Error('Not your SaleEntry');
    if (undoneIds.has(target.id)) throw new Error('SaleEntry already undone');
    const ownLast = newest(entries.filter((entry) => entry.worker === input.worker && !undoneIds.has(entry.id)));
    if (!ownLast || ownLast.id !== target.id) throw new Error('Not your most recent SaleEntry');
  } else {
    target = newest(entries.filter((entry) => !undoneIds.has(entry.id)));
    if (!target) throw new Error('No SaleEntry to undo');
    if (target.worker !== input.worker) throw new Error('Not your SaleEntry');
  }

  const elapsed = undoneAt.getTime() - new Date(target.recordedAt).getTime();
  if (elapsed < 0 || elapsed > UNDO_WINDOW_MS) throw new Error('Undo window closed');
  // The Shift must still be open in Tunisia time at the moment of the Undo.
  if (!isWithinShift(input.undoneAt, target.shift)) throw new Error('Shift has ended');

  return Object.freeze({
    id: input.id,
    targetId: target.id,
    worker: input.worker,
    product: target.product,
    quantity: -1 as const,
    unitPriceSnapshot: target.unitPriceSnapshot,
    undoneAt: input.undoneAt,
  });
}

// Money is quantity × the Unit Price snapshot; quantity and money derive only from recorded activity.
export interface Totals {
  quantity: number;
  money: number;
}

// The two Shifts that started on one Tunisia calendar date, and their sum.
export interface DayTotals {
  date: string;
  morning: Totals;
  afternoon: Totals;
  combined: Totals;
}

export interface OwnerCore {
  createCategory(name: string): void;
  createProduct(input: Product): void;
  renameProduct(currentName: string, newName: string): void;
  changeUnitPrice(name: string, unitPrice: number): void;
  setOpeningCount(product: string, location: Location, quantity: number): void;
  // Moves an explicit quantity from Debou to Comptoir; never triggered automatically.
  recordTransfer(product: string, quantity: number): void;
  catalogue(): Catalogue;
  openingCounts(): OpeningCount[];
  stockMovements(): StockMovement[];
  saleEntries(): SaleEntry[];
  undos(): Undo[];
  // Money and quantity per Shift for a date, plus the Combined Total of both Shifts.
  totalsForDate(date: string): DayTotals;
}

export interface WorkerCore {
  // One immutable entry per call; repeated taps produce repeated SaleEntries.
  recordSaleEntry(input: SaleEntryInput): SaleEntry;
  // Append-only batch; replaying the same idempotency key does not duplicate entries.
  syncSaleEntries(inputs: SaleEntryInput[]): SaleEntry[];
  // Reverses the caller's last SaleEntry inside the 2-minute, Shift-open window.
  undoLastSaleEntry(input: UndoInput): Undo;
}

// The single role-scoped seam shared by the dashboard, client and tests.
export interface OperationsCore {
  readonly role: Role;
  execute(command: Command, input?: unknown): unknown;
  asOwner(): OwnerCore;
  asWorker(): WorkerCore;
}
