import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import crypto from 'node:crypto';
import { auth } from '@/lib/auth';
import { getAuthoritativeSession } from '@/lib/auth-session';
import { getPool } from '@/lib/db';
import {
  isRecord,
  validBudget,
  validExpense,
  validId,
  validIncome,
  validMonths,
} from '@/lib/ledger-validation';
import { currentMonthKey, monthKey, shiftMonth, toNumber } from '@/lib/money';

/**
 * The profile row plus the account's provider photo.
 *
 * `"user".image` is where Better Auth keeps the picture Google sent at sign-in.
 * It is read live rather than copied into `profiles` so a user who changes their
 * Google photo sees it here without a migration or a re-sync job, and so
 * `profiles` keeps exactly one meaning for `avatar_path`: an upload the user
 * made themselves. `provider_image` is the fallback for that being null.
 *
 * The column names are quoted because Better Auth's tables use camelCase.
 */
const PROFILE_SELECT = `
  SELECT p.*, nullif(trim(both from u.image), '') AS provider_image
  FROM profiles p
  LEFT JOIN "user" u ON u.id = p.id
  WHERE p.id = $1
`;

function errorResponse(message, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Actions that change a row.
 *
 * Reads may be answered from the five-minute cookie cache; these may not. A
 * session revoked in another tab, or by the deletion sweep, must not be able to
 * write for the rest of the cache window, so they are re-checked against the
 * database before the switch below runs them.
 */
const WRITE_ACTIONS = new Set([
  'createExpense',
  'updateExpense',
  'deleteExpense',
  'createIncome',
  'updateIncome',
  'deleteIncome',
  'createBudget',
  'updateBudget',
  'deleteBudget',
  'updateProfile',
]);

/**
 * Whether a ledger date falls before the month the account was created.
 *
 * The transactions UI already refuses this, but the UI is not the boundary: a
 * request written by hand could still post a 1990 expense. `expenses` has a
 * database trigger for it on the deployed project; `incomes` has none, and a
 * fresh install has neither. One indexed primary-key read per write closes the
 * gap for both tables and gives the user a sentence instead of a 500.
 */
async function dateBeforeAccountMonth(pool, userId, date) {
  const { rows } = await pool.query(
    `SELECT 1 FROM profiles
      WHERE id = $1 AND $2::date < date_trunc('month', created_at)::date`,
    [userId, date]
  );
  return rows.length > 0;
}

async function readJsonBody(request, maxBytes) {
  if (!request.body) throw new Error('JSON tidak valid.');
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return { tooLarge: true };
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return { body: JSON.parse(text) };
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request) {
  try {
    // Every action here is a state-changing POST. A browser sends `Origin` on
    // those, so a request without one has to prove its provenance another way:
    // `sec-fetch-site: same-origin`. Cross-site is rejected in both branches,
    // while normal same-origin navigation and fetches keep working.
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) {
      return errorResponse('Permintaan ditolak.', 403);
    }
    if (!origin && request.headers.get('sec-fetch-site') !== 'same-origin') {
      return errorResponse('Permintaan ditolak.', 403);
    }

    const contentLength = Number(request.headers.get('content-length') || 0);
    if (contentLength > 16_384) return errorResponse('Permintaan terlalu besar.', 413);
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
      return errorResponse('Content-Type harus application/json.', 415);
    }

    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user) {
      return NextResponse.json(
        { error: 'Sesi tidak ditemukan. Silakan masuk kembali.' },
        { status: 401 }
      );
    }

    const userId = session.user.id;
    const pool = getPool();
    let parsed;
    let body;
    try {
      parsed = await readJsonBody(request, 16_384);
    } catch {
      return errorResponse('JSON tidak valid.');
    }
    if (parsed.tooLarge) return errorResponse('Permintaan terlalu besar.', 413);
    body = parsed.body;
    if (!isRecord(body)) return errorResponse('Data permintaan tidak valid.');
    const { action } = body;
    if (typeof action !== 'string') return errorResponse('Aksi tidak dikenal.');

    // The session above may have come from the cookie cache. For a write, ask
    // the database again: a revoked session must not keep writing until the
    // cache expires. A read keeps the cheap answer.
    if (WRITE_ACTIONS.has(action)) {
      const fresh = await getAuthoritativeSession(await headers());
      if (!fresh?.user) {
        return NextResponse.json(
          { error: 'Sesi tidak ditemukan. Silakan masuk kembali.' },
          { status: 401 }
        );
      }
    }

    switch (action) {
      case 'fetchLedger': {
        const [profileRes, budgetsRes, expensesRes, incomesRes] = await Promise.all([
          pool.query(PROFILE_SELECT, [userId]),
          pool.query('SELECT * FROM budgets WHERE user_id = $1 AND archived_at IS NULL ORDER BY created_at ASC', [userId]),
          pool.query(
            `SELECT 
              e.id, 
              e.user_id, 
              e.category_id, 
              e.description, 
              e.amount::numeric, 
              to_char(e.spent_on, 'YYYY-MM-DD') AS spent_on, 
              e.created_at,
              json_build_object('id', b.id, 'name', b.name, 'color', b.color) AS budgets
            FROM expenses e
            JOIN budgets b ON e.category_id = b.id AND b.user_id = e.user_id
            WHERE e.user_id = $1
            ORDER BY e.spent_on DESC, e.created_at DESC`,
            [userId]
          ),
          // Unpaged, like `expenses`: the transactions screen filters by month
          // in the browser, so an income dated late in a long history must not
          // fall out of the set for being newest.
          pool.query(
            `SELECT id, description, source, amount::numeric,
              to_char(received_on, 'YYYY-MM-DD') AS received_on, created_at
            FROM incomes
            WHERE user_id = $1
            ORDER BY received_on DESC, created_at DESC`,
            [userId]
          ),
        ]);

        const profile = profileRes.rows[0] ?? null;
        const budgets = budgetsRes.rows.map((b) => ({
          ...b,
          monthly_limit: toNumber(b.monthly_limit),
        }));
        const expenses = expensesRes.rows.map((e) => ({
          ...e,
          amount: toNumber(e.amount),
        }));
        const incomes = incomesRes.rows.map((row) => ({
          ...row,
          // A blank label is stored as NULL by the API, but an empty string from
          // an older row would render as an empty meta line rather than falling
          // back to the generic wording.
          source: row.source || null,
          amount: toNumber(row.amount),
        }));

        return NextResponse.json({ profile, budgets, expenses, incomes });
      }

      case 'fetchMonthlyBreakdown': {
        const months = body.months === undefined ? 12 : Number(body.months);
        if (!validMonths(months)) return errorResponse('Rentang bulan tidak valid.');
        const oldestMonth = shiftMonth(currentMonthKey(), -(months - 1));
        const windowStart = `${oldestMonth}-01`;

        const [budgetsRes, expensesRes, incomesRes] = await Promise.all([
          pool.query('SELECT * FROM budgets WHERE user_id = $1 AND archived_at IS NULL ORDER BY created_at ASC', [userId]),
          pool.query(
            `SELECT 
              e.id, 
              e.user_id, 
              e.category_id, 
              e.description, 
              e.amount::numeric, 
              to_char(e.spent_on, 'YYYY-MM-DD') AS spent_on, 
              e.created_at,
              json_build_object('id', b.id, 'name', b.name, 'color', b.color) AS budgets
            FROM expenses e
            JOIN budgets b ON e.category_id = b.id AND b.user_id = e.user_id
            WHERE e.user_id = $1 AND e.spent_on >= $2
            ORDER BY e.spent_on DESC, e.created_at DESC`,
            [userId, windowStart]
          ),
          // Same window as the expenses, so the two aggregates in a history row
          // describe the same months rather than two slightly different ranges.
          pool.query(
            `SELECT id, description, source, amount::numeric,
              to_char(received_on, 'YYYY-MM-DD') AS received_on
            FROM incomes
            WHERE user_id = $1 AND received_on >= $2
            ORDER BY received_on DESC, created_at DESC`,
            [userId, windowStart]
          ),
        ]);

        const budgets = budgetsRes.rows.map((b) => ({
          ...b,
          monthly_limit: toNumber(b.monthly_limit),
        }));

        const byMonth = {};
        for (const expense of expensesRes.rows) {
          const key = monthKey(expense.spent_on);
          if (!byMonth[key]) byMonth[key] = [];
          byMonth[key].push({
            ...expense,
            amount: toNumber(expense.amount),
          });
        }

        const incomesByMonth = {};
        for (const income of incomesRes.rows) {
          const key = monthKey(income.received_on);
          if (!incomesByMonth[key]) incomesByMonth[key] = [];
          incomesByMonth[key].push({
            ...income,
            source: income.source || null,
            amount: toNumber(income.amount),
          });
        }

        // A month that has money in but nothing out still gets an empty
        // spending bucket. The history is built from the union of income and
        // expense month keys, so it must arrive with `spent = 0`, not be
        // missing altogether.
        for (const key of Object.keys(incomesByMonth)) {
          if (!byMonth[key]) byMonth[key] = [];
        }

        return NextResponse.json({ budgets, byMonth, incomesByMonth });
      }

      case 'fetchProfile': {
        const res = await pool.query(PROFILE_SELECT, [userId]);
        return NextResponse.json(res.rows[0] ?? null);
      }

      case 'createExpense': {
        const { input } = body;
        if (!validExpense(input)) return errorResponse('Data pengeluaran tidak valid.');
        if (await dateBeforeAccountMonth(pool, userId, input.spentOn)) {
          return errorResponse('Tanggal tidak boleh sebelum bulan pembuatan akun.');
        }
        const id = crypto.randomUUID();
        const result = await pool.query(
          `INSERT INTO expenses (id, user_id, category_id, description, amount, spent_on)
          SELECT $1, $2, b.id, $4, $5, $6
          FROM budgets b WHERE b.id = $3 AND b.user_id = $2 AND b.archived_at IS NULL
          RETURNING id`,
          [id, userId, input.categoryId, input.description.trim(), input.amount, input.spentOn]
        );
        if (!result.rowCount) return errorResponse('Kategori tidak ditemukan.', 404);
        return NextResponse.json({ success: true, id });
      }

      case 'updateExpense': {
        const { id, input } = body;
        if (!validId(id) || !validExpense(input)) return errorResponse('Data pengeluaran tidak valid.');
        if (await dateBeforeAccountMonth(pool, userId, input.spentOn)) {
          return errorResponse('Tanggal tidak boleh sebelum bulan pembuatan akun.');
        }
        const result = await pool.query(
          `UPDATE expenses
          SET category_id = $1, description = $2, amount = $3, spent_on = $4
          WHERE id = $5 AND user_id = $6
            AND EXISTS (SELECT 1 FROM budgets WHERE id = $1 AND user_id = $6 AND archived_at IS NULL)`,
          [input.categoryId, input.description.trim(), input.amount, input.spentOn, id, userId]
        );
        if (!result.rowCount) return errorResponse('Pengeluaran atau kategori tidak ditemukan.', 404);
        return NextResponse.json({ success: true });
      }

      case 'deleteExpense': {
        const { id } = body;
        if (!validId(id)) return errorResponse('ID pengeluaran tidak valid.');
        const result = await pool.query('DELETE FROM expenses WHERE id = $1 AND user_id = $2', [id, userId]);
        if (!result.rowCount) return errorResponse('Pengeluaran tidak ditemukan.', 404);
        return NextResponse.json({ success: true });
      }

      case 'createIncome': {
        const { input } = body;
        if (!validIncome(input)) return errorResponse('Data pemasukan tidak valid.');
        if (await dateBeforeAccountMonth(pool, userId, input.receivedOn)) {
          return errorResponse('Tanggal tidak boleh sebelum bulan pembuatan akun.');
        }
        const id = crypto.randomUUID();
        await pool.query(
          `INSERT INTO incomes (id, user_id, description, source, amount, received_on)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            id,
            userId,
            input.description.trim(),
            // An empty label is stored as NULL so the row never carries a blank
            // string that would render as an empty meta line.
            input.source?.trim() || null,
            input.amount,
            input.receivedOn,
          ]
        );
        return NextResponse.json({ success: true, id });
      }

      case 'updateIncome': {
        const { id, input } = body;
        if (!validId(id) || !validIncome(input)) return errorResponse('Data pemasukan tidak valid.');
        if (await dateBeforeAccountMonth(pool, userId, input.receivedOn)) {
          return errorResponse('Tanggal tidak boleh sebelum bulan pembuatan akun.');
        }
        const result = await pool.query(
          `UPDATE incomes
           SET description = $1, source = $2, amount = $3, received_on = $4
           WHERE id = $5 AND user_id = $6`,
          [input.description.trim(), input.source?.trim() || null, input.amount, input.receivedOn, id, userId]
        );
        if (!result.rowCount) return errorResponse('Pemasukan tidak ditemukan.', 404);
        return NextResponse.json({ success: true });
      }

      case 'deleteIncome': {
        const { id } = body;
        if (!validId(id)) return errorResponse('ID pemasukan tidak valid.');
        const result = await pool.query('DELETE FROM incomes WHERE id = $1 AND user_id = $2', [id, userId]);
        if (!result.rowCount) return errorResponse('Pemasukan tidak ditemukan.', 404);
        return NextResponse.json({ success: true });
      }

      case 'createBudget': {
        const { input } = body;
        if (!validBudget(input)) return errorResponse('Data kategori tidak valid.');
        const id = crypto.randomUUID();
        try {
          await pool.query(
            `INSERT INTO budgets (id, user_id, name, monthly_limit, color)
            VALUES ($1, $2, $3, $4, $5)`,
            [id, userId, input.name.trim(), input.monthlyLimit, input.color]
          );
        } catch (error) {
          // The partial unique index on (user_id, lower(name)) is the real
          // duplicate check; the client-side one can be stale.
          if (error?.code === '23505') return errorResponse('Kategori dengan nama itu sudah ada.', 409);
          throw error;
        }
        return NextResponse.json({ success: true, id });
      }

      case 'updateBudget': {
        const { id, input } = body;
        if (!validId(id) || !validBudget(input)) return errorResponse('Data kategori tidak valid.');

        let result;
        try {
          result = await pool.query(
            `UPDATE budgets
            SET name = $1, monthly_limit = $2, color = $3
            WHERE id = $4 AND user_id = $5 AND archived_at IS NULL`,
            [input.name.trim(), input.monthlyLimit, input.color, id, userId]
          );
        } catch (error) {
          if (error?.code === '23505') return errorResponse('Kategori dengan nama itu sudah ada.', 409);
          throw error;
        }
        if (!result.rowCount) return errorResponse('Kategori tidak ditemukan.', 404);
        return NextResponse.json({ success: true });
      }

      case 'deleteBudget': {
        const { id } = body;
        if (!validId(id)) return errorResponse('ID kategori tidak valid.');
        // Archive instead of DELETE: the row is the category label on past
        // expenses, so removing it used to cascade away those transactions.
        const result = await pool.query(
          `UPDATE budgets SET archived_at = now()
           WHERE id = $1 AND user_id = $2 AND archived_at IS NULL`,
          [id, userId]
        );
        if (!result.rowCount) return errorResponse('Kategori tidak ditemukan.', 404);
        return NextResponse.json({ success: true });
      }

      case 'updateProfile': {
        const { patch } = body;
        if (!isRecord(patch) || Object.keys(patch).length === 0 ||
            Object.keys(patch).some((key) => !['name', 'theme', 'avatar_path', 'provider_image'].includes(key))) {
          return errorResponse('Data profil tidak valid.');
        }
        if ('name' in patch && patch.name !== null &&
            (typeof patch.name !== 'string' || patch.name.trim().length < 1 || patch.name.trim().length > 60)) {
          return errorResponse('Nama tidak valid.');
        }
        if ('theme' in patch && !['dark', 'light', 'system'].includes(patch.theme)) {
          return errorResponse('Tema tidak valid.');
        }
        if ('avatar_path' in patch && patch.avatar_path !== null &&
            (typeof patch.avatar_path !== 'string' || patch.avatar_path.length > 300 ||
             !patch.avatar_path.startsWith(`${userId}/`) ||
             !/^avatar-[0-9a-zA-Z-]{8,36}\.(jpg|jpeg|png|webp|gif)$/i.test(patch.avatar_path.slice(userId.length + 1)))) {
          return errorResponse('Path avatar tidak valid.');
        }
        if ('provider_image' in patch && patch.provider_image !== null) {
          return errorResponse('Foto penyedia hanya dapat dihapus.');
        }
        const fields = [];
        const values = [];
        let idx = 1;

        if ('name' in patch) {
          fields.push(`name = $${idx++}`);
          values.push(patch.name?.trim() || null);
        }
        if ('theme' in patch) {
          fields.push(`theme = $${idx++}`);
          values.push(patch.theme);
        }
        if ('avatar_path' in patch) {
          fields.push(`avatar_path = $${idx++}`);
          values.push(patch.avatar_path);
        }

        // One transaction for all three writes. The profile row, the display
        // name on Better Auth's `"user"` and the provider image are one logical
        // change: a failure between them used to leave the two tables out of
        // step, with no way for the client to know.
        const client = await pool.connect();
        try {
          await client.query('BEGIN');

          if (fields.length > 0) {
            values.push(userId);
            const res = await client.query(
              `UPDATE profiles SET ${fields.join(', ')} WHERE id = $${idx}`,
              values,
            );
            if (res.rowCount === 0) {
              await client.query('ROLLBACK');
              return errorResponse('Profil tidak ditemukan.', 404);
            }

            if ('name' in patch && patch.name) {
              await client.query('UPDATE "user" SET name = $1 WHERE id = $2', [
                patch.name.trim(),
                userId,
              ]);
            }
          }

          // The provider photo is not a `profiles` column — it is the picture
          // Google handed over at sign-in, stored on `"user".image`. Only clearing
          // it is allowed: accepting a URL from the browser would let the client
          // point the avatar at anything, including a tracking pixel. A new photo
          // comes from Google itself, or from an upload into `avatar_path`.
          if ('provider_image' in patch) {
            await client.query('UPDATE "user" SET image = $1 WHERE id = $2', [
              patch.provider_image ?? null,
              userId,
            ]);
          }

          await client.query('COMMIT');
        } catch (err) {
          try {
            await client.query('ROLLBACK');
          } catch {}
          throw err;
        } finally {
          client.release();
        }

        return NextResponse.json({ success: true });
      }

      default:
        return NextResponse.json({ error: 'Aksi tidak dikenal.' }, { status: 400 });
    }
  } catch (err) {
    console.error('Ledger API error:', err);
    return NextResponse.json({ error: 'Terjadi kesalahan pada server.' }, { status: 500 });
  }
}
