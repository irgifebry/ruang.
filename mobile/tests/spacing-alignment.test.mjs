/**
 * Source-level gate for the shared spacing/alignment refinement.
 *
 * These components pull in `react-native` and `expo-router`, so Node cannot
 * import them; the style contract is pinned by reading the source text. The
 * token itself is plain JS and is checked directly.
 *
 * Run with: node --test tests/spacing-alignment.test.mjs (or: npm test).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { tokens } from '../src/theme/tokens.js';

const mobileRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(mobileRoot, path), 'utf8');

/** The balanced `{ ... }` literal following `name:` in a stylesFor block. */
function styleBlock(source, name) {
  const match = source.match(new RegExp(`\\b${name}:\\s*\\{`, 'm'));
  assert.ok(match, `${name} style must exist`);
  const open = match.index + match[0].lastIndexOf('{');
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}' && --depth === 0) return source.slice(open, i + 1);
  }
  assert.fail(`${name} style has no closing brace`);
}

test('the new bottomInset token is 48 and joins the existing rhythm', () => {
  const { spacing } = tokens('dark');
  assert.equal(spacing.bottomInset, 48);
  assert.equal(spacing.card, 16);
  assert.equal(spacing.section, 32);
  assert.equal(spacing.mobileBar, 56);
  assert.equal(tokens('light').spacing.bottomInset, 48, 'spacing is theme-independent');
});

test('the shared Panel keeps one card interior and EmptyState has no outer margin', () => {
  const ui = read('src/components/ui.jsx');
  const panel = styleBlock(ui, 'panel');
  assert.match(panel, /paddingVertical:\s*22/);
  assert.match(panel, /paddingHorizontal:\s*24/);

  const empty = styleBlock(ui, 'empty');
  assert.doesNotMatch(empty, /\bmargin(?:Top|Bottom|Left|Right|Vertical|Horizontal)?\s*:/);
});

test('the tab bar height is the mobileBar token plus the safe-area inset', () => {
  const layout = read('app/(app)/_layout.jsx');
  assert.match(layout, /import\s*\{\s*useSafeAreaInsets\s*\}\s*from\s*['"]react-native-safe-area-context['"]/);
  assert.match(layout, /const\s*\{\s*bottom:\s*bottomInset\s*\}\s*=\s*useSafeAreaInsets\(\)/);
  assert.match(layout, /height:\s*t\.spacing\.mobileBar\s*\+\s*bottomInset/);
  assert.match(layout, /paddingBottom:\s*Math\.max\(bottomInset,\s*8\)/);
  assert.match(layout, /paddingTop:\s*2/, 'leave room for a 44px item inside 56px');
  assert.match(layout, /tabBarItemStyle:\s*\{\s*minHeight:\s*44\s*\}/);
  assert.doesNotMatch(layout, /height:\s*64\b/, 'no hardcoded bar height');
  assert.match(layout, /borderTopColor:\s*t\.line/);
  assert.match(layout, /tabBarActiveTintColor:\s*t\.accentText/);
  assert.match(layout, /tabBarInactiveTintColor:\s*t\.muted/);
});

test('the demo banner carries no outer margin and the back row keeps its token gap', () => {
  const banner = read('src/components/DemoBanner.jsx');
  assert.doesNotMatch(styleBlock(banner, 'banner'), /\bmargin(?:Top|Bottom|Left|Right|Vertical|Horizontal)?\s*:/);
  assert.match(styleBlock(banner, 'banner'), /backgroundColor:\s*t\.raised/);
  assert.match(styleBlock(banner, 'banner'), /borderColor:\s*t\.line3/);

  const back = read('src/components/BackButton.jsx');
  assert.match(styleBlock(back, 'rowWrap'), /marginBottom:\s*t\.spacing\.card/);
  assert.match(styleBlock(back, 'row'), /minHeight:\s*44/);
  assert.match(styleBlock(back, 'wrap'), /paddingHorizontal:\s*t\.spacing\.card/);
  assert.match(styleBlock(back, 'wrap'), /paddingTop:\s*t\.spacing\.card/);
});

test('the shell keeps its gutter and demo exit target', () => {
  const shell = read('src/components/AppShell.jsx');
  assert.match(styleBlock(shell, 'shell'), /paddingHorizontal:\s*16/);
  assert.match(styleBlock(shell, 'shell'), /paddingTop:\s*24/);
  assert.match(styleBlock(shell, 'demoExit'), /minHeight:\s*44/);
});

test('none of the touched shared files introduced a literal colour', () => {
  for (const path of [
    'src/components/ui.jsx',
    'src/components/AppShell.jsx',
    'src/components/DemoBanner.jsx',
    'src/components/BackButton.jsx',
    'app/(app)/_layout.jsx',
  ]) {
    assert.doesNotMatch(read(path), /#[0-9a-fA-F]{3,8}\b/, `${path} must use tokens only`);
  }
});
