# Phase 3 Student Module – Test Checklist

Legend: **PASS** (verified against live app/database/storage), **FAIL** (issue found), **PENDING** (requires manual config or additional accounts).

## Migrations, Build & Security Posture

| Test Case | Status | Notes |
| :--- | :--- | :--- |
| `20261224225500_create_student_schema_and_rpcs.sql` applied | **PASS** | Created `results_released_at`, `attempts`, `attempt_answers`, `attempt_topic_results`, private helpers, and atomic RPCs. |
| `20261224225600_enable_student_rls.sql` applied | **PASS** | RLS enabled on all 3 new tables; Student policies & Storage read policy added; no Student `SELECT` on `public.questions`. |
| JavaScript-only codebase (no `.ts`/`.tsx`/`tsconfig.json` outside `node_modules`/`.next`) | **PASS** | Verified via recursive scan. |
| ESLint (`npm run lint`) | **PASS** | 0 errors, 0 warnings. |
| Production build (`npm run build`) | **PASS** | Compiled in `5.2s`; all 82 routes built cleanly. |
| `SUPABASE_SECRET_KEY` configured in `.env.local` | **PENDING** | Required for `npm run seed:student` / `seed:instructor` & Admin invites. |

## Authentication & Cross-Role Isolation

| Test Case | Status | Notes |
| :--- | :--- | :--- |
| Unauthenticated `/student/**` pages redirect to `/login` (`307`) | **PASS** | Verified across all 7 Student routes. |
| Unauthenticated `/api/student/**` routes return `401` | **PASS** | Verified across all 7 API route groups. |
| Invalid Demo Student login rejected (`401`) | **PASS** | Verified live. |
| Valid Demo Student login redirects to `/student/dashboard` (`200`) | **PASS** | Verified live. |
| All 10 Student UI pages render HTTP `200` | **PASS** | Verified live (dashboard, courses, course detail, materials, assessments, instructions, results, result detail, recommendations, profile). |
| Student blocked from `/admin/dashboard` & `/instructor/dashboard` (`307`) | **PASS** | Verified live. |
| Student blocked from `/api/admin/**` & `/api/instructor/**` (`403`) | **PASS** | Verified live. |
| Admin regression (login + `/admin/dashboard` `200`) | **PASS** | Verified live. |
| Instructor regression (login + `/instructor/dashboard` `200`) | **PASS** | Verified live. |
| Suspended student rejected | **PENDING** | Enforced in `requireStudentPage`, `requireStudentApi`, `login`, and `private.is_student()`; requires temporary suspension test. |

## Direct Database / RLS Security Audit

| Test Case | Status | Notes |
| :--- | :--- | :--- |
| Direct Student `SELECT` on `public.questions` blocked | **PASS** | Returned `0 rows` (RLS denied). |
| Student role self-escalation (`role='admin'`) blocked | **PASS** | Returned `42501`. |
| Student self-enrollment insert blocked | **PASS** | Returned `23514` / denied. |

## Courses, Materials, Timed Exam, Grading & Recommendations

| Test Case | Status | Notes |
| :--- | :--- | :--- |
| Enrolled course visible; unenrolled course denied (`403`) | **PASS** | Verified live (`P3-COURSE` vs `P3-OTHER`). |
| Private material signed URL (`60s`) generated for enrolled student | **PASS** | Verified live; cleaned up via Storage API. |
| Published assessment visible; draft assessment hidden (`404`) | **PASS** | Verified live. |
| Instructions RPC returns question count (`2`) without leaking keys | **PASS** | Verified live. |
| Server-authoritative timer start & resume (same attempt ID + `expires_at`) | **PASS** | Verified live. |
| Attempt questions contain zero `correct_option` or `explanation` | **PASS** | Verified live. |
| Answers persist to Postgres across refresh | **PASS** | Verified live (including `is_marked_for_review`). |
| Concurrent duplicate submission (`Promise.all`) idempotent & atomic | **PASS** | Both returned `5/10` (`50%`, `is_passed=true`) with `alreadyFinalized=true` on second. |
| Answer edits rejected after submission (`400`) | **PASS** | Verified live. |
| Correct answers & explanations hidden before release | **PASS** | Verified live (`resultsReleased=false`, all `null`). |
| Instructor releases keys → answers & explanations visible | **PASS** | Verified live (`resultsReleased=true`). |
| Below-50% topic (`Statistics` 0%) flagged with matched PDF material | **PASS** | Verified live. |
| Above-50% topic (`Algebra` 100%) NOT flagged | **PASS** | Verified live. |
| Real server-side timeout expiry auto-finalization | **PENDING** | Enforced in `getAttemptSession`, `save_attempt_answer`, and `start_or_resume_attempt`; requires waiting past a real `expires_at` timestamp. |
