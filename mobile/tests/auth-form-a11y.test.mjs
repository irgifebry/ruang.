/**
 * Source-level gate for accessible fields and real auth tap targets.
 *
 * Node cannot import a `.jsx` file that pulls in `react-native` and
 * `expo-router`, so these checks read source text. The Orca run at iPhone 12
 * is the runtime proof; this file keeps a later edit from quietly dropping
 * the props or the 44px hit areas it relied on.
 *
 * Run with: cd mobile && node --test tests/auth-form-a11y.test.mjs
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const mobileRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(join(mobileRoot, relative), 'utf8');
const form = () => read('src/components/form.jsx');
const auth = () => read('src/screens/AuthScreen.jsx');
const reset = () => read('src/screens/ResetPassword.jsx');

const NO_HEX = /#[0-9a-fA-F]{3,8}\b/;

test('every shared input is at least 44px tall', () => {
  const source = form();
  const base = source.slice(source.indexOf('inputBase: {'), source.indexOf('inputError:'));
  assert.match(base, /minHeight:\s*44/);
  assert.match(base, /backgroundColor:\s*t\.shell/, 'no colour literal may slip in');
});

test('the three field primitives expose a permanent label and an invalid state', () => {
  const source = form();
  assert.match(source, /accessibilityLabel:\s*accessibilityLabel \?\? label/);
  assert.match(source, /accessibilityState:\s*\{ invalid: !!error \}/);
  assert.match(source, /accessibilityInvalid:\s*!!error/);
  // RNW only maps `accessibilityInvalid` to `aria-invalid`; pin the reason.
  assert.match(source, /does not read `accessibilityState\.invalid`/);

  for (const name of ['TextField', 'NumberField', 'SelectField']) {
    const start = source.indexOf(`export function ${name}(`);
    assert.ok(start >= 0, `${name} must exist`);
    const end = source.indexOf('\n}', start);
    const component = source.slice(start, end);
    assert.match(component, /accessibilityLabel/, `${name} must accept an explicit label`);
    assert.equal(
      (component.match(/\.\.\.fieldA11y\(label, error, accessibilityLabel\)/g) ?? []).length,
      1,
      `${name} must forward the accessible name and invalid state`,
    );
  }
});

test('shared Button and GhostButton announce themselves as buttons', () => {
  const source = form();
  for (const name of ['Button', 'GhostButton']) {
    const start = source.indexOf(`export function ${name}(`);
    assert.ok(start >= 0, `${name} must exist`);
    const component = source.slice(start, source.indexOf('\n}', start));
    assert.match(component, /accessibilityRole="button"/, `${name} needs a button role on web`);
  }
});

test('login and register focus the first bad field and keep errors per field', () => {
  const source = auth();
  assert.match(source, /validateLogin\(\{ email: cleanEmail, password \}\)/);
  assert.match(source, /validateRegister\(\{ email: cleanEmail, password \}\)/);
  assert.match(source, /firstInvalidField\(errors, \['email', 'password'\]\)/);
  assert.match(source, /(?:\(first === 'email' \? emailRef : passwordRef\))\.current\?\.focus\(\)/);
  assert.equal((source.match(/error=\{fieldErrors\.(email|password)\}/g) ?? []).length, 2);
  assert.equal((source.match(/ref=\{(email|password)Ref\}/g) ?? []).length, 2);
  assert.doesNotMatch(source, /Isi email dan kata sandi dengan benar/);
});

test('the two auth links are 44px targets without shrinking their labels', () => {
  const source = auth();
  const forgot = source.slice(source.indexOf('    forgot: {'), source.indexOf('    forgotText:'));
  assert.match(forgot, /minHeight:\s*44/);
  assert.match(forgot, /justifyContent:\s*'center'/);
  assert.match(source, /forgotText:\s*\{ fontSize: 12/);

  const switchMode = source.slice(
    source.indexOf('    switchMode: {'),
    source.indexOf('    switchText:'),
  );
  assert.match(switchMode, /minHeight:\s*44/);
  assert.match(source, /switchText:\s*\{ fontSize: 12/);
  assert.match(source, /switchAccent:\s*\{[^}]*color: t\.accentText/);
});

test('reset-password validates each step and gives the back link a real hit area', () => {
  const source = reset();
  assert.match(source, /validateResetRequest\(\{ email: cleanEmail \}\)/);
  assert.match(source, /validateResetUpdate\(\{ password, confirm \}\)/);
  assert.match(source, /firstInvalidField\(errors, \['password', 'confirm'\]\)/);
  assert.equal((source.match(/error=\{fieldErrors\.(email|password|confirm)\}/g) ?? []).length, 3);
  assert.equal((source.match(/ref=\{(email|password|confirm)Ref\}/g) ?? []).length, 3);

  const link = source.slice(source.indexOf('    linkPress: {'), source.indexOf('    link:'));
  assert.match(link, /minHeight:\s*44/);
  assert.match(source, /<Text style=\{s\.link\}>Kembali ke halaman masuk<\/Text>/);
  assert.doesNotMatch(source, NO_HEX);
});

test('the auth flow keeps its Google button, deep link and back-route intact', () => {
  const source = auth();
  assert.match(source, /onPress=\{handleGoogle\}/);
  assert.match(source, /authDestination\(firstParam\(params\.next\)\)/);
  assert.match(source, /router\.replace\(isLogin \? '\/register' : '\/login'\)/);
  for (const file of [form(), source, reset()]) {
    assert.doesNotMatch(file, NO_HEX, 'every colour must still come from tokens');
  }
});
