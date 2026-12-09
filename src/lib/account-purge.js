import { createClient } from '@supabase/supabase-js';
import { getPool } from './db.js';
import { DELETION_GRACE_DAYS } from './account-deletion.js';

/**
 * Server-side half of account deletion. See `account-deletion.js` for the model.
 *
 * Nothing here is reachable from the browser: the callers are `/api/account`
 * (session-scoped, one account) and `/api/cron/purge-deletions` (cron secret).
 */

function storageAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Storage is not configured.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/**
 * Flags the account and returns the moment it will be destroyed.
 *
 * The write is idempotent: a second request keeps the original timestamp rather
 * than restarting the seven days, so repeatedly asking to delete cannot be used
 * to postpone the purge indefinitely.
 */
export async function requestDeletion(userId) {
  const { rows } = await getPool().query(
    `UPDATE profiles
        SET deletion_requested_at = COALESCE(deletion_requested_at, now())
      WHERE id = $1
      RETURNING deletion_requested_at`,
    [userId]
  );
  return rows[0]?.deletion_requested_at ?? null;
}

/** Clears the flag. A no-op once the row is gone, which is the point. */
export async function cancelDeletion(userId, { pool = getPool() } = {}) {
  // The deadline is compared by Postgres, not the app clock: the sign-in path
  // already decided `due` in SQL, and a second opinion from a drifting JS clock
  // could refuse a restore the database considers valid (or the reverse).
  const { rows } = await pool.query(
    `SELECT deletion_requested_at,
            deletion_requested_at <= now() - make_interval(days => $2) AS due
       FROM profiles WHERE id = $1`,
    [userId, DELETION_GRACE_DAYS]
  );
  const requestedAt = rows[0]?.deletion_requested_at;
  if (!requestedAt) return;

  if (rows[0].due) {
    const error = new Error('Masa tenggang penghapusan akun telah berakhir.');
    error.code = 'DELETION_EXPIRED';
    throw error;
  }

  await pool.query(
    'UPDATE profiles SET deletion_requested_at = NULL WHERE id = $1',
    [userId]
  );
}

/**
 * Destroys one account: the avatar object, then every database row.
 *
 * The deletes are written out rather than left to a cascade: every `user_id`
 * is a text Better Auth id, but the tables do not all point at the same parent,
 * and a hand-applied profile can still be older than the current schema. An
 * explicit list behaves the same in both cases.
 */
export async function purgeAccount(userId, { pool = getPool() } = {}) {
  const { rows } = await pool.query(
    'SELECT id, avatar_path FROM profiles WHERE id = $1',
    [userId]
  );
  const avatars = collectAvatars(rows);
  await destroyRows([userId], { requireDue: true, pool });
  await removeAvatars(avatars);
}

/**
 * Destroys every account whose grace period has run out.
 *
 * Returns the ids it removed, so the caller can log them. `pool` is injectable
 * so the re-check below can be exercised without a live database.
 */
export async function purgeExpiredAccounts({ pool = getPool() } = {}) {
  const due = await pool.query(
    `SELECT id, avatar_path FROM profiles
      WHERE deletion_requested_at IS NOT NULL
        AND deletion_requested_at <= now() - make_interval(days => $1)`,
    [DELETION_GRACE_DAYS]
  );

  const purged = [];
  for (const row of due.rows) {
    try {
      // The select above is a snapshot: a sign-in between it and this call
      // clears the flag. `requireDue` re-checks inside the delete transaction
      // and locks the row, so a restored account is never destroyed.
      await destroyRows([row.id], { requireDue: true, pool });
      await removeAvatars(collectAvatars([row]));
      purged.push(row.id);
    } catch (error) {
      if (error?.code === 'DELETION_CANCELLED') {
        console.info(`Skipped purging account ${row.id}: the deletion was cancelled mid-sweep.`);
        continue;
      }
      console.error(`Failed to purge account ${row.id}:`, error);
    }
  }

  return purged;
}

/**
 * Re-checks that an account is still due, inside the transaction that is about
 * to delete it.
 *
 * `FOR UPDATE` holds the profile row until commit, so a concurrent sign-in
 * cannot clear the flag between this check and the deletes. Both sides of the
 * deadline comparison are evaluated by Postgres `now()`: the sweep's first
 * select and this guard therefore agree even if the app server's clock drifts,
 * and a row whose flag was cleared after the select no longer matches at all.
 *
 * `DELETION_CANCELLED` is a control-flow signal, not a failed sweep — callers
 * skip the account without reporting an error.
 */
export async function assertStillDue(client, id) {
  const { rowCount } = await client.query(
    `SELECT id FROM profiles
      WHERE id = $1
        AND deletion_requested_at IS NOT NULL
        AND deletion_requested_at <= now() - make_interval(days => $2)
      FOR UPDATE`,
    [id, DELETION_GRACE_DAYS]
  );
  if (rowCount !== 1) {
    const error = new Error('Deletion was cancelled before the purge could run.');
    error.code = 'DELETION_CANCELLED';
    throw error;
  }
}

/**
 * The avatar paths worth removing, in one Storage API call.
 *
 * Filtered on the `<user_id>/` prefix the upload route writes. The path is read
 * from the database rather than rebuilt from the id, so a row pointing at
 * somebody else's folder — a hand-edited profile, a restored backup — cannot
 * turn a purge into a way to delete another user's photo.
 */
