# Phase 1 Admin Module – Test Checklist

Legend: **PASS** (verified against live app/database), **FAIL** (issue found), **PENDING** (requires manual credential/account setup or interactive execution).

## Environment & Build

| Test Case | Status | Notes |
| :--- | :--- | :--- |
| JavaScript-only codebase (no `.ts`, `.tsx`, `tsconfig.json` outside `node_modules`/`.next`) | **PASS** | Verified via recursive file scan. |
| ESLint (`npm run lint`) | **PASS** | Verified after hook-effect fixes (0 errors, 0 warnings). |
| Production build (`npm run build`) | **PASS** | Verified cleanly with Turbopack. |
| `SUPABASE_SECRET_KEY` configured in `.env.local` | **PENDING** | Missing locally; must be added manually to test Auth Admin invitations. |
| No hardcoded secrets or client-side secret key imports | **PASS** | Verified by static audit across all source files. |
| `.env.local` excluded from Git via `.gitignore` | **PASS** | `.env*` ignored while `!.env.example` allowed. |

## Database & RLS Security

| Test Case | Status | Notes |
| :--- | :--- | :--- |
| Schema migration `20261224221500_create_admin_schema.sql` applied | **PASS** | Applied via Supabase MCP; 5 tables created in `public`. |
| RLS migration `20261224221600_enable_rls_and_policies.sql` applied | **PASS** | Applied via Supabase MCP; RLS enabled on all 5 tables. |
| `anon` access blocked on `profiles`, `courses`, `course_instructors`, `enrollments`, `audit_logs` | **PASS** | Live PostgREST queries returned `42501` permission denied on all 5 tables. |
| `private.is_admin()` not executable by `anon` and uses `search_path = ''` | **PASS** | Verified in `pg_proc` and `has_function_privilege`. |
| Supabase Security Advisors clean for all Phase 1 tables/functions | **PASS** | Zero errors/warnings on new objects (only pre-existing `connection_test` INFO and `rls_auto_enable()` WARN). |
| Instructor/Student accounts cannot execute Admin operations | **PENDING** | Requires creating non-admin test accounts after first Admin bootstrap. |
| Users cannot change their own role | **PENDING** | Enforced by `trg_profiles_invariants` trigger; end-to-end user-session test pending test accounts. |

## Authentication & Route Protection

| Test Case | Status | Notes |
| :--- | :--- | :--- |
| Unauthenticated `/admin/dashboard` redirects to `/login` | **PASS** | Verified via live server HTTP probe (redirected to `/login?next=%2Fadmin%2Fdashboard`). |
| Unauthenticated `/api/admin/**` returns HTTP `401` | **PASS** | Verified via live server HTTP probe. |
| Admin login works | **PASS** | Verified live via `POST /api/auth/login` (`200 OK`, session cookie set). |
| Invalid login is rejected with HTTP `401` | **PASS** | Live probe returned `401 {"ok":false,"error":"Invalid email or password."}`. |
| Admin logout works and clears session | **PASS** | Verified live via `POST /api/auth/logout` (`200 OK`). |
| Session persists across page refresh | **PASS** | Verified cookie-backed access across `/admin/dashboard` and all 7 `/api/admin/**` routes (`200 OK`). |
| Non-admin authenticated user rejected from `/admin` and `/api/admin/**` | **PENDING** | Requires non-admin test account. |

## Admin Operations (Requires First Admin Account)

| Test Case | Status | Notes |
| :--- | :--- | :--- |
| Invite student (`POST /api/admin/students`) | **PENDING** | Requires `SUPABASE_SECRET_KEY` + active Admin session. |
| View, search, filter, paginate, edit student | **PENDING** | Requires active Admin session & student records. |
| Suspend and reactivate student | **PENDING** | Requires active Admin session & student records. |
| Duplicate student invitation rejected (`409`) | **PENDING** | Requires `SUPABASE_SECRET_KEY` + active Admin session. |
| Invite, view, edit, suspend, reactivate instructor | **PENDING** | Requires `SUPABASE_SECRET_KEY` + active Admin session. |
| Create course, reject duplicate code (`409`), edit, archive | **PENDING** | Requires active Admin session. |
| Assign active instructor, prevent duplicate assignment (`409`), remove | **PENDING** | Requires active Admin session, course, and instructor. |
| Enroll active student in active course, prevent duplicate active enrollment (`409`), withdraw/re-enroll | **PENDING** | Requires active Admin session, active course, and active student. |
| Dashboard KPIs and Reports display live database data | **PENDING** | Requires active Admin session. |
| Audit log entries recorded for administrative actions | **PENDING** | Requires active Admin session executing mutations. |
