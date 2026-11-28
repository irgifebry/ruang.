/**
 * Task A gate: the tap-target, typography and demo-semantics fixes from
 * docs/qa/2026-11-28-frontend-e2e.md.
 *
 * These screens import `react-native` and `expo-router`, so Node cannot render
 * them. As with the other screen gates, the contract is pinned at source level:
 * a named style must keep a 44px hit area, the 10px labels must stay at 11–12px,
 * and the demo-locked "Tambah kategori" must carry a real button role.
 *
 * Run with: node --test tests/tap-targets-typography.test.mjs (or: npm test).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const mobileRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(mobileRoot, path), 'utf8');

/** The balanced `{ ... }` literal that follows `name:` in a stylesFor block. */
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

/** One of the measured offenders: its hit area must be at least 44px tall. */
function tallEnough(source, file, name) {
  const block = styleBlock(source, name);
  assert.match(block, /(?:minHeight|height):\s*(?:4[4-9]|[5-9]\d)/, `${file}: ${name} must be >= 44px tall`);
}

test('every QA offender has a 44px hit area', () => {
  const named = [
    ['src/components/AppShell.jsx', 'demoExit'], // "Keluar demo" — measured 31px
    ['src/screens/Onboarding.jsx', 'skipHit'], // "Lewati" — measured 17px
    ['src/screens/Onboarding.jsx', 'next'], // "Lanjut" — measured 42px
    ['src/screens/Onboarding.jsx', 'link'], // "Lihat-lihat dulu →"
    ['src/screens/Dashboard.jsx', 'headerTag'], // "＋ Catat pengeluaran" — 42px
    ['src/screens/Dashboard.jsx', 'link'], // "Atur anggaran" / "Semua" — 14px
    ['src/screens/Transactions.jsx', 'headerButton'], // "Catat transaksi" — 42px
    ['src/screens/Settings.jsx', 'linkButton'], // "Buka transaksi" — 42px
    ['src/screens/Settings.jsx', 'linkRow'], // account links
    ['src/screens/Settings.jsx', 'cancelButton'], // edit-form cancel
    ['src/screens/Settings.jsx', 'submitButton'], // "Tambah kategori"
  ];
  for (const [path, name] of named) {
    tallEnough(read(path), path, name);
  }
});

test('the short inline controls are wide enough as well as tall enough', () => {
  const skip = styleBlock(read('src/screens/Onboarding.jsx'), 'skipHit');
  assert.match(skip, /minWidth:\s*44/, 'Lewati must not rely on its 41px text width');
  assert.match(skip, /paddingHorizontal:\s*[89]/, 'Lewati keeps a little air around the word');
  assert.match(read('src/screens/Onboarding.jsx'), /style=\{s\.skipHit\}[\s\S]{0,160}\bLewati\b/);
});

test('resizing the header CTAs did not unlock them in demo', () => {
  const dashboard = read('src/screens/Dashboard.jsx');
  assert.match(
    dashboard,
    /<Pressable\s+style=\{\[s\.headerTag, isDemo && s\.disabled\]\}[\s\S]{0,400}?disabled=\{isDemo\}/,
    'Catat pengeluaran stays disabled while the guest is in demo',
  );
  assert.match(dashboard, /＋ Catat pengeluaran/);

  const transactions = read('src/screens/Transactions.jsx');
  assert.match(
    transactions,
    /<Pressable\s+style=\{\[s\.headerButton, isDemo && s\.disabled\]\}[\s\S]{0,400}?disabled=\{isDemo\}/,
    'Catat transaksi stays disabled while the guest is in demo',
  );
});

test('the 10px labels from the QA report are now 11 or 12px', () => {
  // The donut centre label and the bar-chart axis are owned by charts.jsx; the
  // Dashboard passes no smaller override, so these two styles are the source.
  const charts = read('src/components/charts.jsx');
  for (const name of ['centerLabel', 'label']) {
    assert.match(
      styleBlock(charts, name),
      /fontSize:\s*1[12]/,
      `charts.jsx: ${name} must be 11–12px (was 10px)`,
    );
  }

  const history = read('src/screens/History.jsx');
  for (const name of ['summaryLabel', 'statLabel']) {
    assert.match(
      styleBlock(history, name),
      /fontSize:\s*1[12]/,
      `History.jsx: ${name} must be 11–12px (was 10px)`,
    );
  }
  // Uppercase at 11px needs less tracking than it did at 10px, or the second
  // stat cell wraps on a 390px screen.
  assert.match(styleBlock(history, 'statLabel'), /letterSpacing:\s*0\.[0-7]/);
});

test('demo-locked Tambah kategori is announced as a disabled button', () => {
  const source = read('src/screens/Settings.jsx');
  const opening = source.match(/<Pressable\s+style=\{\[s\.submitButton, s\.disabled\]\}/);
  assert.ok(opening, 'the demo branch of the submit button must exist');
  const start = opening.index;
  const end = source.indexOf('</Pressable>', start);
  assert.ok(end > start);
  const branch = source.slice(start, end);

  assert.match(branch, /^<Pressable\s+style=\{\[s\.submitButton, s\.disabled\]\}/);
  assert.match(branch, /accessibilityRole="button"/);
  assert.match(branch, /accessibilityState=\{\{ disabled: true \}\}/);
  assert.match(branch, /\bdisabled\b/, 'the control must be inert, not merely labelled disabled');
  assert.doesNotMatch(branch, /onPress=/, 'a demo tap must not reach the write path');
  assert.match(branch, /Tambah kategori/, 'the label must not change');
});

test('none of the touched screens introduced a literal colour', () => {
  const files = [
    'src/components/AppShell.jsx',
    'src/components/charts.jsx',
    'src/screens/Onboarding.jsx',
    'src/screens/Dashboard.jsx',
    'src/screens/Transactions.jsx',
    'src/screens/History.jsx',
    'src/screens/Settings.jsx',
  ];
  for (const path of files) {
    assert.doesNotMatch(read(path), /#[0-9a-fA-F]{3,8}\b/, `${path} must use tokens only`);
  }
});
