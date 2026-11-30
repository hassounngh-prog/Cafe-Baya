import { argon2id } from '@noble/hashes/argon2';
import { bytesToHex, hexToBytes, randomBytes, utf8ToBytes } from '@noble/hashes/utils';
import type { Role, Shift } from './seam.ts';

export type HashParams = { t: number; m: number; p: number };

// Workers-safe Argon2id profile: 256 KiB, one pass, one lane (free-tier CPU ceiling).
// Existing hashes keep their embedded params; credentials must be rehashed after this change.
export const ARGON2_PARAMS: HashParams = { t: 1, m: 256, p: 1 };

export interface CredentialRecord {
  id: string;
  username: string;
  role: Role;
  passwordHash: string;
  // Only Workers have an assigned Shift; Owners and legacy records may omit it.
  shift?: Shift;
}

export interface CredentialStore {
  insert(record: CredentialRecord): Promise<void>;
  findByUsername(username: string): Promise<CredentialRecord | undefined>;
}

export interface SignInKey {
  ip: string;
  username: string;
}

export const SIGN_IN_FAILURE_LIMIT = 5;
export const SIGN_IN_WINDOW_MS = 15 * 60 * 1000;

// Minimal structural type: avoids a Workers-only SDK dependency in the seam.
export interface D1RateLimitDatabase {
  prepare(sql: string): {
    bind(...values: unknown[]): {
      run(): Promise<unknown>;
      first<T>(): Promise<T | null>;
    };
  };
}

export interface SignInRateLimiter {
  blocked(key: SignInKey): Promise<boolean>;
  recordFailure(key: SignInKey): Promise<void>;
  clear(key: SignInKey): Promise<void>;
}

// Failures are an event log: count recent rows per IP+username, delete them all on success.
export function createSignInRateLimiter(db: D1RateLimitDatabase, now: () => number = Date.now): SignInRateLimiter {
  const recent = (key: SignInKey) =>
    db
      .prepare('SELECT COUNT(*) AS count FROM auth_sign_in_failures WHERE ip = ? AND username = ? AND failed_at > ?')
      .bind(key.ip, key.username, now() - SIGN_IN_WINDOW_MS)
      .first<{ count: number }>();
  return {
    async blocked(key) {
      return ((await recent(key))?.count ?? 0) >= SIGN_IN_FAILURE_LIMIT;
    },
    async recordFailure(key) {
      await db
        .prepare('INSERT INTO auth_sign_in_failures (ip, username, failed_at) VALUES (?, ?, ?)')
        .bind(key.ip, key.username, now())
        .run();
    },
    async clear(key) {
      await db
        .prepare('DELETE FROM auth_sign_in_failures WHERE ip = ? AND username = ?')
        .bind(key.ip, key.username)
        .run();
    },
  };
}

// Minimal structural type: avoids a Workers-only SDK dependency in the seam.
export interface D1CredentialDatabase {
  prepare(sql: string): {
    bind(...values: unknown[]): {
      run(): Promise<unknown>;
      first<T>(): Promise<T | null>;
    };
  };
}

export function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export function hashPassword(password: string, params: HashParams = ARGON2_PARAMS): string {
  const salt = randomBytes(16);
  const hash = argon2id(utf8ToBytes(password), salt, { ...params });
  return `$argon2id$v=19$m=${params.m},t=${params.t},p=${params.p}$${bytesToHex(salt)}$${bytesToHex(hash)}`;
}

export function verifyPassword(stored: string, password: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[1] !== 'argon2id' || parts[2] !== 'v=19') return false;
  const params = parseParams(parts[3]);
  if (!params) return false;
  const expected = hexToBytes(parts[5]);
  const actual = argon2id(utf8ToBytes(password), hexToBytes(parts[4]), params);
  return equalBytes(actual, expected);
}

function parseParams(text: string): HashParams | undefined {
  const values = new Map<string, number>();
  for (const item of text.split(',')) {
    const [key, value] = item.split('=');
    values.set(key, Number(value));
  }
  const { t, m, p } = { t: values.get('t'), m: values.get('m'), p: values.get('p') };
  if (!t || !m || !p) return undefined;
  return { t, m, p };
}

export function createInMemoryCredentialStore(): CredentialStore {
  const byUsername = new Map<string, CredentialRecord>();
  return {
    async insert(record) {
      if (byUsername.has(record.username)) throw new Error('Credential already exists');
      byUsername.set(record.username, record);
    },
    async findByUsername(username) {
      return byUsername.get(username);
    },
  };
}

export function createD1CredentialStore(db: D1CredentialDatabase): CredentialStore {
  return {
    async insert(record) {
      await db
        .prepare('INSERT INTO credentials (id, username, role, password_hash, shift) VALUES (?, ?, ?, ?, ?)')
        .bind(record.id, record.username, record.role, record.passwordHash, record.shift ?? null)
        .run();
    },
    async findByUsername(username) {
      const row = await db
        .prepare('SELECT id, username, role, password_hash AS passwordHash, shift FROM credentials WHERE username = ?')
        .bind(username)
        .first<CredentialRecord>();
      return row ?? undefined;
    },
  };
}
