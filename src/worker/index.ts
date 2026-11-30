import {
  AuthenticationError,
  createAuth,
  seedOwnerCredential,
  type AuthCore,
  type AuthDeps,
} from '../core/auth.ts';
import { createD1CatalogueStore, type CatalogueStore, type D1CatalogueDatabase } from '../core/catalogue.ts';
import {
  createD1CredentialStore,
  createSignInRateLimiter,
  type D1CredentialDatabase,
  type SignInKey,
} from '../core/credentials.ts';
import { createD1SaleStore, type D1SaleDatabase } from '../core/sales.ts';
import { createD1StockStore, type D1StockDatabase } from '../core/stock.ts';
import { buildDayTotals } from '../core/totals.ts';
import {
  buildSaleEntry,
  buildUndo,
  RoleViolationError,
  type Location,
  type Product,
  type SaleEntryInput,
  type Shift,
  type UndoInput,
} from '../core/seam.ts';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DB: D1CredentialDatabase & D1StockDatabase & D1SaleDatabase & D1CatalogueDatabase;
  OWNER_USERNAME: string;
  OWNER_PASSWORD: string;
  TOKEN_SECRET: string;
}

const authCache = new Map<string, Promise<AuthCore>>();
function authFor(env: Env): Promise<AuthCore> {
  const key = `${env.OWNER_USERNAME}\u0000${env.OWNER_PASSWORD}\u0000${env.TOKEN_SECRET}`;
  const cached = authCache.get(key);
  if (cached) return cached;
  const pending = (async () => {
    const deps: AuthDeps = { store: createD1CredentialStore(env.DB), secret: env.TOKEN_SECRET };
    await seedOwnerCredential(deps, {
      username: env.OWNER_USERNAME,
      password: env.OWNER_PASSWORD,
    });
    return createAuth(deps);
  })();
  authCache.set(key, pending);
  pending.catch(() => {
    if (authCache.get(key) === pending) authCache.delete(key);
  });
  return pending;
}

function bearerToken(request: Request): string {
  const header = request.headers.get('Authorization') ?? '';
  return header.startsWith('Bearer ') ? header.slice(7) : '';
}

async function isOwner(request: Request, env: Env): Promise<boolean> {
  const caller = await (await authFor(env)).coreFor(bearerToken(request));
  return caller.role === 'owner';
}

