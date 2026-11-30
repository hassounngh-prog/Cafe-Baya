import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, 'src');

function walk(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const requiredTokens = [
  '--color-background-body',
  '--color-background-surface',
  '--color-background-card',
  '--color-accent',
  '--color-on-accent',
  '--color-text-primary',
  '--color-text-secondary',
  '--color-text-disabled',
  '--color-border',
  '--color-border-emphasized',
  '--color-success',
  '--color-warning',
  '--color-error',
  '--color-info',
  '--color-skeleton',
];

test('cafe theme defines every semantic colour token', () => {
  const theme = readFileSync(join(src, 'theme.ts'), 'utf8');
  for (const token of requiredTokens) {
    assert.ok(theme.includes(`'${token}'`), `missing token ${token}`);
  }
  assert.match(theme, /extends:\s*neutralTheme/);
  assert.match(theme, /name:\s*'cafe'/);
});

test('dashboard entry point uses the cafe theme', () => {
  const main = readFileSync(join(src, 'main.tsx'), 'utf8');
  assert.match(main, /import \{ cafeTheme \} from ['"]\.\/theme\.ts['"]/);
  assert.match(main, /<Theme theme=\{cafeTheme\}>/);
  assert.doesNotMatch(main, /neutralTheme/);
});

test('dashboard source contains no raw colour literals outside the theme', () => {
  for (const file of walk(src)) {
    if (file.endsWith('theme.ts')) continue;
    const label = relative(here, file).replaceAll('\\', '/');
    const text = readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /#[0-9a-fA-F]{3,8}\b/, `${label} contains a raw hex colour`);
    assert.doesNotMatch(text, /\b(?:rgb|rgba|hsl|hsla)\(/i, `${label} contains a raw colour function`);
  }
});
