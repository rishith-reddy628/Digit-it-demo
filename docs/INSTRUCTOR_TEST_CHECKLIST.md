# Phase 2 Instructor Module – Test Checklist

Legend: **PASS** (verified against live app/database/storage), **FAIL** (issue found), **PENDING** (requires manual config or additional accounts).

## Migrations, Storage & Security

| Test Case | Status | Notes |
| :--- | :--- | :--- |
| `20261224224000_create_instructor_schema.sql` applied | **PASS** | Created `materials`, `questions`, `assessments`, `assessment_questions`, triggers, and `private` helpers. |
| `20261224224100_enable_instructor_rls_and_storage.sql` applied | **PASS** | RLS enabled on all 4 new tables; private `learning-materials` bucket + Storage RLS created. |
| JavaScript-only (no `.ts`, `.tsx`, `tsconfig.json` outside `node_modules`/`.next`) | **PASS** | Verified via recursive file scan. |
| ESLint (`npm run lint`) | **PASS** | 0 errors, 0 warnings. |
| Production build (`npm run build`) | **PASS** | Compiled in `3.0s`; all 53 routes built cleanly. |
| Supabase Security Advisors clean for Phase 2 objects | **PASS** | Zero warnings on new tables, helpers, or Storage bucket. |
| `SUPABASE_SECRET_KEY` configured in `.env.local` | **PENDING** | Missing locally; required for Admin email invites & `npm run seed:instructor`. |
| Custom SMTP configured for Admin invitation delivery | **PENDING** | Required before expecting external invite emails to deliver reliably. |

## Authentication & RBAC

| Test Case | Status | Notes |
| :--- | :--- | :--- |
| Unauthenticated `/instructor/**` pages redirect to `/login` (`307`) | **PASS** | Verified across all 7 Instructor page routes. |
| Unauthenticated `/api/instructor/**` routes return HTTP `401` | **PASS** | Verified across all 7 API route groups. |
| Demo Instructor invalid login rejected (`401`) | **PASS** | Verified live against Supabase Auth. |
| Demo Instructor valid login redirects to `/instructor/dashboard` | **PASS** | Verified live (`200 OK`, session cookie set). |
| All 7 `/instructor/*` pages render HTTP `200` when authenticated | **PASS** | Verified live. |
| Instructor blocked from `/admin/dashboard` (`307` → `/unauthorized?reason=forbidden`) | **PASS** | Verified live. |
| Instructor blocked from `/api/admin/**` (`403`) | **PASS** | Verified live (`GET /api/admin/students`). |
| Admin blocked from `/api/instructor/**` (`403`) | **PASS** | Verified live (`GET /api/instructor/dashboard`). |
| Admin regression (`GET /api/admin/instructors`) lists Demo Instructor | **PASS** | Verified live (`200 OK`, `count=1`). |
| Instructor logout clears session | **PASS** | Verified live (`200 OK`). |

## Courses, Materials, Questions & Assessments

| Test Case | Status | Notes |
| :--- | :--- | :--- |
| `GET /api/instructor/courses` returns only assigned courses | **PASS** | Returned `E2E-ASSIGNED`, excluded `E2E-OTHER`. |
| `GET /api/instructor/courses/[unassignedId]` denied (`403`) | **PASS** | Verified live. |
| Fake PDF rejected by magic-byte validation (`400`) | **PASS** | Verified live. |
| Valid PDF uploaded to private `learning-materials` bucket (`201`) | **PASS** | Verified live. |
| Signed preview URL generated (`60s` expiry) | **PASS** | Verified live. |
| Upload to unassigned course denied (`403`) | **PASS** | Verified live. |
| Material deletion removes DB row & storage object (`200`) | **PASS** | Verified live (`storage_objects_count=0` after test). |
| Oversized file (>20 MB) rejected | **PENDING** | Enforced in Zod/service + bucket `file_size_limit`; not sent over wire in E2E script. |
| Create question on unassigned course denied (`403`) | **PASS** | Verified live. |
| Create & edit MCQ on assigned course (`201` / `200`) | **PASS** | Verified live. |
| Create draft assessment (`201`) | **PASS** | Verified live. |
| Publish assessment with 0 questions rejected (`400`) | **PASS** | Verified live. |
| Attach question & publish assessment (`total_marks=5`) | **PASS** | Verified live. |
| Edit published assessment blocked (`400`) | **PASS** | Verified live. |
| Delete question referenced by assessment blocked (`409`) | **PASS** | Verified live. |
| Archive assessment (`200`) | **PASS** | Verified live. |
| Enrolled students scoped to assigned courses only | **PENDING** | Needs test student account enrolled in both assigned & unassigned courses. |
| Instructor cannot change own role / assign self to course | **PASS** | Enforced by DB trigger `trg_profiles_invariants` + RLS (no Instructor insert/update on `course_instructors`). |
