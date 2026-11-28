import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const dist = new URL('./dist/', import.meta.url);
const html = readFileSync(new URL('index.html', dist), 'utf8');
assert.match(html, /<div id="root"><\/div>/);
const script = html.match(/src="([^"]+\.js)"/)?.[1];
assert.ok(script, 'built entry script missing in dist/index.html');
const asset = script.replace(/^\//, '');
assert.ok(existsSync(new URL(asset, dist)), `built asset missing: ${asset}`);

// Route-level lazy splits pages into separate chunks; check every emitted chunk.
const assets = new URL('assets/', dist);
const chunks = readdirSync(assets).filter((name) => name.endsWith('.js'));
assert.ok(chunks.length >= 6, `expected code-split chunks, found ${chunks.length}`);
const bundle = chunks.map((name) => readFileSync(new URL(name, assets), 'utf8')).join('\n');

for (const needle of [
  '/auth/sign-in',
  '/auth/worker-credentials',
  '/catalogue/categories',
  '/catalogue/products/rename',
  '/catalogue/products/price',
  '/stock/opening-count',
  '/stock/transfer',
  '/sale-entries',
  '/totals?date=',
  'application/json',
  'Combined Total',
  'Assigned Shift',
  'Page not found',
  'Recorded activity only',
]) {
  assert.ok(bundle.includes(needle), `built JS is missing: ${needle}`);
}
console.log(`dashboard build check: ok (${chunks.length} JS chunks scanned)`);
