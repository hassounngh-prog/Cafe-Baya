import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AuthenticationError, createAuth, seedOwnerCredential, type AuthDeps } from './auth.ts';
import {
  ARGON2_PARAMS,
  createInMemoryCredentialStore,
  hashPassword,
  verifyPassword,
} from './credentials.ts';
import type { InMemoryCore } from './in-memory.ts';
import { RoleViolationError } from './seam.ts';

// Fast profile keeps the suite quick; production uses ARGON2_PARAMS.
const FAST_HASH = { t: 1, m: 1024, p: 1 };
const TTL_MS = 60_000;

function clock(start = 1_000_000) {
  let current = start;
  return { now: () => current, advance: (ms: number) => (current += ms) };
}

function setup() {
  const time = clock();
  const store = createInMemoryCredentialStore();
  const deps: AuthDeps = {
    store,
    secret: crypto.randomUUID(),
    now: time.now,
    tokenTtlMs: TTL_MS,
    hashParams: FAST_HASH,
  };
  return { deps, store, time, auth: createAuth(deps) };
}

async function seedOwner(deps: AuthDeps) {
  const credential = { username: crypto.randomUUID(), password: crypto.randomUUID() };
  await seedOwnerCredential(deps, credential);
  return credential;
}

test('Production Argon2id params stay under the Workers CPU and memory ceiling', () => {
  assert.ok(ARGON2_PARAMS.m <= 256, `Argon2id m=${ARGON2_PARAMS.m} exceeds the Workers-safe 256 KiB ceiling`);
  assert.ok(ARGON2_PARAMS.t <= 1, `Argon2id t=${ARGON2_PARAMS.t} exceeds one pass`);
  assert.ok(ARGON2_PARAMS.p <= 1, `Argon2id p=${ARGON2_PARAMS.p} exceeds one lane`);
  const hash = hashPassword('workers-safe-profile');
  assert.match(hash, /^\$argon2id\$v=19\$m=256,t=1,p=1\$/);
  assert.equal(verifyPassword(hash, 'workers-safe-profile'), true);
});

test('Owner credential is an Argon2 hash and sign-in yields a short-lived token', async () => {
  const { deps, store, time, auth } = setup();
  const owner = await seedOwner(deps);

  const stored = await store.findByUsername(owner.username);
  assert.ok(stored);
  assert.equal(stored.role, 'owner');
  assert.match(stored.passwordHash, /^\$argon2id\$v=19\$m=\d+,t=\d+,p=\d+\$/);
  assert.equal(stored.passwordHash.includes(owner.password), false);

  const token = await auth.signIn(owner);
  assert.equal(token.split('.').length, 2);
  assert.equal((await auth.coreFor(token)).role, 'owner');

  await assert.rejects(
    () => auth.signIn({ username: owner.username, password: crypto.randomUUID() }),
    AuthenticationError,
  );
  await assert.rejects(
    () => auth.signIn({ username: crypto.randomUUID(), password: owner.password }),
    AuthenticationError,
  );

  time.advance(TTL_MS + 1);
  await assert.rejects(() => auth.coreFor(token), AuthenticationError);
});

test('Tampered tokens are rejected', async () => {
  const { deps, auth } = setup();
  const token = await auth.signIn(await seedOwner(deps));
  const [payload, signature] = token.split('.');
  // Flip the first signature char: its bits are always significant, unlike base64 padding.
  const tampered = `${payload}.${signature[0] === 'a' ? 'b' : 'a'}${signature.slice(1)}`;
  await assert.rejects(() => auth.coreFor(tampered), AuthenticationError);
});

test('Owner creates two Worker credentials and each Worker signs in', async () => {
  const { deps, auth } = setup();
  const ownerToken = await auth.signIn(await seedOwner(deps));
  const workerA = { username: crypto.randomUUID(), password: crypto.randomUUID(), shift: 'morning' as const };
  const workerB = { username: crypto.randomUUID(), password: crypto.randomUUID(), shift: 'afternoon' as const };

  await auth.createWorkerCredential(ownerToken, workerA);
  await auth.createWorkerCredential(ownerToken, workerB);

  const tokenA = await auth.signIn(workerA);
  const tokenB = await auth.signIn(workerB);
  assert.notEqual(tokenA, tokenB);
  assert.equal((await auth.coreFor(tokenA)).role, 'worker');
  assert.equal((await auth.coreFor(tokenB)).role, 'worker');
  assert.equal((await auth.identityFor(tokenA)).shift, 'morning');
  assert.equal((await auth.identityFor(tokenB)).shift, 'afternoon');
  await assert.rejects(() => auth.createWorkerCredential(ownerToken, workerA), /already exists/);
  await assert.rejects(
    () => auth.createWorkerCredential(ownerToken, { ...workerA, username: crypto.randomUUID(), shift: 'night' as 'morning' }),
    /Invalid shift/,
  );
});

test('Worker token cannot reach Owner commands', async () => {
  const { deps, auth } = setup();
  const ownerToken = await auth.signIn(await seedOwner(deps));
  const worker = { username: crypto.randomUUID(), password: crypto.randomUUID(), shift: 'afternoon' as const };
  await auth.createWorkerCredential(ownerToken, worker);
  const workerToken = await auth.signIn(worker);

  const core = await auth.coreFor(workerToken);
  assert.throws(() => core.asOwner(), RoleViolationError);
  assert.throws(() => core.execute('createProduct', { name: 'expresso' }), RoleViolationError);
  assert.deepEqual((core as InMemoryCore).executed, []);
  await assert.rejects(
    () => auth.createWorkerCredential(workerToken, {
      username: crypto.randomUUID(),
      password: crypto.randomUUID(),
      shift: 'morning',
    }),
    RoleViolationError,
  );
});

test('Owner token cannot record a SaleEntry', async () => {
  const { deps, auth } = setup();
  const core = await auth.coreFor(await auth.signIn(await seedOwner(deps)));
  assert.throws(() => core.asWorker(), RoleViolationError);
  assert.throws(() => core.execute('recordSaleEntry', { product: 'expresso' }), RoleViolationError);
  assert.deepEqual((core as InMemoryCore).executed, []);
});
