/**
 * Behaviour of the sign-in reconciliation, not its source text.
 *
 * `account-purge.js` imports `pg` and `@supabase/supabase-js`, and the JSX
 * loader in `npm test` forces ESM on `pg`'s CommonJS entry, so the module is
 * loaded in a plain child process with an injected pool (same technique as
 * `auth-security.test.mjs`). No database is involved: the pool below answers
 * the handful of statements the purge issues.
 *
 * The cases that matter are the ones the old code got wrong:
 *   - an expired account whose purge fails must NOT get a session;
 *   - a session refresh must NOT cancel a pending deletion;
 *   - a real sign-in inside the grace period still restores.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const moduleUrl = pathToFileURL(join(ROOT, 'src/lib/account-purge.js')).href;

function reconcile(scenario) {
  const script = `
    import { reconcileOnSignIn } from ${JSON.stringify(moduleUrl)};

    const scenario = ${JSON.stringify(scenario)};
    const queries = [];

    const pool = {
      async query(sql) {
        queries.push(sql);
        if (sql.includes('AS due')) {
          return { rows: scenario.hasProfile === false
            ? []
            : [{ deletion_requested_at: new Date('2026-01-01T00:00:00Z'), due: scenario.due }] };
        }
        if (sql.includes('SELECT deletion_requested_at FROM profiles')) {
          return { rows: [{ deletion_requested_at: new Date('2026-01-01T00:00:00Z') }] };
        }
        if (sql.includes('SET deletion_requested_at = NULL')) {
          return { rowCount: 1 };
        }
        if (sql.includes('SELECT id, avatar_path FROM profiles')) {
          return { rows: [{ id: 'u1', avatar_path: null }] };
        }
        return { rows: [], rowCount: 0 };
      },
      async connect() {
        return {
          async query(sql) {
            queries.push(sql);
            if (sql.includes('FOR UPDATE')) {
              if (scenario.purgeFails) throw new Error('simulated purge failure');
              return { rowCount: scenario.cancelled ? 0 : 1 };
            }
            return { rowCount: 1, rows: [] };
          },
          release() {},
        };
      },
    };

    const outcome = await reconcileOnSignIn('u1', { pool, mode: scenario.mode ?? 'create' });
    console.log('RESULT ' + JSON.stringify({
      outcome,
      cleared: queries.some((sql) => sql.includes('SET deletion_requested_at = NULL')),
      committed: queries.includes('COMMIT'),
    }));
  `;

  const run = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.equal(run.status, 0, run.stderr);
  const line = run.stdout.split('\n').find((text) => text.startsWith('RESULT '));
  assert.ok(line, `no result: ${run.stdout} ${run.stderr}`);
  return JSON.parse(line.slice('RESULT '.length));
}

test('an expired account is purged and refused', () => {
  const result = reconcile({ due: true });
  assert.equal(result.outcome, 'deleted');
  assert.equal(result.committed, true);
});

test('an expired account whose purge fails is refused, never handed a session', () => {
  const result = reconcile({ due: true, purgeFails: true });
  assert.equal(result.outcome, 'blocked');
  assert.equal(result.committed, false);
});

test('a concurrent restore wins the guarded delete', () => {
  const result = reconcile({ due: true, cancelled: true });
  assert.equal(result.outcome, 'restored');
  assert.equal(result.committed, false);
});

test('a real sign-in inside the grace period restores the account', () => {
  const result = reconcile({ due: false, mode: 'create' });
  assert.equal(result.outcome, 'restored');
  assert.equal(result.cleared, true);
});

test('a session refresh inside the grace period does not cancel the deletion', () => {
  const result = reconcile({ due: false, mode: 'update' });
  assert.equal(result.outcome, 'pending');
  assert.equal(result.cleared, false);
});

test('no profile row is a clean no-op', () => {
  assert.equal(reconcile({ hasProfile: false }).outcome, 'ok');
});
