# Legacy migrations (do not run)

These are the SQL files this project applied before 2026-12-09, kept for
reference only. They are **not** in `supabase/migrations/` on purpose: the
deployed project recorded most of them under different version timestamps in
`supabase_migrations.schema_migrations`, and two of them shared the same
`20261122` prefix. Running `supabase db push` against them would try to re-apply
a set the database already has, and `20261122_incomes_only.sql` would fail
outright because `salary_records` no longer exists.

The deployed database is the source of truth for this period. `supabase/schema.sql`
describes the current shape for a fresh project, and new incremental changes go
in `supabase/migrations/` from `20261209090000` onward.

If you need to know what an old file did, read it here; never execute it against
the deployed project.
