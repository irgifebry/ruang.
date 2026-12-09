const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

/**
 * Prints row counts, never rows.
 *
 * The previous version selected every user and account and dumped them to
 * stdout, which put email addresses and password hashes into terminals, shell
 * history and CI logs. Counts answer the only question this script was ever
 * used for: is the data there?
 */
async function verify() {
  const client = await pool.connect();
  try {
    const res = await client.query(`
      SELECT
        (SELECT count(*) FROM "user") AS users,
        (SELECT count(*) FROM "account") AS accounts,
        (SELECT count(*) FROM "session") AS sessions,
        (SELECT count(*) FROM profiles) AS profiles,
        (SELECT count(*) FROM budgets) AS budgets,
        (SELECT count(*) FROM expenses) AS expenses,
        (SELECT count(*) FROM incomes) AS incomes
    `);
    console.table(res.rows[0]);
  } catch (e) {
    console.error('Error:', e.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}
verify();
