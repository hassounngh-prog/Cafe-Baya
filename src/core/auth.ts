import {
  ARGON2_PARAMS,
  equalBytes,
  hashPassword,
  verifyPassword,
  type CredentialStore,
  type HashParams,
} from './credentials.ts';
import { createInMemoryCore } from './in-memory.ts';
import { RoleViolationError, SHIFTS, type OperationsCore, type Role, type Shift } from './seam.ts';

export class AuthenticationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthenticationError';
  }
}

export interface AuthDeps {
  store: CredentialStore;
  // Signing key injected from the runtime environment; never hard-coded.
  secret: string;
  now?: () => number;
  tokenTtlMs?: number;
  hashParams?: HashParams;
}

export interface AuthCore {
  signIn(input: { username: string; password: string }): Promise<string>;
  createWorkerCredential(token: string, input: { username: string; password: string; shift: Shift }): Promise<void>;
  // Identity comes from the signed token, never from request bodies.
  identityFor(token: string): Promise<{ id: string; role: Role; shift?: Shift }>;
  coreFor(token: string): Promise<OperationsCore>;
}

export async function seedOwnerCredential(
  deps: AuthDeps,
  input: { username: string; password: string },
): Promise<void> {
  if (await deps.store.findByUsername(input.username)) return;
  await deps.store.insert({
    id: crypto.randomUUID(),
    username: input.username,
    role: 'owner',
    passwordHash: hashPassword(input.password, deps.hashParams ?? ARGON2_PARAMS),
  });
}

export function createAuth(deps: AuthDeps): AuthCore {
  const now = deps.now ?? (() => Date.now());
  const ttlMs = deps.tokenTtlMs ?? 15 * 60 * 1000;
  const params = deps.hashParams ?? ARGON2_PARAMS;
  const encoder = new TextEncoder();
  let keyPromise: Promise<CryptoKey> | undefined;

  const signingKey = (): Promise<CryptoKey> =>
    (keyPromise ??= crypto.subtle.importKey(
      'raw',
      encoder.encode(deps.secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    ));

  const sign = async (payload: string): Promise<string> => {
    const signature = await crypto.subtle.sign('HMAC', await signingKey(), encoder.encode(payload));
    return `${payload}.${toBase64url(new Uint8Array(signature))}`;
  };

  const authenticate = async (token: string): Promise<{ id: string; role: Role; shift?: Shift }> => {
    const separator = token.indexOf('.');
    if (separator < 1 || token.indexOf('.', separator + 1) !== -1) {
      throw new AuthenticationError('Invalid token');
    }
    const payload = token.slice(0, separator);
    const provided = fromBase64url(token.slice(separator + 1));
    const expected = new Uint8Array(
      await crypto.subtle.sign('HMAC', await signingKey(), encoder.encode(payload)),
    );
    if (!equalBytes(provided, expected)) throw new AuthenticationError('Invalid token');

    let claims: { sub: string; role: Role; exp: number; shift?: Shift };
    try {
      claims = JSON.parse(new TextDecoder().decode(fromBase64url(payload)));
    } catch {
      throw new AuthenticationError('Invalid token');
    }
    if (
      !claims ||
      typeof claims.sub !== 'string' ||
      (claims.role !== 'owner' && claims.role !== 'worker') ||
      typeof claims.exp !== 'number' ||
      (claims.shift !== undefined && !SHIFTS.includes(claims.shift))
    ) {
      throw new AuthenticationError('Invalid token');
    }
    if (claims.exp <= now()) throw new AuthenticationError('Token expired');
    return { id: claims.sub, role: claims.role, ...(claims.shift ? { shift: claims.shift } : {}) };
  };

  return {
    async signIn({ username, password }) {
      const record = await deps.store.findByUsername(username);
      if (!record || !verifyPassword(record.passwordHash, password)) {
        throw new AuthenticationError('Invalid credentials');
      }
      const claims = {
        sub: record.id,
        role: record.role,
        exp: now() + ttlMs,
        ...(record.shift ? { shift: record.shift } : {}),
      };
      return sign(toBase64url(encoder.encode(JSON.stringify(claims))));
    },

    async createWorkerCredential(token, { username, password, shift }) {
      const { role } = await authenticate(token);
      if (role !== 'owner') throw new RoleViolationError(role, "command 'createWorkerCredential'");
      if (!SHIFTS.includes(shift)) throw new Error('Invalid shift');
      if (await deps.store.findByUsername(username)) {
        throw new Error('Credential already exists');
      }
      await deps.store.insert({
        id: crypto.randomUUID(),
        username,
        role: 'worker',
        passwordHash: hashPassword(password, params),
        shift,
      });
    },

    identityFor: async (token) => authenticate(token),

    async coreFor(token) {
      const { role } = await authenticate(token);
      return createInMemoryCore(role);
    },
  };
}

function toBase64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64url(text: string): Uint8Array {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}
