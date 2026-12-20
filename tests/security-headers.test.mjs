/**
 * Guards for the response headers in `next.config.js`.
 *
 * The config is CommonJS and its CSP is only emitted when NODE_ENV is
 * production, so this reads the source rather than booting the config. That is
 * enough to pin the two things that silently break the app: an image host the
 * avatars need, and the policy leaking into the dev server.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const config = readFileSync(new URL('../next.config.js', import.meta.url), 'utf8');

test('the image CSP allows the Google provider avatar', () => {
  // Better Auth stores the Google picture on "user".image, and Google serves it
  // from lh3.googleusercontent.com. A CSP without that host renders every
  // Google account's avatar blank with no visible error.
  const imgSrc = config.split('\n').find((line) => line.includes('img-src'));
  assert.ok(imgSrc, 'no img-src directive found');
  assert.match(imgSrc, /googleusercontent\.com/);
});

test('the CSP is production-only so next dev keeps its eval-based tooling', () => {
  assert.match(config, /NODE_ENV === 'production'/);
});

test('the CSP still locks framing, objects and the base tag', () => {
  for (const directive of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'"]) {
    assert.ok(config.includes(directive), `missing ${directive}`);
  }
});
