/**
 * Field-level validation for the guest forms.
 *
 * Run with: cd mobile && node --test tests/auth-validation.test.mjs
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CONFIRM_MISMATCH,
  EMAIL_INVALID,
  EMAIL_REQUIRED,
  PASSWORD_REQUIRED,
  PASSWORD_SHORT,
  firstInvalidField,
  isValidEmail,
  validateLogin,
  validateRegister,
  validateResetRequest,
  validateResetUpdate,
} from '../src/shared/auth-validation.js';

test('isValidEmail matches the browser email shape and trims surrounding space', () => {
  assert.equal(isValidEmail('  nama@email.com '), true);
  assert.equal(isValidEmail('nama+tagihan@sub.example.co.id'), true);
  assert.equal(isValidEmail(''), false);
  assert.equal(isValidEmail('nama@email'), false);
  assert.equal(isValidEmail('nama email.com'), false);
  assert.equal(isValidEmail(null), false);
});

test('login reports each empty field by name, never the wrong-credentials copy', () => {
  assert.deepEqual(validateLogin({ email: '', password: '' }), {
    email: EMAIL_REQUIRED,
    password: PASSWORD_REQUIRED,
  });
  assert.deepEqual(validateLogin({ email: 'nama@email.com', password: '' }), {
    email: null,
    password: PASSWORD_REQUIRED,
  });
  assert.deepEqual(validateLogin({ email: ' ', password: 'rahasia' }), {
    email: EMAIL_REQUIRED,
    password: null,
  });
});

test('login rejects a malformed email but does not impose a length rule', () => {
  assert.deepEqual(validateLogin({ email: 'bukan-email', password: 'rahasia' }), {
    email: EMAIL_INVALID,
    password: null,
  });
  assert.deepEqual(validateLogin({ email: 'nama@email.com', password: '1234' }), {
    email: null,
    password: null,
  });
});

test('register adds the eight-character password rule', () => {
  assert.deepEqual(validateRegister({ email: '', password: '' }), {
    email: EMAIL_REQUIRED,
    password: PASSWORD_REQUIRED,
  });
  assert.deepEqual(validateRegister({ email: 'nama@email.com', password: 'pendek' }), {
    email: null,
    password: PASSWORD_SHORT,
  });
  assert.deepEqual(validateRegister({ email: 'nama@email.com', password: 'delapan01' }), {
    email: null,
    password: null,
  });
});

test('reset request validates the email the same way as login', () => {
  assert.deepEqual(validateResetRequest({ email: '' }), { email: EMAIL_REQUIRED });
  assert.deepEqual(validateResetRequest({ email: 'salah' }), { email: EMAIL_INVALID });
  assert.deepEqual(validateResetRequest({ email: 'nama@email.com' }), { email: null });
});

test('reset update checks the new password and the confirmation independently', () => {
  assert.deepEqual(validateResetUpdate({ password: '', confirm: '' }), {
    password: PASSWORD_REQUIRED,
    confirm: null,
  });
  assert.deepEqual(validateResetUpdate({ password: 'pendek', confirm: 'pendek' }), {
    password: PASSWORD_SHORT,
    confirm: null,
  });
  assert.deepEqual(validateResetUpdate({ password: 'delapan01', confirm: 'bedasekali' }), {
    password: null,
    confirm: CONFIRM_MISMATCH,
  });
  assert.deepEqual(validateResetUpdate({ password: 'delapan01', confirm: '' }), {
    password: null,
    confirm: CONFIRM_MISMATCH,
  });
  assert.deepEqual(validateResetUpdate({ password: 'delapan01', confirm: 'delapan01' }), {
    password: null,
    confirm: null,
  });
});

test('firstInvalidField returns the first failing field in the given order', () => {
  const errors = { email: EMAIL_REQUIRED, password: PASSWORD_REQUIRED };
  assert.equal(firstInvalidField(errors, ['email', 'password']), 'email');
  assert.equal(firstInvalidField({ password: PASSWORD_SHORT }, ['email', 'password']), 'password');
  assert.equal(firstInvalidField({ email: null, password: null }, ['email', 'password']), null);
  assert.equal(firstInvalidField(), null);
});
