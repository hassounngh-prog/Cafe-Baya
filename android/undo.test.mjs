import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

// Client ergonomics are a manual device check; this guards the Undo wiring that check exercises.
test('Android client wires the Worker Undo action to the Core and marks the reversal locally', () => {
  const activity = read('app/src/main/java/com/coffe/worker/MainActivity.kt');
  const api = read('app/src/main/java/com/coffe/worker/ApiClient.kt');
  const store = read('app/src/main/java/com/coffe/worker/SaleEntryStore.kt');

  assert.match(activity, /Undo last SaleEntry/);
  assert.match(activity, /api\.undo\(currentToken, entry\)/);
  assert.match(activity, /store\.markUndone\(entry\.id\)/);
  assert.match(api, /"\/sale-entries\/undo"/);
  assert.match(api, /\.put\("targetId", entry\.id\)/);
  assert.match(api, /\.put\("undoneAt"/);
  assert.match(store, /CREATE TABLE IF NOT EXISTS undos/);
  assert.match(store, /NOT IN \(SELECT target_id FROM undos\)/);
});

test('401 is distinct from offline and forces re-sign-in', () => {
  const api = read('app/src/main/java/com/coffe/worker/ApiClient.kt');
  const activity = read('app/src/main/java/com/coffe/worker/MainActivity.kt');

  assert.match(api, /class UnauthorizedException/);
  assert.match(api, /if \(code == 401\) throw UnauthorizedException\(\)/);
  assert.match(activity, /catch \(error: UnauthorizedException\)/);
  assert.match(activity, /token = null/);
  assert.match(activity, /Session expired/);
});

test('product tile counts only unsynced local entries', () => {
  const activity = read('app/src/main/java/com/coffe/worker/MainActivity.kt');
  const store = read('app/src/main/java/com/coffe/worker/SaleEntryStore.kt');

  assert.match(store, /CREATE TABLE IF NOT EXISTS synced/);
  assert.match(store, /fun markSynced/);
  assert.match(store, /fun unsynced\(\)/);
  assert.match(store, /NOT IN \(SELECT id FROM synced\)/);
  assert.match(activity, /store\.unsynced\(\)/);
  assert.match(activity, /store\.markSynced\(entries\)/);
});

test('wrapped passphrase is committed before the database opens', () => {
  const keystore = read('app/src/main/java/com/coffe/worker/KeystorePassphrase.kt');

  assert.match(keystore, /putString\(WRAPPED[^\n]*\.commit\(\)/);
  assert.doesNotMatch(keystore, /putString\(WRAPPED[^\n]*\.apply\(\)/);
});

// Finding 12: an entry still queued locally never reached the Core, so /undo refuses it.
test('Undo reverses unsynced entries locally and keeps them out of later sync batches', () => {
  const activity = read('app/src/main/java/com/coffe/worker/MainActivity.kt');

  // Unsynced entries are reversed locally instead of being posted to the Core.
  assert.match(activity, /if \(store\.unsynced\(\)\.any\s*\{[^}]*it\.id == entry\.id\s*\}/);
  // Later sync batches send only unsynced entries, so locally undone ones stay excluded.
  assert.match(activity, /val entries = store\.unsynced\(\)/);
});
