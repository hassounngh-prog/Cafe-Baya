import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = 'C:/Users/asus/Desktop/Coffe/android/app/src/main';
const read = (path) => readFileSync(join(root, path), 'utf8');

const tokens = [
  'canvas', 'surface', 'card', 'accent', 'on_accent',
  'text_primary', 'text_secondary', 'text_disabled',
  'border', 'border_emphasized', 'success', 'warning',
  'error', 'info', 'skeleton',
];

const dimensions = [
  'spacing_1', 'spacing_2', 'spacing_3', 'spacing_4', 'spacing_6', 'spacing_8',
  'radius_element', 'radius_container', 'touch_target', 'border_width',
  'text_size_heading_1', 'text_size_body', 'text_size_supporting',
];

test('Android colour resources mirror the DESIGN.md semantic roles', () => {
  for (const file of ['res/values/colors.xml', 'res/values-night/colors.xml']) {
    const xml = read(file);
    for (const token of tokens) {
      assert.match(xml, new RegExp(`name="${token}"`), `${file} missing ${token}`);
    }
  }
});

test('Android spacing, radius and type tokens exist', () => {
  const xml = read('res/values/dimens.xml');
  for (const dimen of dimensions) {
    assert.match(xml, new RegExp(`name="${dimen}"`), `dimens.xml missing ${dimen}`);
  }
});

test('MainActivity uses resources instead of literal visual values', () => {
  const kt = read('java/com/coffe/worker/MainActivity.kt');
  assert.doesNotMatch(kt, /#[0-9a-fA-F]{6,8}/, 'literal colour in MainActivity');
  assert.doesNotMatch(kt, /setPadding\(\s*[1-9]/, 'literal padding in MainActivity');
  assert.doesNotMatch(kt, /textSize\s*=\s*\d/, 'literal text size in MainActivity');
  assert.match(kt, /R\.color\.canvas/);
  assert.match(kt, /R\.color\.text_primary/);
  assert.match(kt, /R\.dimen\.spacing_/);
  assert.match(kt, /R\.drawable\.bg_/);
});

test('Worker product tile shows quantity and unit label only', () => {
  const kt = read('java/com/coffe/worker/MainActivity.kt');
  assert.match(kt, /\$\{item\.name\} \(\$\{item\.quantity \+ \(recordedLocally\[item\.name\] \?\: 0\)\}\) \$\{item\.unitLabel\}/);
  assert.doesNotMatch(kt, /unitPrice|Unit Price|money/i);
});

test('sign-in form hides after success and returns after expiry', () => {
  const kt = read('java/com/coffe/worker/MainActivity.kt');
  assert.match(kt, /formCard\.visibility = View\.GONE/);
  assert.match(kt, /username\.text\.clear\(\)/);
  assert.match(kt, /password\.text\.clear\(\)/);
  assert.match(kt, /formCard\.visibility = View\.VISIBLE/);
});
test('empty product card and full-page card background are absent', () => {
  const kt = read('java/com/coffe/worker/MainActivity.kt');
  assert.match(kt, /visibility = View\.GONE/);
  assert.match(kt, /productCard\.visibility = if \(items\.isEmpty\(\)\) View\.GONE else View\.VISIBLE/);
  assert.doesNotMatch(kt, /ScrollView\(this\)\.apply\s*\{\s*background/);
});
