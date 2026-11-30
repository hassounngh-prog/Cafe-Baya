import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('wiring smoke test: dashboard routes, session and API paths are wired', () => {
  const html = read('index.html');
  const main = read('src/main.tsx');
  const app = read('src/App.tsx');
  const api = read('src/api.ts');
  const pkg = JSON.parse(read('package.json'));

  assert.match(html, /<div id="root"><\/div>/);
  assert.match(html, /src="\/src\/main\.tsx"/);
  assert.match(main, /@astryxdesign\/core\/theme/);
  assert.match(main, /createRoot\(/);
  assert.match(main, /NavLink/);
  assert.match(main, /ToastViewport/);
  assert.equal(pkg.dependencies.react, '19.3.1');
  assert.equal(pkg.dependencies.reactRouter ?? pkg.dependencies['react-router'], '8.5.3');
  assert.equal(pkg.dependencies['@astryxdesign/core'], '0.7.17');
  assert.equal(pkg.dependencies['@astryxdesign/theme-neutral'], '0.7.17');
  assert.doesNotMatch(JSON.stringify(pkg.dependencies), /react-router-dom/);

  assert.match(app, /createBrowserRouter\(/);
  assert.match(app, /RouterProvider/);
  assert.match(app, /AppShell/);
  assert.match(app, /SideNav/);
  assert.match(app, /MobileNav/);
  assert.match(app, /Breadcrumbs/);
  assert.match(app, /NavLink/);
  assert.match(app, /<Suspense/);
  assert.match(app, /lazy\(loaders/);
  assert.match(app, /onMouseEnter=\{\(\) => prefetch\(path\)\}/);
  assert.match(app, /onFocus=\{\(\) => prefetch\(path\)\}/);
  assert.match(app, /Sign out/);
  assert.match(app, /clearSession\(\)/);
  assert.match(app, /state=\{\{ from:/);
  assert.match(app, /path: '\/login'/);
  assert.match(app, /path: '\/catalogue'/);
  assert.match(app, /path: '\/stock'/);
  assert.match(app, /path: '\/history'/);
  assert.match(app, /path: '\/credentials'/);
  assert.match(app, /path: '\*'/);

  for (const file of ['Overview', 'Catalogue', 'Stock', 'History', 'Credentials', 'NotFound', 'Login']) {
    assert.match(read(`src/pages/${file}.tsx`), /export function/);
  }
  assert.match(read('src/pages/NotFound.tsx'), /Back to Overview/);
  assert.match(read('src/pages/Login.tsx'), /Assigned Shift|Owner sign-in/);
  assert.match(read('src/pages/Credentials.tsx'), /Assigned Shift/);

  assert.match(api, /sessionStorage/);
  assert.doesNotMatch(api, /localStorage/);
  assert.match(api, /Accept: 'application\/json'/);
  assert.match(api, /\['message', 'error'\]/);
  assert.match(api, /noMessage\(action, object, response\.status\)/);
  for (const path of [
    '/auth/sign-in',
    '/auth/worker-credentials',
    '/catalogue',
    '/catalogue/categories',
    '/catalogue/products',
    '/catalogue/products/rename',
    '/catalogue/products/price',
    '/stock',
    '/stock/opening-count',
    '/stock/transfer',
    '/sale-entries',
    '/totals?date=',
  ]) {
    assert.ok(api.includes(path), `API path missing from src/api.ts: ${path}`);
  }
});

test('clearSession removes only the Owner token key', () => {
  const api = read('src/api.ts');
  assert.match(api, /sessionStorage\.removeItem\(TOKEN_KEY\)/);
  assert.doesNotMatch(api, /sessionStorage\.clear\(\)/);
});

test('a failed refetch keeps stale data visible with an inline error', () => {
  const ui = read('src/ui.tsx');
  assert.match(ui, /phase: previous\.data === undefined \? 'error' : previous\.phase/);
  assert.match(ui, /export function InlineLoadError/);
  for (const page of ['Overview', 'History', 'Stock']) {
    const source = read(`src/pages/${page}.tsx`);
    assert.match(source, /phase === 'error' && !data/, `${page} still blanks stale data`);
    assert.match(source, /<InlineLoadError message=\{error\}/, `${page} has no inline refetch error`);
  }
});

test('Overview labels the all-time section apart from date-scoped Shift totals', () => {
  const source = read('src/pages/Overview.tsx');
  assert.match(source, /All-time recorded sales/);
  assert.match(source, /not limited to/);
});