function collectAvatars(rows) {
  return rows
    .map((row) => row.avatar_path)
    .filter((path, index) => typeof path === 'string' && path.startsWith(`${rows[index].id}/`));
}

/**
 * Every table that holds this user's data, written out rather than left to a
 * cascade: the rows are keyed by a text Better Auth id and the foreign keys do
 * not all share one parent, so an explicit list is the only shape that behaves
 * the same on an old and a current schema.
 *
 * One transaction for the whole batch — a partially swept table would leave the
 * next run unable to tell which accounts it already handled. `requireDue`
 * re-checks the flag and the deadline for every id before touching a row; the
 * forced purge from the sign-in hook passes it too, so a flag cleared mid-flight
 * cannot turn either path into a wrongful deletion.
 */
async function destroyRows(ids, { requireDue = false, pool = getPool() } = {}) {
  if (ids.length === 0) return;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const id of ids) {
      if (requireDue) await assertStillDue(client, id);
      await client.query('DELETE FROM expenses WHERE user_id = $1', [id]);
      await client.query('DELETE FROM incomes WHERE user_id = $1', [id]);
      await client.query('DELETE FROM budgets WHERE user_id = $1', [id]);
      await client.query('DELETE FROM profiles WHERE id = $1', [id]);
      // The pre-incomes backup table has no foreign key to "user", so the
      // delete below never reaches it. It is not part of a fresh schema, so
      // the existence check is what keeps this from aborting a purge on one.
      const legacy = await client.query(
        "SELECT to_regclass('public.salary_records_backup_20261122') AS table"
      );
      if (legacy.rows?.[0]?.table) {
        await client.query('DELETE FROM public.salary_records_backup_20261122 WHERE user_id = $1', [id]);
      }
      await client.query('DELETE FROM "session" WHERE "userId" = $1', [id]);
      await client.query('DELETE FROM "account" WHERE "userId" = $1', [id]);
      await client.query('DELETE FROM "user" WHERE id = $1', [id]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Removes the objects through the Storage API, which is the only way Supabase
 * will actually delete the file — a SQL `DELETE` on `storage.objects` is
 * blocked for exactly that reason.
 *
 * A failure here leaves a photo behind but not a live account, so it is logged
 * rather than thrown: the sweep has already done the part the user asked for.
 */
async function removeAvatars(paths) {
  if (paths.length === 0) return;
  try {
    const { error } = await storageAdmin().storage.from('avatars').remove(paths);
    if (error) console.error('Avatar cleanup failed for purged accounts:', error);
  } catch (error) {
    console.error('Avatar cleanup failed for purged accounts:', error);
  }
}

/**
 * The restore/purge path, called on every sign-in and session update.
 *
 * Returns one of:
 *
 * - `'ok'`       nothing was flagged (the overwhelmingly common case).
 * - `'pending'`  flagged but still inside the grace period, on a session
 *                *update*. A refresh must not silently cancel a deletion.
 * - `'restored'` flagged but inside the grace period, on a real sign-in. The
 *                documented undo is "masuk lagi", and this is it.
 * - `'deleted'`  the window had run out and the account was destroyed. The
 *                caller must refuse the session.
 * - `'blocked'`  the window had run out but the purge failed. The caller must
 *                also refuse the session: fail-open here is exactly how an
 *                expired account came back with all of its old data.
 *
 * The due decision is made by Postgres `now()`, not the app clock, so it agrees
 * with the `FOR UPDATE` re-check inside the purge transaction.
 */
export async function reconcileOnSignIn(userId, { pool = getPool(), mode = 'create' } = {}) {
  const { rows } = await pool.query(
    `SELECT deletion_requested_at,
            deletion_requested_at <= now() - make_interval(days => $2) AS due
       FROM profiles WHERE id = $1`,
    [userId, DELETION_GRACE_DAYS]
  );

  // No profile row means the account was already purged (purge-race or a
  // partial signup that never completed). Treat as gone-and-clean so the
  // hook does not block the sign-in flow for unrelated users.
  if (rows.length === 0) return 'ok';

  const requestedAt = rows[0]?.deletion_requested_at;
  if (!requestedAt) return 'ok';

  if (rows[0].due) {
    try {
      await purgeAccount(userId, { pool });
    } catch (error) {
      // A concurrent sign-in restored the account before the guarded delete
      // ran. That sign-in cleared the flag deliberately, so the account is
      // legitimately back.
      if (error?.code === 'DELETION_CANCELLED') return 'restored';
      // Anything else means the account is past its deadline but still
      // exists. Do not hand out a session for it.
      console.error('[auth] Purge of an expired account failed; refusing sign-in:', error);
      return 'blocked';
    }
    return 'deleted';
  }

  // Inside the grace period. Only an intentional sign-in restores; a session
  // update (a refresh, an updateMany) leaves the flag exactly where it is.
  if (mode === 'update') return 'pending';

  try {
    await cancelDeletion(userId, { pool });
  } catch (error) {
    // The deadline passed between the read above and the clear, or the
    // database failed while a deletion is pending. Either way, refusing the
    // session is safer than cancelling a deletion we can no longer verify.
    console.error('[auth] Could not cancel a pending account deletion:', error);
    return 'blocked';
  }
  return 'restored';
}