/**
 * Field-level rules for the three guest forms — login, registration and the
 * two steps of password recovery.
 *
 * Pure on purpose: no React, no Expo, no `react-native`. A screen calls one of
 * the validators on submit, paints the returned messages under the fields and
 * focuses the first key `firstInvalidField` points at. A generic form message
 * is then left for server and auth failures only, which is what the visitor
 * actually needs to know when the input was fine all along.
 *
 * Run with: cd mobile && node --test tests/auth-validation.test.mjs
 */

/** One copy per rule so the screens and the tests can never drift. */
export const EMAIL_REQUIRED = 'Email wajib diisi.';
export const EMAIL_INVALID = 'Isi alamat email dengan benar.';
export const PASSWORD_REQUIRED = 'Kata sandi wajib diisi.';
export const PASSWORD_SHORT = 'Kata sandi minimal 8 karakter.';
export const CONFIRM_MISMATCH = 'Konfirmasi kata sandi tidak cocok.';

export const MIN_PASSWORD_LENGTH = 8;

/** The same shape as the web forms' `type="email"` check, without a browser. */
export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value ?? '').trim());
}

function emailError(value) {
  const email = String(value ?? '').trim();
  if (!email) return EMAIL_REQUIRED;
  return isValidEmail(email) ? null : EMAIL_INVALID;
}

function passwordError(value, minLength = 0) {
  const password = String(value ?? '');
  if (!password) return PASSWORD_REQUIRED;
  if (minLength && password.length < minLength) return PASSWORD_SHORT;
  return null;
}

/** Empty fields get their own messages — never the neutral "wrong credentials". */
export function validateLogin({ email, password } = {}) {
  return {
    email: emailError(email),
    password: passwordError(password),
  };
}

/** Registration additionally enforces the minimum password length locally. */
export function validateRegister({ email, password } = {}) {
  return {
    email: emailError(email),
    password: passwordError(password, MIN_PASSWORD_LENGTH),
  };
}

/** Step one of recovery: only an email, required and well-formed. */
export function validateResetRequest({ email } = {}) {
  return { email: emailError(email) };
}

/**
 * Step two of recovery: the new password and its confirmation. An empty
 * confirmation against a valid password reads as a mismatch; with both empty
 * there is only the password error, so the visitor isn't scolded twice.
 */
export function validateResetUpdate({ password, confirm } = {}) {
  const passwordMessage = passwordError(password, MIN_PASSWORD_LENGTH);
  const confirmMessage =
    password && String(confirm ?? '') !== String(password) ? CONFIRM_MISMATCH : null;
  return { password: passwordMessage, confirm: confirmMessage };
}

/** Which field to focus after a failed submit; `null` means all fields are fine. */
export function firstInvalidField(errors = {}, order = []) {
  return order.find((field) => Boolean(errors[field])) ?? null;
}
