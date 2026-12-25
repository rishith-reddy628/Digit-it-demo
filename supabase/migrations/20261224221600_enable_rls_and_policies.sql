-- Phase 1: Row Level Security (RLS), Grants, and Authorization Helper
-- Enables RLS on all Phase 1 tables and grants least-privilege access.

-- ---------------------------------------------------------------------------
-- Internal helper: private.is_admin()
-- Placed in private schema so it is NOT exposed via PostgREST /rest/v1/rpc/.
-- Checks that the calling authenticated user has role='admin' and status='active'.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.role = 'admin'
      AND p.status = 'active'
  );
$$;

REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated;

-- ---------------------------------------------------------------------------
-- Revoke all anon access on application tables
-- ---------------------------------------------------------------------------
REVOKE ALL ON public.profiles FROM anon;
REVOKE ALL ON public.courses FROM anon;
REVOKE ALL ON public.course_instructors FROM anon;
REVOKE ALL ON public.enrollments FROM anon;
REVOKE ALL ON public.audit_logs FROM anon;

-- Least-privilege authenticated grants (row access is enforced by RLS below)
REVOKE ALL ON public.profiles FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;

REVOKE ALL ON public.courses FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.courses TO authenticated;

REVOKE ALL ON public.course_instructors FROM authenticated;
GRANT SELECT, INSERT, DELETE ON public.course_instructors TO authenticated;

REVOKE ALL ON public.enrollments FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON public.enrollments TO authenticated;

REVOKE ALL ON public.audit_logs FROM authenticated;
GRANT SELECT, INSERT ON public.audit_logs TO authenticated;

-- ---------------------------------------------------------------------------
-- Enable RLS on all application tables
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_instructors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- RLS Policies: public.profiles
-- ---------------------------------------------------------------------------
-- Authenticated users may read their own profile (used for role/status checks)
DROP POLICY IF EXISTS profiles_self_select ON public.profiles;
CREATE POLICY profiles_self_select
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = id);

-- Active admins may read all profiles
DROP POLICY IF EXISTS profiles_admin_select ON public.profiles;
CREATE POLICY profiles_admin_select
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

-- Active admins may create instructor or student profiles only (never admin via Data API)
DROP POLICY IF EXISTS profiles_admin_insert ON public.profiles;
CREATE POLICY profiles_admin_insert
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_admin())
    AND role IN ('instructor', 'student')
  );

-- Active admins may update profile details/status.
-- Trigger trg_profiles_invariants blocks role changes and self-suspension.
DROP POLICY IF EXISTS profiles_admin_update ON public.profiles;
CREATE POLICY profiles_admin_update
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- ---------------------------------------------------------------------------
-- RLS Policies: public.courses
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS courses_admin_select ON public.courses;
CREATE POLICY courses_admin_select
  ON public.courses
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS courses_admin_insert ON public.courses;
CREATE POLICY courses_admin_insert
  ON public.courses
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));

DROP POLICY IF EXISTS courses_admin_update ON public.courses;
CREATE POLICY courses_admin_update
  ON public.courses
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

DROP POLICY IF EXISTS courses_admin_delete ON public.courses;
CREATE POLICY courses_admin_delete
  ON public.courses
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- ---------------------------------------------------------------------------
-- RLS Policies: public.course_instructors
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS course_instructors_admin_select ON public.course_instructors;
CREATE POLICY course_instructors_admin_select
  ON public.course_instructors
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS course_instructors_admin_insert ON public.course_instructors;
CREATE POLICY course_instructors_admin_insert
  ON public.course_instructors
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));

DROP POLICY IF EXISTS course_instructors_admin_delete ON public.course_instructors;
CREATE POLICY course_instructors_admin_delete
  ON public.course_instructors
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

-- ---------------------------------------------------------------------------
-- RLS Policies: public.enrollments
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS enrollments_admin_select ON public.enrollments;
CREATE POLICY enrollments_admin_select
  ON public.enrollments
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS enrollments_admin_insert ON public.enrollments;
CREATE POLICY enrollments_admin_insert
  ON public.enrollments
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));

DROP POLICY IF EXISTS enrollments_admin_update ON public.enrollments;
CREATE POLICY enrollments_admin_update
  ON public.enrollments
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- ---------------------------------------------------------------------------
-- RLS Policies: public.audit_logs (append-only)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS audit_logs_admin_select ON public.audit_logs;
CREATE POLICY audit_logs_admin_select
  ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS audit_logs_admin_insert ON public.audit_logs;
CREATE POLICY audit_logs_admin_insert
  ON public.audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_admin())
    AND actor_id = (SELECT auth.uid())
  );
