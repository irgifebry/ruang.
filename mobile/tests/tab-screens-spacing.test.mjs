/**
 * Source-level gate for the spacing/alignment refinement on the three data
 * tabs I own: Ringkasan, Transaksi and Riwayat. These screens import
 * `react-native` and `expo-router`, so Node cannot render them; as with the
 * other screen gates, the style contract is pinned by reading the source.
 *
 * The shared side of the change (Panel padding, DemoBanner margins, the tab
 * bar and the `bottomInset` token) is pinned by tests/spacing-alignment.test.mjs.
 *
 * Run with: node --test tests/tab-screens-spacing.test.mjs (or: npm test).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const mobileRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(mobileRoot, path), 'utf8');

const dashboard = read('src/screens/Dashboard.jsx');
const transactions = read('src/screens/Transactions.jsx');
const history = read('src/screens/History.jsx');
const screens = { Dashboard: dashboard, Transactions: transactions, History: history };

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

/** The Pressable that owns a header CTA, up to its closing tag. */
function pressable(source, styleName) {
  const opening = source.match(new RegExp(`<Pressable\\s+style={\\[s\\.${styleName},`));
  assert.ok(opening, `${styleName} CTA must exist`);
  const end = source.indexOf('</Pressable>', opening.index);
  assert.ok(end > opening.index);
  return source.slice(opening.index, end);
}

test('all three tab headers are one fixed-height row, not a stacked column', () => {
  for (const [name, source] of Object.entries(screens)) {
    const header = styleBlock(source, 'header');
    assert.match(header, /flexDirection:\s*'row'/, `${name}: header must be a row`);
    assert.doesNotMatch(header, /flexDirection:\s*'column'/, `${name}: no stacked CTA`);
    assert.match(header, /alignItems:\s*'center'/, `${name}: title and CTA share a baseline`);
    assert.match(header, /justifyContent:\s*'space-between'/, `${name}: CTA sits right`);
    assert.match(header, /height:\s*44\b/, `${name}: the row has one fixed height`);
    assert.match(header, /marginBottom:\s*t\.spacing\.card/, `${name}: banner gap is a card`);
    assert.match(styleBlock(source, 'bannerSlot'), /marginBottom:\s*t\.spacing\.card/);
    assert.match(
      source,
      /<View style=\{s\.bannerSlot\}>\s*<DemoBanner>/,
      `${name}: the banner is placed by the screen, now that DemoBanner has no outer margin`,
    );
    assert.match(source, /Mode demo — perubahan tidak disimpan/);
  }
});

test('the two header CTAs fit a 390px row without losing their label or demo lock', () => {
  const ctas = [
    ['Dashboard', dashboard, 'headerTag', 'headerTagText', '＋ Catat pengeluaran'],
    ['Transactions', transactions, 'headerButton', 'headerButtonText', 'Catat transaksi'],
  ];
  for (const [name, source, cta, label, copy] of ctas) {
    assert.match(styleBlock(source, cta), /paddingHorizontal:\s*10/, `${name}: CTA air narrowed`);
    assert.match(styleBlock(source, cta), /minHeight:\s*44/, `${name}: 44px hit area stays`);
    assert.match(styleBlock(source, label), /fontSize:\s*12/, `${name}: CTA label stays legible`);

    const button = pressable(source, cta);
    assert.match(button, /disabled=\{isDemo\}/, `${name}: demo taps stay inert`);
    assert.match(button, /accessibilityState=\{\{ disabled: isDemo \}\}/);
    assert.match(button, new RegExp(copy.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(transactions, /<SolarIcon name="arrow-right-up" size=\{15\}/);
});

test('the measured compensation hacks are gone', () => {
  assert.doesNotMatch(styleBlock(transactions, 'statLabel'), /minHeight/, 'labels wrap naturally');
  const categoryRow = styleBlock(transactions, 'categoryRow');
  assert.match(categoryRow, /paddingVertical:\s*12/);
  assert.match(categoryRow, /gap:\s*8/);
  assert.doesNotMatch(categoryRow, /paddingVertical:\s*6/);

  // The four History stat cards inherit the shared 22/24 Panel interior.
  const summaryPanel = styleBlock(history, 'summaryPanel');
  assert.match(summaryPanel, /flex:\s*1/);
  assert.match(summaryPanel, /minWidth:\s*0/);
  assert.doesNotMatch(summaryPanel, /padding(?:Vertical|Horizontal)?\s*:/, 'no interior override');
  assert.doesNotMatch(history, /paddingVertical:\s*16,\s*paddingHorizontal:\s*14/);
});

test('sibling cards use the card gutter; distinct sections use the section rhythm', () => {
  assert.match(styleBlock(dashboard, 'cardRow'), /gap:\s*t\.spacing\.card/);
  assert.match(styleBlock(dashboard, 'group'), /marginTop:\s*t\.spacing\.section/);

  const summaryGrid = styleBlock(history, 'summaryGrid');
  assert.match(summaryGrid, /gap:\s*t\.spacing\.card/);
  assert.match(summaryGrid, /marginBottom:\s*t\.spacing\.section/);
  assert.match(styleBlock(history, 'summaryRow'), /gap:\s*t\.spacing\.card/);

  // The summary and the list are sibling panels in one stack, as on the web;
  // the section rhythm is reserved for the distinct groups above.
  assert.match(styleBlock(transactions, 'summaryPanel'), /marginBottom:\s*t\.spacing\.card/);
  assert.match(styleBlock(transactions, 'listPanel'), /marginBottom:\s*t\.spacing\.card/);
});

test('the bottom gutter is the token on every data tab', () => {
  for (const [name, source] of Object.entries(screens)) {
    assert.match(
      styleBlock(source, 'content'),
      /paddingBottom:\s*t\.spacing\.bottomInset/,
      `${name}: no literal bottom padding`,
    );
    assert.doesNotMatch(source, /paddingBottom:\s*48/);
  }
});

test('44px tap targets and token-only colours survived the retune', () => {
  assert.match(styleBlock(dashboard, 'link'), /minHeight:\s*44/);
  assert.match(styleBlock(transactions, 'segmentButton'), /minHeight:\s*44/);
  assert.match(styleBlock(transactions, 'searchBox'), /height:\s*44/);
  for (const name of ['deleteCategory', 'rowAction']) {
    const block = styleBlock(transactions, name);
    assert.match(block, /width:\s*44/);
    assert.match(block, /height:\s*44/);
  }
  for (const [name, source] of Object.entries(screens)) {
    assert.doesNotMatch(source, /#[0-9a-fA-F]{3,8}\b/, `${name} must use tokens only`);
  }
});
