/**
 * Source-level gate for the spacing/alignment pass over Pengaturan, Profil,
 * auth, the static pages and onboarding.
 *
 * These screens import `react-native` and `expo-router`, so Node cannot render
 * them; the contract is pinned against their source text. All of it is about
 * one shared rhythm — a 16px gutter, `card` inside a section and `section`
 * between sections — plus the token-owned bottom inset and the recovery link
 * that now follows the password field.
 *
 * Run with: node --test tests/spacing-refinement.test.mjs (or: npm test).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const mobileRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(join(mobileRoot, relative), 'utf8');

/** The balanced `{ ... }` literal after `name:` in a stylesFor block. */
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

const OWNED_SCREENS = [
  'src/screens/Settings.jsx',
  'src/screens/Profile.jsx',
  'src/screens/AuthScreen.jsx',
  'src/screens/ResetPassword.jsx',
  'src/screens/StaticInfo.jsx',
  'src/screens/Onboarding.jsx',
  'app/settings/profile.jsx',
];

test('every bare screen uses the one 16px horizontal gutter', () => {
  for (const path of [
    'src/screens/AuthScreen.jsx',
    'src/screens/ResetPassword.jsx',
    'src/screens/StaticInfo.jsx',
  ]) {
    const source = read(path);
    assert.match(styleBlock(source, 'content'), /paddingHorizontal:\s*16/);
    assert.doesNotMatch(styleBlock(source, 'content'), /paddingHorizontal:\s*(20|26)/);
  }
  const onboarding = read('src/screens/Onboarding.jsx');
  assert.match(styleBlock(onboarding, 'screen'), /paddingHorizontal:\s*16/);
  assert.match(onboarding, /const slideWidth = Math\.max\(1, width - 32\)/);
});

test('the bottom inset comes from the token, never a literal', () => {
  for (const path of ['src/screens/Settings.jsx', 'src/screens/Profile.jsx']) {
    const source = read(path);
    assert.match(styleBlock(source, 'content'), /paddingBottom:\s*t\.spacing\.bottomInset/);
    assert.doesNotMatch(source, /paddingBottom:\s*48/);
  }
  // The token is owned by tokens.js; a screen must not redefine it locally.
  for (const path of OWNED_SCREENS) {
    assert.doesNotMatch(read(path), /bottomInset\s*:/, `${path} must not define the token`);
  }
});

test('the settings form is part of its panel, not a nested card', () => {
  const form = styleBlock(read('src/screens/Settings.jsx'), 'form');
  assert.match(form, /gap:\s*t\.spacing\.card/);
  assert.doesNotMatch(form, /borderWidth|backgroundColor|\bpadding\b|marginBottom/);
  // The demo-locked controls and the palette stay in the form.
  const source = read('src/screens/Settings.jsx');
  assert.match(source, /BUDGET_COLORS\.map\(/);
  assert.match(source, /editable=\{!isDemo\}/);
});

test('the profile title starts on the section rhythm with its back control inline', () => {
  const source = read('src/screens/Profile.jsx');
  assert.match(styleBlock(source, 'content'), /marginTop:\s*t\.spacing\.section/);
  assert.match(styleBlock(source, 'backRow'), /minHeight:\s*44/);
  assert.doesNotMatch(read('app/settings/profile.jsx'), /BackButton/);
});

test('recovery follows the password field and no negative margins remain', () => {
  const source = read('src/screens/AuthScreen.jsx');
  const email = source.indexOf('label="Email"');
  const password = source.indexOf('label="Kata sandi"');
  const forgot = source.indexOf('style={s.forgot}');
  const hint = source.indexOf('<Text style={s.hint}>');
  assert.ok(email > 0 && password > email && forgot > password && hint > forgot,
    'the form must read Email → Kata sandi → Lupa kata sandi? → hint');
  assert.match(source, /<Text style=\{s\.forgotText\}>Lupa kata sandi\?<\/Text>/);
  assert.match(source, /label="Email"[\s\S]*label="Kata sandi"[\s\S]*Lupa kata sandi\?/);
  assert.doesNotMatch(source, /marginTop:\s*-/);
  assert.match(styleBlock(source, 'fields'), /gap:\s*t\.spacing\.card/);
  // The accent span and the deep-link destination survive the reflow.
  assert.match(source, /<Text style=\{s\.switchAccent\}>/);
  assert.match(source, /authDestination\(firstParam\(params\.next\)\)/);
});

test('the auth panel inherits the shared interior instead of its own padding', () => {
  const panel = styleBlock(read('src/screens/AuthScreen.jsx'), 'panel');
  assert.match(panel, /borderRadius:\s*t\.radius\.xl/);
  assert.doesNotMatch(panel, /paddingVertical|paddingHorizontal/);
});

test('static pages separate sections by one section step, not two', () => {
  const source = read('src/screens/StaticInfo.jsx');
  assert.equal((source.match(/<View style=\{s\.sections\}>/g) ?? []).length, 2);
  assert.match(styleBlock(source, 'sections'), /gap:\s*t\.spacing\.section/);
  assert.match(styleBlock(source, 'group'), /gap:\s*t\.spacing\.card/);
  assert.match(styleBlock(source, 'pageTitle'), /marginBottom:\s*t\.spacing\.card/);
  assert.match(styleBlock(source, 'actions'), /gap:\s*t\.spacing\.card/);
  assert.doesNotMatch(styleBlock(source, 'actions'), /marginTop/);
  assert.doesNotMatch(source, /marginBottom:\s*12/);
});

test('FAQ questions are 44px pressables inside their separated rows', () => {
  const source = read('src/screens/StaticInfo.jsx');
  assert.match(styleBlock(source, 'faqButton'), /minHeight:\s*44/);
  assert.match(styleBlock(source, 'faqButton'), /alignItems:\s*'center'/);
  assert.match(styleBlock(source, 'faqRow'), /paddingVertical:\s*16/);
});

test('Settings uses the same fixed header row and banner slot as the tabs', () => {
  const source = read('src/screens/Settings.jsx');
  const header = styleBlock(source, 'header');
  assert.match(header, /flexDirection:\s*'row'/);
  assert.match(header, /height:\s*44/);
  assert.match(header, /marginBottom:\s*t\.spacing\.card/);
  assert.match(styleBlock(source, 'bannerSlot'), /marginBottom:\s*t\.spacing\.card/);
  assert.ok(source.includes('<View style={s.bannerSlot}>'), 'the banner owns its gap in JSX');
});

test('the spacing pass introduced no colour literal', () => {
  for (const path of OWNED_SCREENS) {
    assert.doesNotMatch(read(path), /#[0-9a-fA-F]{3,8}\b/, `${path} must use tokens only`);
  }
});
