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

const semanticTokens = {
  '--color-background-body': "['#f7f1e8', '#1b1b1b']",
  '--color-background-surface': "['#ffffff', '#262626']",
  '--color-background-card': "['#ffffff', '#1b1b1b']",
  '--color-accent': "['#6b443d', '#ddaa61']",
  '--color-on-accent': "['#ffffff', '#1c1b1a']",
  '--color-text-primary': "['#1c1b1a', '#f7f1e8']",
  '--color-text-secondary': "['#4a4741', '#a8a5a0']",
  '--color-text-disabled': "['#838280', '#525252']",
  '--color-border': "['#e1dcd3', '#ffffff1A']",
  '--color-border-emphasized': "['#cccac7', '#525252']",
  '--color-success': "['#198100', '#64af4c']",
  '--color-warning': "'#ffce2f'",
  '--color-error': "['#c9303a', '#ff705d']",
  '--color-info': "['#0074e2', '#6d9cfe']",
  '--color-skeleton': "['#d4d4d4', '#525252']",
};

test('cafe theme defines the expected semantic colour values', () => {
  const theme = readFileSync(join(src, 'theme.ts'), 'utf8');
  for (const [token, value] of Object.entries(semanticTokens)) {
    assert.ok(theme.includes(`'${token}': ${value}`), `unexpected value for ${token}`);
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
