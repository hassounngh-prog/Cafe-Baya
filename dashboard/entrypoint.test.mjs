import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('dashboard entry point wires the Owner forms and pins Astryx/React', () => {
  const html = read('index.html');
  const main = read('src/main.tsx');
  const app = read('src/App.tsx');
  const pkg = JSON.parse(read('package.json'));

  assert.match(html, /<div id="root"><\/div>/);
  assert.match(html, /src="\/src\/main\.tsx"/);
  assert.match(main, /@astryxdesign\/core\/theme/);
  assert.match(main, /createRoot\(/);
  assert.equal(pkg.dependencies.react, '19.3.1');
  assert.equal(pkg.dependencies['@astryxdesign/core'], '0.7.17');
  assert.equal(pkg.dependencies['@astryxdesign/theme-neutral'], '0.7.17');

  assert.match(app, /fetch\('\/auth\/sign-in'/);
  assert.match(app, /fetch\('\/auth\/worker-credentials'/);
  assert.match(app, /Assigned Shift/);
  assert.match(app, /shift: workerShift/);
  assert.match(app, /'\/catalogue'/);
  assert.match(app, /'\/catalogue\/categories'/);
  assert.match(app, /'\/catalogue\/products'/);
  assert.match(app, /'\/catalogue\/products\/rename'/);
  assert.match(app, /'\/catalogue\/products\/price'/);
  assert.match(app, /fetch\('\/sale-entries'/);
  assert.match(app, /Total quantity/);
  assert.match(app, /fetch\(`\/totals\?date=/);
  assert.match(app, /Morning Shift, 06:00–14:00/);
  assert.match(app, /Combined Total/);
  assert.match(app, /product\.category === category/);
  assert.match(app, /Authorization: `Bearer \$\{token\}`/);
  assert.doesNotMatch(app, /localStorage|sessionStorage/);
});
