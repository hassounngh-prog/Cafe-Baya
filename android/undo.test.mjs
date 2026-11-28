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
