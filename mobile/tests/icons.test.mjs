import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { solarPaths } from '../src/theme/solar-paths.js';

const brandMarkPath = fileURLToPath(new URL('../src/components/BrandMark.jsx', import.meta.url));

test('solarPaths holds a path string starting with M for every icon', () => {
  assert.ok(solarPaths.home, 'solarPaths.home must be present');
  for (const [name, d] of Object.entries(solarPaths)) {
    assert.equal(typeof d, 'string', `solarPaths.${name} should be a string`);
    assert.ok(d.startsWith('M'), `solarPaths.${name} should start with M`);
    for (const path of d.split('\n')) {
      assert.ok(path.startsWith('M'), `every subpath of ${name} should start with M`);
    }
  }
});

test('multi-path icons keep every sibling path, not just the first', () => {
  // Solar's wallet is a 643-char clasp plus a 1016-char body. Dropping the
  // second path made the tab icon tiny no matter what `size` was passed.
  assert.equal(solarPaths.wallet.split('\n').length, 2);
  assert.equal(solarPaths['history-3'].split('\n').length, 3);
  assert.equal(solarPaths.home.includes('\n'), false);
  const generator = readFileSync(
    fileURLToPath(new URL('../scripts/gen-icons.mjs', import.meta.url)),
    'utf8',
  );
  assert.match(generator, /matchAll\(\/d:`\(\[\^`\]\+\)`\/g\)/, 'all backtick paths must be extracted');
});

test('SvgIcon draws each subpath as its own Path element', () => {
  const source = readFileSync(
    fileURLToPath(new URL('../src/components/icons.jsx', import.meta.url)),
    'utf8',
  );
  assert.match(source, /d\.split\('\\n'\)\.map\(/);
  assert.match(source, /<Path\s+key=\{index\}/);
});

test('FAVICON_GLYPH is consumed by BrandMark', () => {
  const source = readFileSync(brandMarkPath, 'utf8');
  assert.ok(source.includes('FAVICON_GLYPH'), 'BrandMark.jsx should import and use FAVICON_GLYPH');
});
