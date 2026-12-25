# Supabase Database Setup (Phase 1 – Admin Module)

## Migrations

Apply in order (already applied via Supabase MCP when available, or run in **Supabase Dashboard → SQL Editor**):

1. `migrations/20261224221500_create_admin_schema.sql`
   - Creates `private` schema, `public.set_updated_at()`, `public.profiles`, `public.courses`, `public.course_instructors`, `public.enrollments`, `public.audit_logs`.
   - Adds UUID primary keys, foreign keys, CHECK constraints, unique indexes, performance indexes, `updated_at` triggers, and integrity triggers (`trg_profiles_invariants`, `trg_course_instructors_validate`, `trg_enrollments_validate`).
2. `migrations/20261224221600_enable_rls_and_policies.sql`
   - Creates `private.is_admin()` (`SECURITY DEFINER`, `SET search_path = ''`, not exposed to Data API).
   - Revokes `anon` access across all application tables.
   - Grants least-privilege `authenticated` permissions.
   - Enables RLS and creates documented policies across all 5 tables.

## First Admin Account Bootstrap

Public Admin signup is intentionally disabled. To create the first Admin:

1. Go to **Supabase Dashboard → Authentication → Users → Add user → Create new user**.
2. Enter your Admin email and a strong password, and enable **Auto Confirm User**.
3. Open **Supabase Dashboard → SQL Editor**, paste `bootstrap-first-admin.sql`, replace `'admin@example.com'` and `'Platform Administrator'` with your details, and run it.
4. Confirm the verification query returns your row with `role = 'admin'` and `status = 'active'`.
5. Log in at `/login` to access `/admin/dashboard`.

## RLS Policy Summary

| Table | Role | Access |
| :--- | :--- | :--- |
| `public.profiles` | `authenticated` (self) | `SELECT` own row only (for role/status verification). |
| `public.profiles` | Active Admin | `SELECT` all, `INSERT` (`instructor`/`student` only), `UPDATE` (role changes and self-suspension blocked by trigger). |
| `public.courses` | Active Admin | `SELECT`, `INSERT`, `UPDATE`, `DELETE`. |
| `public.course_instructors` | Active Admin | `SELECT`, `INSERT`, `DELETE`. |
| `public.enrollments` | Active Admin | `SELECT`, `INSERT`, `UPDATE`. |
| `public.audit_logs` | Active Admin | `SELECT`, `INSERT` (append-only; `actor_id = auth.uid()`). |
| All 5 tables | `anon` | All privileges revoked. |

## Connection Test Utilities

- `connection-test.sql` / `connection-test-cleanup.sql`: temporary scripts used to verify end-to-end connectivity prior to Phase 1.
