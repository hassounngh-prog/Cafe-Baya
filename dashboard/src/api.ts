// Short-lived Owner session: sessionStorage keeps the tab-scoped token only.
const TOKEN_KEY = 'coffe.owner.token';

export const getToken = (): string | null => sessionStorage.getItem(TOKEN_KEY);
export const saveToken = (token: string): void => sessionStorage.setItem(TOKEN_KEY, token);
export const clearSession = (): void => sessionStorage.removeItem(TOKEN_KEY);

export type Location = 'debou' | 'comptoir';
export type Shift = 'morning' | 'afternoon';
export type Product = { name: string; unitPrice: number; unitLabel: string; category: string };
export type Catalogue = { categories: string[]; products: Product[] };
export type OpeningCount = { product: string; location: Location; quantity: number };
export type StockMovement = {
  product: string;
  location: Location;
  quantity: number;
  kind: 'opening' | 'sale' | 'undo' | 'transfer';
};
export type StockData = { openingCounts: OpeningCount[]; stockMovements: StockMovement[] };
export type SaleEntry = {
  id: string;
  product: string;
  quantity: 1;
  unitPriceSnapshot: number;
  recordedAt: string;
  worker: string;
  shift: Shift;
};
export type Undo = {
  id: string;
  targetId: string;
  product: string;
  quantity: -1;
  unitPriceSnapshot: number;
  undoneAt: string;
  worker: string;
};
export type SalesData = { entries: SaleEntry[]; undos: Undo[]; totalQuantity: number };
export type Totals = { quantity: number; money: number };
export type DayTotals = { date: string; morning: Totals; afternoon: Totals; combined: Totals };

// The token payload is readable; the Worker still verifies its signature on every request.
function isOwnerToken(token: string): boolean {
  try {
    const raw = token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(raw.padEnd(Math.ceil(raw.length / 4) * 4, '='))) as { role?: string };
    return claims?.role === 'owner';
  } catch {
    return false;
  }
}

async function serverMessage(response: Response): Promise<string | null> {
  const raw = (await response.text()).trim();
  if (!raw) return null;
  try {
    const body: unknown = JSON.parse(raw);
    if (typeof body === 'string') return body.trim() || null;
    if (body && typeof body === 'object') {
      for (const key of ['message', 'error'] as const) {
        const value = (body as Record<string, unknown>)[key];
        if (typeof value === 'string' && value.trim()) return value.trim();
      }
    }
  } catch {
    // The server answers most failures with plain text.
  }
  return raw;
}

const reasons: Record<number, string> = {
  401: 'the Owner session is missing or expired',
  403: 'this Owner is not permitted to do it',
  404: 'the server has no such resource',
  500: 'the server could not complete the request',
  502: 'the upstream service failed',
  503: 'the server is temporarily unavailable',
};

// Last resort: still a specific sentence naming action, object and reason — never a bare code.
const noMessage = (action: string, object: string, status: number): string =>
  `Could not ${action} ${object}: the request failed because ${reasons[status] ?? 'the server rejected it'}.`;

async function request<T>(path: string, init: RequestInit, action: string, object: string): Promise<T> {
  const token = getToken();
  const response = await fetch(path, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: ['Bearer', token].join(' ') } : {}),
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) throw new Error((await serverMessage(response)) ?? noMessage(action, object, response.status));
  if (response.status === 204) return undefined as T;
  const raw = await response.text();
  return (raw ? (JSON.parse(raw) as T) : undefined) as T;
}

const post = <T,>(path: string, body: object, action: string, object: string): Promise<T> =>
  request<T>(path, { method: 'POST', body: JSON.stringify(body) }, action, object);

export const api = {
  async signIn(username: string, password: string): Promise<void> {
    const { token } = await request<{ token: string }>(
      '/auth/sign-in',
      { method: 'POST', body: JSON.stringify({ username, password }) },
      'sign in',
      'the Owner session',
    );
    if (!isOwnerToken(token)) throw new Error('That credential is not an Owner credential.');
    saveToken(token);
  },
  workerCredential(username: string, password: string, shift: Shift): Promise<void> {
    return post<void>('/auth/worker-credentials', { username, password, shift }, 'create', 'the Worker credential');
  },
  catalogue(): Promise<Catalogue> {
    return request<Catalogue>('/catalogue', {}, 'load', 'the Catalogue');
  },
  createCategory(name: string): Promise<void> {
    return post<void>('/catalogue/categories', { name }, 'create', 'the Category');
  },
  createProduct(input: Product): Promise<void> {
    return post<void>('/catalogue/products', input, 'create', 'the Product');
  },
  renameProduct(currentName: string, newName: string): Promise<void> {
    return post<void>('/catalogue/products/rename', { currentName, newName }, 'rename', 'the Product');
  },
  changePrice(name: string, unitPrice: number): Promise<void> {
    return post<void>('/catalogue/products/price', { name, unitPrice }, 'change the Unit Price of', 'the Product');
  },
  stock(): Promise<StockData> {
    return request<StockData>('/stock', {}, 'load', 'stock');
  },
  setOpeningCount(product: string, location: Location, quantity: number): Promise<void> {
    return post<void>('/stock/opening-count', { product, location, quantity }, 'set', 'the opening count');
  },
  transfer(product: string, quantity: number): Promise<void> {
    return post<void>('/stock/transfer', { product, quantity }, 'record', 'the Transfer');
  },
  saleEntries(): Promise<SalesData> {
    return request<SalesData>('/sale-entries', {}, 'load', 'the recorded sales');
  },
  totals(date: string): Promise<DayTotals> {
    return request<DayTotals>(`/totals?date=${date}`, {}, 'load', 'the Shift totals for that date');
  },
};
