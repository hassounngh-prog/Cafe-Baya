import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

for (const page of ['History', 'Stock']) {
  test(`${page} passes a useCallback-wrapped loader to useResource`, () => {
    const source = readFileSync(new URL(`./src/pages/${page}.tsx`, import.meta.url), 'utf8');
    assert.match(source, /const load = useCallback\(/);
    assert.match(source, /useResource\(load,\s*\w+\s*\)/);
  });
}
