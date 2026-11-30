import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const dist = new URL('./dist/', import.meta.url);
const html = readFileSync(new URL('index.html', dist), 'utf8');
assert.match(html, /<div id="root"><\/div>/);
const imports = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((match) => match[1]);
assert.ok(imports.some((path) => /^\/assets\/index-.*\.js$/.test(path)), 'built entry script missing in dist/index.html');
assert.ok(imports.some((path) => /^\/assets\/index-.*\.css$/.test(path)), 'built stylesheet missing in dist/index.html');
for (const path of imports) {
  const asset = path.replace(/^\//, '');
  assert.ok(existsSync(new URL(asset, dist)), `built asset missing: ${asset}`);
}

// Route-level lazy splits each named page into its own chunk.
const assets = new URL('assets/', dist);
const chunks = readdirSync(assets).filter((name) => name.endsWith('.js'));
for (const page of ['Overview', 'Catalogue', 'Stock', 'History', 'Credentials', 'NotFound']) {
  assert.ok(chunks.some((name) => name.startsWith(`${page}-`)), `built JS is missing the ${page} page chunk`);
}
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