async function catalogueWrite(request: Request, env: Env, write: (store: CatalogueStore) => Promise<void>): Promise<Response> {
  try {
    if (!(await isOwner(request, env))) return new Response('Forbidden', { status: 403 });
    await write(createD1CatalogueStore(env.DB));
    return new Response(null, { status: 201 });
  } catch (error) {
    if (error instanceof AuthenticationError) return new Response('Unauthorized', { status: 401 });
    if (error instanceof Error) return new Response(error.message, { status: 400 });
    throw error;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    // A browser navigation to a page URL must not be answered by a same-path API GET route.
    const wantsPage =
      request.method === 'GET' &&
      ((request.headers.get('accept') ?? '').includes('text/html') ||
        request.headers.get('sec-fetch-mode') === 'navigate');
    if (path === '/health' && !wantsPage) {
      return Response.json({ status: 'ok', role: 'owner' });
    }

    if (path === '/auth/sign-in' && request.method === 'POST') {
      const input = (await request.json()) as { username: string; password: string };
      const limiter = createSignInRateLimiter(env.DB);
      const key: SignInKey = {
        ip: request.headers.get('CF-Connecting-IP') || 'unknown',
        username: input.username ?? '',
      };
      if (await limiter.blocked(key)) return new Response('Too many requests', { status: 429 });
      try {
        const token = await (await authFor(env)).signIn(input);
        await limiter.clear(key);
        return Response.json({ token });
      } catch (error) {
        if (error instanceof AuthenticationError) {
          await limiter.recordFailure(key);
          return new Response('Invalid credentials', { status: 401 });
        }
        throw error;
      }
    }

    if (path === '/auth/worker-credentials' && request.method === 'POST') {
      const header = request.headers.get('Authorization') ?? '';
      const token = header.startsWith('Bearer ') ? header.slice(7) : '';
      const input = (await request.json()) as { username: string; password: string; shift: Shift };
      try {
        await (await authFor(env)).createWorkerCredential(token, input);
        return new Response(null, { status: 201 });
      } catch (error) {
        if (error instanceof AuthenticationError) return new Response('Unauthorized', { status: 401 });
        if (error instanceof RoleViolationError) return new Response('Forbidden', { status: 403 });
        throw error;
      }
    }

    if (path === '/catalogue' && request.method === 'GET' && !wantsPage) {
      try {
        if (!(await isOwner(request, env))) return new Response('Forbidden', { status: 403 });
        return Response.json(await createD1CatalogueStore(env.DB).catalogue());
      } catch (error) {
        if (error instanceof AuthenticationError) return new Response('Unauthorized', { status: 401 });
        throw error;
      }
    }

    if (path === '/catalogue/categories' && request.method === 'POST') {
      const { name } = (await request.json()) as { name: string };
      return catalogueWrite(request, env, (store) => store.createCategory(name));
    }

    if (path === '/catalogue/products' && request.method === 'POST') {
      const input = (await request.json()) as Product;
      return catalogueWrite(request, env, (store) => store.createProduct(input));
    }

    if (path === '/catalogue/products/rename' && request.method === 'POST') {
      const { currentName, newName } = (await request.json()) as { currentName: string; newName: string };
      return catalogueWrite(request, env, (store) => store.renameProduct(currentName, newName));
    }

    if (path === '/catalogue/products/price' && request.method === 'POST') {
      const { name, unitPrice } = (await request.json()) as { name: string; unitPrice: number };
      return catalogueWrite(request, env, (store) => store.changeUnitPrice(name, unitPrice));
    }

    // Opening stock lives in D1 alongside the catalogue.
    if (path === '/stock' && request.method === 'GET' && !wantsPage) {
      try {
        if (!(await isOwner(request, env))) return new Response('Forbidden', { status: 403 });
        const store = createD1StockStore(env.DB);
        return Response.json({
          openingCounts: await store.openingCounts(),
          stockMovements: await store.stockMovements(),
        });
      } catch (error) {
        if (error instanceof AuthenticationError) return new Response('Unauthorized', { status: 401 });
        throw error;
      }
    }

    if (path === '/stock/opening-count' && request.method === 'POST') {
      const { product, location, quantity } = (await request.json()) as {
        product: string;
        location: Location;
        quantity: number;
      };
      try {
        if (!(await isOwner(request, env))) return new Response('Forbidden', { status: 403 });
        const catalogue = await createD1CatalogueStore(env.DB).catalogue();
        if (!catalogue.products.some((item) => item.name === product)) {
          return new Response('Unknown product', { status: 400 });
        }
        await createD1StockStore(env.DB).setOpeningCount(product, location, quantity);
        return new Response(null, { status: 201 });
      } catch (error) {
        if (error instanceof AuthenticationError) return new Response('Unauthorized', { status: 401 });
        if (error instanceof Error) return new Response(error.message, { status: 400 });
        throw error;
      }
    }

    // Owner records a Transfer from Debou to Comptoir; no automatic low-stock trigger exists.
    if (path === '/stock/transfer' && request.method === 'POST') {
      const { product, quantity } = (await request.json()) as { product: string; quantity: number };
      try {
        if (!(await isOwner(request, env))) return new Response('Forbidden', { status: 403 });
        const catalogue = await createD1CatalogueStore(env.DB).catalogue();
        if (!catalogue.products.some((item) => item.name === product)) {
          return new Response('Unknown product', { status: 400 });
        }
        await createD1StockStore(env.DB).transfer(product, quantity);
        return new Response(null, { status: 201 });
      } catch (error) {
        if (error instanceof AuthenticationError) return new Response('Unauthorized', { status: 401 });
        if (error instanceof Error) return new Response(error.message, { status: 400 });
        throw error;
      }
    }

    // Synced taps land in D1: the assigned Shift comes from the credential, never the tap body.
    if (path === '/sale-entries/sync' && request.method === 'POST') {
      try {
        const identity = await (await authFor(env)).identityFor(bearerToken(request));
        if (identity.role !== 'worker') return new Response('Forbidden', { status: 403 });
        if (!identity.shift) return new Response('Worker has no assigned Shift', { status: 400 });
        const { entries } = (await request.json()) as { entries: SaleEntryInput[] };
        if (!Array.isArray(entries)) return new Response('SaleEntry batch required', { status: 400 });
        const products = (await createD1CatalogueStore(env.DB).catalogue()).products;
        const store = createD1SaleStore(env.DB);
        let recorded = 0;
        for (const input of entries) {
          const product = products.find((item) => item.name === input?.product);
          if (!product) return new Response('Unknown product', { status: 400 });
          const entry = buildSaleEntry({ ...input, worker: identity.id, shift: identity.shift }, product.unitPrice);
          if (!(await store.append(entry))) continue; // replayed idempotency key: no second entry
          recorded += 1;
        }
        return Response.json({ recorded });
      } catch (error) {
        if (error instanceof AuthenticationError) return new Response('Unauthorized', { status: 401 });
        if (error instanceof Error) return new Response(error.message, { status: 400 });
        throw error;
      }
    }

    // A Worker undoes their own last SaleEntry: identity is taken from the token, never the body.
    if (path === '/sale-entries/undo' && request.method === 'POST') {
      try {
        const auth = await authFor(env);
        const { id: worker, role } = await auth.identityFor(bearerToken(request));
        if (role !== 'worker') return new Response('Forbidden', { status: 403 });
        const { id, targetId, undoneAt } = (await request.json()) as Partial<UndoInput>;
        const store = createD1SaleStore(env.DB);
        const [entries, undos] = await Promise.all([store.entries(), store.undos()]);
        const undo = buildUndo(entries, new Set(undos.map((item) => item.targetId)), {
          id: id ?? '',
          worker,
          undoneAt: undoneAt ?? '',
          ...(targetId ? { targetId } : {}),
        });
        if (!(await store.appendUndo(undo))) return new Response('SaleEntry already undone', { status: 400 });
        return Response.json({ undo });
      } catch (error) {
        if (error instanceof AuthenticationError) return new Response('Unauthorized', { status: 401 });
        if (error instanceof Error) return new Response(error.message, { status: 400 });
        throw error;
      }
    }

    // Owner reads the central SaleEntry log; dashboard shows the recorded quantity.
    if (path === '/sale-entries' && request.method === 'GET' && !wantsPage) {
      try {
        if (!(await isOwner(request, env))) return new Response('Forbidden', { status: 403 });
        const store = createD1SaleStore(env.DB);
        const [entries, undos] = await Promise.all([store.entries(), store.undos()]);
        const totalQuantity =
          entries.reduce((sum, entry) => sum + entry.quantity, 0) +
          undos.reduce((sum, undo) => sum + undo.quantity, 0);
        return Response.json({ entries, undos, totalQuantity });
      } catch (error) {
        if (error instanceof AuthenticationError) return new Response('Unauthorized', { status: 401 });
        throw error;
      }
    }

    // Per-Shift and Combined Totals are derived from recorded SaleEntries and Undos, never guessed.
    if (path === '/totals' && request.method === 'GET' && !wantsPage) {
      try {
        if (!(await isOwner(request, env))) return new Response('Forbidden', { status: 403 });
        const date = url.searchParams.get('date') ?? '';
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return new Response('date required (YYYY-MM-DD)', { status: 400 });
        const store = createD1SaleStore(env.DB);
        const [entries, undos] = await Promise.all([store.entries(), store.undos()]);
        return Response.json(buildDayTotals(entries, undos, date));
      } catch (error) {
        if (error instanceof AuthenticationError) return new Response('Unauthorized', { status: 401 });
        throw error;
      }
    }

    // A Worker sees Product quantities only: no Unit Price or money figures.
    if (path === '/worker/products' && request.method === 'GET' && !wantsPage) {
      try {
        const caller = await (await authFor(env)).coreFor(bearerToken(request));
        if (caller.role !== 'worker') return new Response('Forbidden', { status: 403 });
        const quantities = await createD1SaleStore(env.DB).quantitiesByProduct();
        const byProduct = new Map(quantities.map((item) => [item.product, item.quantity]));
        const products = (await createD1CatalogueStore(env.DB).catalogue()).products.map(
          ({ name, unitLabel }) => ({ name, unitLabel, quantity: byProduct.get(name) ?? 0 }),
        );
        return Response.json({ products });
      } catch (error) {
        if (error instanceof AuthenticationError) return new Response('Unauthorized', { status: 401 });
        throw error;
      }
    }

    // Unknown API requests must not fall through to the SPA shell.
    const accept = request.headers.get('Accept')?.toLowerCase() ?? '';
    if (accept.includes('application/json') || !['GET', 'HEAD'].includes(request.method)) {
      return Response.json({ message: 'The requested API route does not exist.' }, { status: 404 });
    }

    return env.ASSETS.fetch(request);
  },
};
