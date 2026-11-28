import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const dist = new URL('./dist/', import.meta.url);
const html = readFileSync(new URL('index.html', dist), 'utf8');
assert.match(html, /<div id="root"><\/div>/);
const script = html.match(/src="([^"]+\.js)"/)?.[1];
assert.ok(script, 'built entry script missing in dist/index.html');
const asset = script.replace(/^\//, '');
assert.ok(existsSync(new URL(asset, dist)), `built asset missing: ${asset}`);
const bundle = readFileSync(new URL(asset, dist), 'utf8');
assert.match(bundle, /\/auth\/sign-in/);
assert.match(bundle, /\/auth\/worker-credentials/);
assert.match(bundle, /\/sale-entries/);
assert.match(bundle, /Stock movement history/);
console.log('dashboard build check: ok');
