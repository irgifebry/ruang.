-- 2026-12-09 — the pre-incomes backup table was readable by the anon key.
--
-- `20261122_incomes_only.sql` converted salary rows into incomes and dropped
-- the old table, but the manual pre-flight backup
-- (`salary_records_backup_20261122`) was left behind with RLS disabled and the
-- default Supabase grants to `anon` and `authenticated`. The publishable key
-- is public by design, so anyone could read, update or delete those rows over
-- PostgREST. Account deletion never reaches it either: it has no foreign key
-- to `"user"`.
--
-- This locks it down without destroying the backup. Dropping it is a separate,
-- deliberate decision once someone has confirmed the backup is no longer
-- needed. The app also deletes a user's rows from it during an account purge
-- (src/lib/account-purge.js), guarded by to_regclass.
--
-- Everything is guarded because a fresh project never had this table.

do $$
begin
  if to_regclass('public.salary_records_backup_20261122') is not null then
    execute 'alter table public.salary_records_backup_20261122 enable row level security';
    execute 'revoke all on table public.salary_records_backup_20261122 from anon, authenticated, public';
  end if;
end $$;
