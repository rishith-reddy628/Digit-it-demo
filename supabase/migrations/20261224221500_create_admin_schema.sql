-- Phase 1: Core Admin Module Schema
-- Creates profiles, courses, course_instructors, enrollments, and audit_logs
-- along with timestamp triggers, data integrity triggers, and indexes.

-- Private schema for internal RLS helper functions (not exposed via Data API)
CREATE SCHEMA IF NOT EXISTS private;

-- Reusable updated_at trigger function (SECURITY INVOKER)
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 1. profiles
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  email TEXT NOT NULL UNIQUE CHECK (char_length(trim(email)) >= 3),
  role TEXT NOT NULL CHECK (role IN ('admin', 'instructor', 'student')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS profiles_email_lower_idx
  ON public.profiles (lower(email));
CREATE INDEX IF NOT EXISTS profiles_role_idx
  ON public.profiles (role);
CREATE INDEX IF NOT EXISTS profiles_status_idx
  ON public.profiles (status);
CREATE INDEX IF NOT EXISTS profiles_role_status_idx
  ON public.profiles (role, status);
CREATE INDEX IF NOT EXISTS profiles_created_at_idx
  ON public.profiles (created_at DESC);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Prevent role escalation and admin self-suspension through client/Data API calls
CREATE OR REPLACE FUNCTION public.protect_profile_invariants()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  -- Keep email normalized lowercase
  NEW.email = lower(trim(NEW.email));
  NEW.full_name = trim(NEW.full_name);

  IF TG_OP = 'UPDATE' THEN
    -- Block role changes when initiated by an end-user JWT session
    IF NEW.role IS DISTINCT FROM OLD.role AND (SELECT auth.uid()) IS NOT NULL THEN
      RAISE EXCEPTION 'Changing user role is not permitted through this operation.'
        USING ERRCODE = '42501';
    END IF;

    -- Prevent an authenticated user from changing another account into admin
    IF NEW.id = (SELECT auth.uid()) AND NEW.status = 'suspended' THEN
      RAISE EXCEPTION 'You cannot suspend your own account.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_invariants ON public.profiles;
CREATE TRIGGER trg_profiles_invariants
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_invariants();

-- ---------------------------------------------------------------------------
-- 2. courses
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_code TEXT NOT NULL CHECK (char_length(trim(course_code)) >= 2),
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 2),
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'archived')),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS courses_code_upper_idx
  ON public.courses (upper(course_code));
CREATE INDEX IF NOT EXISTS courses_status_idx
  ON public.courses (status);
CREATE INDEX IF NOT EXISTS courses_created_by_idx
  ON public.courses (created_by);
CREATE INDEX IF NOT EXISTS courses_created_at_idx
  ON public.courses (created_at DESC);

CREATE OR REPLACE FUNCTION public.normalize_course_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.course_code = upper(trim(NEW.course_code));
  NEW.title = trim(NEW.title);
  NEW.description = COALESCE(trim(NEW.description), '');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_courses_normalize ON public.courses;
CREATE TRIGGER trg_courses_normalize
  BEFORE INSERT OR UPDATE ON public.courses
  FOR EACH ROW
  EXECUTE FUNCTION public.normalize_course_fields();

DROP TRIGGER IF EXISTS trg_courses_updated_at ON public.courses;
CREATE TRIGGER trg_courses_updated_at
  BEFORE UPDATE ON public.courses
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. course_instructors
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.course_instructors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  instructor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT course_instructors_unique UNIQUE (course_id, instructor_id)
);

CREATE INDEX IF NOT EXISTS course_instructors_course_id_idx
  ON public.course_instructors (course_id);
CREATE INDEX IF NOT EXISTS course_instructors_instructor_id_idx
  ON public.course_instructors (instructor_id);
CREATE INDEX IF NOT EXISTS course_instructors_assigned_by_idx
  ON public.course_instructors (assigned_by);

-- Only active instructors may be newly assigned to a course
CREATE OR REPLACE FUNCTION public.validate_course_instructor()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_role TEXT;
  v_status TEXT;
BEGIN
  SELECT role, status INTO v_role, v_status
  FROM public.profiles
  WHERE id = NEW.instructor_id;

  IF v_role IS NULL OR v_role <> 'instructor' THEN
    RAISE EXCEPTION 'Assigned user must have the instructor role.'
      USING ERRCODE = '23514';
  END IF;

  IF v_status <> 'active' THEN
    RAISE EXCEPTION 'Only active instructors can be assigned to a course.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_course_instructors_validate ON public.course_instructors;
CREATE TRIGGER trg_course_instructors_validate
  BEFORE INSERT ON public.course_instructors
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_course_instructor();

-- ---------------------------------------------------------------------------
-- 4. enrollments
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  enrolled_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'withdrawn')),
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent duplicate active enrollments while allowing re-enrollment after withdrawal
CREATE UNIQUE INDEX IF NOT EXISTS enrollments_active_unique_idx
  ON public.enrollments (course_id, student_id)
  WHERE status = 'active';
CREATE INDEX IF NOT EXISTS enrollments_course_id_idx
  ON public.enrollments (course_id);
CREATE INDEX IF NOT EXISTS enrollments_student_id_idx
  ON public.enrollments (student_id);
CREATE INDEX IF NOT EXISTS enrollments_status_idx
  ON public.enrollments (status);
CREATE INDEX IF NOT EXISTS enrollments_enrolled_by_idx
  ON public.enrollments (enrolled_by);
CREATE INDEX IF NOT EXISTS enrollments_enrolled_at_idx
  ON public.enrollments (enrolled_at DESC);

DROP TRIGGER IF EXISTS trg_enrollments_updated_at ON public.enrollments;
CREATE TRIGGER trg_enrollments_updated_at
  BEFORE UPDATE ON public.enrollments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Only active students may be enrolled into active courses
CREATE OR REPLACE FUNCTION public.validate_enrollment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_student_role TEXT;
  v_student_status TEXT;
  v_course_status TEXT;
BEGIN
  IF NEW.status = 'active' AND (TG_OP = 'INSERT' OR OLD.status <> 'active') THEN
    SELECT role, status INTO v_student_role, v_student_status
    FROM public.profiles
    WHERE id = NEW.student_id;

    IF v_student_role IS NULL OR v_student_role <> 'student' THEN
      RAISE EXCEPTION 'Enrolled user must have the student role.'
        USING ERRCODE = '23514';
    END IF;

    IF v_student_status <> 'active' THEN
      RAISE EXCEPTION 'Only active students can be enrolled.'
        USING ERRCODE = '23514';
    END IF;

    SELECT status INTO v_course_status
    FROM public.courses
    WHERE id = NEW.course_id;

    IF v_course_status IS NULL OR v_course_status <> 'active' THEN
      RAISE EXCEPTION 'Students can only be enrolled into active courses.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enrollments_validate ON public.enrollments;
CREATE TRIGGER trg_enrollments_validate
  BEFORE INSERT OR UPDATE ON public.enrollments
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_enrollment();

-- ---------------------------------------------------------------------------
-- 5. audit_logs (append-only administrative activity history)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (char_length(trim(action)) > 0),
  entity_type TEXT NOT NULL CHECK (char_length(trim(entity_type)) > 0),
  entity_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS audit_logs_actor_id_idx
  ON public.audit_logs (actor_id);
CREATE INDEX IF NOT EXISTS audit_logs_entity_idx
  ON public.audit_logs (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS audit_logs_action_idx
  ON public.audit_logs (action);
CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx
  ON public.audit_logs (created_at DESC);
