# Student Learning and Performance Analytics Platform (EduAnalytics)

Full-stack academic management, timed MCQ assessment, AI question generation, and deterministic learning analytics platform built with **Next.js (App Router)**, **React**, **JavaScript (JS/JSX only)**, **Tailwind CSS**, **Node.js Route Handlers**, **Supabase (PostgreSQL + Auth + Storage)**, and **local Ollama (`qwen3.5:4b`)**.

> **Current Stage:** Phase 4 — Complete Admin, Instructor, Student, AI Question Generation & Student Performance Intelligence (Local Ollama verified; cloud deployment requires a self-hosted inference endpoint).

## Technology Stack

- **Frontend:** Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`, JavaScript/JSX only
- **Styling:** Tailwind CSS `v4`
- **Backend:** Next.js Route Handlers (`runtime = "nodejs"`)
- **Database, Auth & Storage:** Supabase PostgreSQL `17`, Supabase Auth, private Supabase Storage (`learning-materials`)
- **Document Extraction:** `unpdf` (PDF) and `mammoth` (DOCX); scanned/image-only PDFs rejected explicitly without OCR
- **AI Inference:** Local Ollama (`qwen3.5:4b`) behind a provider-independent server-side wrapper (`src/services/ai-provider.js`)
- **Validation:** Zod `v4`
- **Icons:** Lucide React
- **Utilities:** `clsx`, `tailwind-merge`

## Environment Variables

Copy `.env.example` to `.env.local` and configure:

```env
NEXT_PUBLIC_SUPABASE_URL=your_project_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_publishable_key
# Server-only secret key for Auth Admin API (user invitations & seed scripts)
# NEVER prefix with NEXT_PUBLIC_ and NEVER commit
SUPABASE_SECRET_KEY=your_secret_key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=qwen3.5:4b
```

## Database Migrations

Apply in order via Supabase CLI, MCP, or **Supabase Dashboard → SQL Editor**:

1. `supabase/migrations/20261224221500_create_admin_schema.sql` — `profiles`, `courses`, `course_instructors`, `enrollments`, `audit_logs`.
2. `supabase/migrations/20261224221600_enable_rls_and_policies.sql` — `private.is_admin()`, Admin RLS policies, `anon` revoked.
3. `supabase/migrations/20261224224000_create_instructor_schema.sql` — `materials`, `questions`, `assessments`, `assessment_questions`, triggers.
4. `supabase/migrations/20261224224100_enable_instructor_rls_and_storage.sql` — Instructor RLS policies + private `learning-materials` bucket.
5. `supabase/migrations/20261224225500_create_student_schema_and_rpcs.sql` — `assessments.results_released_at`, `attempts`, `attempt_answers`, `attempt_topic_results`, atomic `SECURITY DEFINER` RPCs.
6. `supabase/migrations/20261224225600_enable_student_rls.sql` — Student RLS policies (no direct `SELECT` on `public.questions`) + enrolled-student Storage read policy.
7. `supabase/migrations/20261225190500_phase4_ai_and_analytics.sql` — `materials` extraction status columns, `ai_generation_batches`, `questions` AI/review metadata, updated `validate_assessment_question()` trigger (requiring `review_status IN ('approved', 'published')`), and `student_recommendations`.

## Authentication & Role-Based Flow

Shared login page: **`/login`**

- Server reads `role` and `status` from authoritative `public.profiles`.
- Redirects:
  - `admin` → `/admin/dashboard`
  - `instructor` → `/instructor/dashboard`
  - `student` → `/student/dashboard`
  - `suspended` / unknown role → `/unauthorized`
- `src/proxy.js` protects `/admin/**`, `/instructor/**`, and `/student/**` pages (API routes are excluded from `proxy.js` so `auth.getUser()` executes once inside each Route Handler).

## Phase 4 AI & Performance Intelligence Architecture

- **AI Question Generation (`/instructor/ai-questions`):**
  - Supports **topic-based** and **uploaded material-based** (PDF/DOCX) MCQ generation via local Ollama (`OLLAMA_BASE_URL` / `OLLAMA_MODEL`).
  - Uses strict Zod schema validation, 1 controlled retry on malformed JSON, deduplication against existing course questions, and per-user rate limiting.
  - All AI-generated questions are saved as **`pending_review`** and **cannot** be attached to assessments until explicitly approved by an assigned Instructor (`approve`, `reject`, `bulk-approve`, `regenerate`).
- **Question Bank (`/instructor/questions`):** Displays source badges (`Manual`, `AI Topic`, `AI Material`) and review status badges (`Pending Review`, `Approved`, `Rejected`, `Published`) with matching filters.
- **Document Extraction (`src/services/document-extractor.js`):** Extracts text from authorized private-storage PDF (`unpdf`) and DOCX (`mammoth`) files, chunks large text safely, persists processing status on `public.materials`, and explicitly rejects scanned PDFs (`<40` chars) and unsupported PPTX files.
- **Instructor Performance Analytics (`/instructor/analytics`):** Real-time class KPIs, pass/fail distribution, performance trends over time, course overview, assessment comparison, topic-wise difficulty table, student rankings, filters (course, assessment, topic, date range, category), and individual student drill-down modal.
- **Deterministic Performance Bands (Never AI-calculated):**
  - **80–100%:** Strong
  - **60–79%:** Good
  - **50–59%:** Needs Improvement
  - **Below 50%:** Weak (always generates a personalized recommendation)
- **Personalized Student Recommendations (`/student/recommendations`):** Persists weak-topic recommendations to `public.student_recommendations` with priority, revision sequence, matched enrolled-course materials, interactive completion status (`pending` / `in_progress` / `completed`), and optional **Generate AI Study Guidance** (`?ai=1`, rate-limited, gracefully degrades when Ollama is offline).
- **AI Health Diagnostic (`GET /api/ai/health`):** Admin-only endpoint verifying Ollama connectivity and configured model availability.

## Deployment Readiness & Self-Hosted Ollama Strategy

> **Important:** `http://127.0.0.1:11434` is only reachable on the developer's local machine. A cloud-hosted Next.js deployment (e.g., Vercel, Railway, Render) **cannot** reach your laptop's localhost Ollama server.

For a production deployment without paid third-party AI APIs:

1. **Provision a self-hosted inference host** (e.g., Linux VPS or container instance with ≥ 8 GB RAM / 4 vCPU for CPU inference, or a small GPU instance such as L4/T4 for fast latency).
2. **Run Ollama with `qwen3.5:4b`** bound to an internal interface (never expose port `11434` publicly without authentication).
3. **Place Ollama behind a private TLS reverse proxy** (Caddy/Nginx with HTTPS + bearer token or private VPC/Tailscale tunnel).
4. **Update server-only environment variables** on the Next.js host: `OLLAMA_BASE_URL=https://your-private-ollama-gateway.example` and `OLLAMA_MODEL=qwen3.5:4b`.
5. **Graceful degradation:** Even when the AI service is offline, authentication, assessments, deterministic grading, analytics, and rule-based weak-topic recommendations continue to operate with clear user-facing messages.

## Demo Accounts & Seed Scripts

```bash
npm run seed:instructor # Creates instructor.demo@example.com
npm run seed:student    # Creates student.demo@example.com
```

Both scripts are idempotent, refuse to run in production without `ALLOW_DEMO_SEED=true`, never overwrite existing accounts with another role, and save generated credentials to git-ignored `.local-demo-credentials.txt`.

## Local Development Commands

```bash
npm run dev              # Start development server
npm run lint             # Run ESLint
npm run build            # Production build
npm run start            # Start production server
npm run test:supabase    # Supabase connectivity test
npm run test:ollama      # Local Ollama connectivity test
node scripts/test-phase4.mjs  # Phase 4 automated unit + live Ollama MCQ test
```

## Security Notes

- JavaScript only; zero `.ts`, `.tsx`, or `tsconfig.json` files in `src/`.
- Zero client-side Ollama calls; all AI requests execute on the server behind authenticated, rate-limited endpoints.
- Students have **no `SELECT` policy** on `public.questions` and `anon` has **0 grants** on application tables.
- Official marks and grading are strictly deterministic in PostgreSQL `SECURITY DEFINER` RPCs; AI never computes or modifies official scores.
- Pre-existing Supabase notices (`public.connection_test`, `public.rls_auto_enable()`, `auth_leaked_password_protection`) are documented in `docs/PHASE4_AUDIT_REPORT.md`.
#   D i g i t - I T  
 #   D i g i t - I T  
 #   D i g i t - I T  
 