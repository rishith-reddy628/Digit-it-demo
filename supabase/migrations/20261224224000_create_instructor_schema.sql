-- Phase 2: Instructor Module Schema
-- Adds private role/assignment helper functions and creates:
--   materials, questions, assessments, assessment_questions
-- Preserves all Phase 1 tables and records untouched.

-- ---------------------------------------------------------------------------
-- Private authorization helper functions (not exposed via Data API)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.is_instructor()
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
      AND p.role = 'instructor'
      AND p.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION private.is_assigned_instructor(p_course_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.course_instructors ci
    JOIN public.profiles p ON p.id = ci.instructor_id
    WHERE ci.course_id = p_course_id
      AND ci.instructor_id = (SELECT auth.uid())
      AND p.role = 'instructor'
      AND p.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION private.is_student_in_instructor_course(p_student_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.enrollments e
    JOIN public.course_instructors ci ON ci.course_id = e.course_id
    JOIN public.profiles p ON p.id = ci.instructor_id
    WHERE e.student_id = p_student_id
      AND ci.instructor_id = (SELECT auth.uid())
      AND p.role = 'instructor'
      AND p.status = 'active'
  );
$$;

-- Safe helper for Storage RLS folder extraction (never throws on malformed UUID)
CREATE OR REPLACE FUNCTION private.is_assigned_instructor_path(p_object_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_folder TEXT;
BEGIN
  v_folder := split_part(p_object_name, '/', 1);
  IF v_folder IS NULL OR v_folder !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN FALSE;
  END IF;
  RETURN private.is_assigned_instructor(v_folder::uuid);
END;
$$;

REVOKE ALL ON FUNCTION private.is_instructor() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_assigned_instructor(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_student_in_instructor_course(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_assigned_instructor_path(TEXT) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION private.is_instructor() TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_assigned_instructor(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_student_in_instructor_course(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_assigned_instructor_path(TEXT) TO authenticated;

-- ---------------------------------------------------------------------------
-- 1. materials
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 2),
  description TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL CHECK (char_length(trim(topic)) >= 2),
  file_name TEXT NOT NULL CHECK (char_length(trim(file_name)) >= 1),
  storage_path TEXT NOT NULL UNIQUE CHECK (char_length(trim(storage_path)) >= 1),
  mime_type TEXT NOT NULL CHECK (
    mime_type IN (
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    )
  ),
  file_size BIGINT NOT NULL CHECK (file_size > 0 AND file_size <= 20971520),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS materials_course_id_idx ON public.materials (course_id);
CREATE INDEX IF NOT EXISTS materials_uploaded_by_idx ON public.materials (uploaded_by);
CREATE INDEX IF NOT EXISTS materials_topic_idx ON public.materials (topic);
CREATE INDEX IF NOT EXISTS materials_created_at_idx ON public.materials (created_at DESC);

DROP TRIGGER IF EXISTS trg_materials_updated_at ON public.materials;
CREATE TRIGGER trg_materials_updated_at
  BEFORE UPDATE ON public.materials
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. questions (Manual MCQ Question Bank)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  topic TEXT NOT NULL CHECK (char_length(trim(topic)) >= 2),
  question_text TEXT NOT NULL CHECK (char_length(trim(question_text)) >= 5),
  option_a TEXT NOT NULL CHECK (char_length(trim(option_a)) >= 1),
  option_b TEXT NOT NULL CHECK (char_length(trim(option_b)) >= 1),
  option_c TEXT NOT NULL CHECK (char_length(trim(option_c)) >= 1),
  option_d TEXT NOT NULL CHECK (char_length(trim(option_d)) >= 1),
  correct_option TEXT NOT NULL CHECK (correct_option IN ('A', 'B', 'C', 'D')),
  explanation TEXT NOT NULL DEFAULT '',
  difficulty TEXT NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS questions_course_id_idx ON public.questions (course_id);
CREATE INDEX IF NOT EXISTS questions_created_by_idx ON public.questions (created_by);
CREATE INDEX IF NOT EXISTS questions_topic_idx ON public.questions (topic);
CREATE INDEX IF NOT EXISTS questions_difficulty_idx ON public.questions (difficulty);
CREATE INDEX IF NOT EXISTS questions_status_idx ON public.questions (status);
CREATE INDEX IF NOT EXISTS questions_created_at_idx ON public.questions (created_at DESC);

DROP TRIGGER IF EXISTS trg_questions_updated_at ON public.questions;
CREATE TRIGGER trg_questions_updated_at
  BEFORE UPDATE ON public.questions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. assessments
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 2),
  description TEXT NOT NULL DEFAULT '',
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0 AND duration_minutes <= 600),
  passing_percentage NUMERIC(5,2) NOT NULL CHECK (passing_percentage >= 0 AND passing_percentage <= 100),
  available_from TIMESTAMPTZ,
  available_until TIMESTAMPTZ,
  max_attempts INTEGER NOT NULL DEFAULT 1 CHECK (max_attempts >= 1 AND max_attempts <= 20),
  total_marks NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (total_marks >= 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT assessments_availability_window_chk CHECK (
    available_until IS NULL OR available_from IS NULL OR available_until > available_from
  )
);

CREATE INDEX IF NOT EXISTS assessments_course_id_idx ON public.assessments (course_id);
CREATE INDEX IF NOT EXISTS assessments_created_by_idx ON public.assessments (created_by);
CREATE INDEX IF NOT EXISTS assessments_status_idx ON public.assessments (status);
CREATE INDEX IF NOT EXISTS assessments_created_at_idx ON public.assessments (created_at DESC);

DROP TRIGGER IF EXISTS trg_assessments_updated_at ON public.assessments;
CREATE TRIGGER trg_assessments_updated_at
  BEFORE UPDATE ON public.assessments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. assessment_questions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.assessment_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id UUID NOT NULL REFERENCES public.assessments(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE RESTRICT,
  question_order INTEGER NOT NULL CHECK (question_order >= 1),
  marks NUMERIC(6,2) NOT NULL CHECK (marks > 0 AND marks <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT assessment_questions_unique_question UNIQUE (assessment_id, question_id),
  CONSTRAINT assessment_questions_unique_order UNIQUE (assessment_id, question_order)
);

CREATE INDEX IF NOT EXISTS assessment_questions_assessment_id_idx
  ON public.assessment_questions (assessment_id);
CREATE INDEX IF NOT EXISTS assessment_questions_question_id_idx
  ON public.assessment_questions (question_id);

-- Enforce same-course integrity and draft-only question mutations
CREATE OR REPLACE FUNCTION public.validate_assessment_question()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_assessment_course UUID;
  v_assessment_status TEXT;
  v_question_course UUID;
  v_question_status TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    SELECT status INTO v_assessment_status
    FROM public.assessments
    WHERE id = OLD.assessment_id;

    IF v_assessment_status IS DISTINCT FROM 'draft' THEN
      RAISE EXCEPTION 'Questions can only be removed from draft assessments.'
        USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;

  SELECT course_id, status INTO v_assessment_course, v_assessment_status
  FROM public.assessments
  WHERE id = NEW.assessment_id;

  IF v_assessment_course IS NULL THEN
    RAISE EXCEPTION 'Assessment not found.' USING ERRCODE = '23503';
  END IF;

  IF v_assessment_status <> 'draft' THEN
    RAISE EXCEPTION 'Questions can only be modified on draft assessments.'
      USING ERRCODE = '23514';
  END IF;

  SELECT course_id, status INTO v_question_course, v_question_status
  FROM public.questions
  WHERE id = NEW.question_id;

  IF v_question_course IS NULL THEN
    RAISE EXCEPTION 'Question not found.' USING ERRCODE = '23503';
  END IF;

  IF v_question_course <> v_assessment_course THEN
    RAISE EXCEPTION 'Question must belong to the same course as the assessment.'
      USING ERRCODE = '23514';
  END IF;

  IF v_question_status <> 'active' THEN
    RAISE EXCEPTION 'Only active questions can be added to an assessment.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assessment_questions_validate ON public.assessment_questions;
CREATE TRIGGER trg_assessment_questions_validate
  BEFORE INSERT OR UPDATE OR DELETE ON public.assessment_questions
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_assessment_question();

-- Keep assessments.total_marks strictly synchronized
CREATE OR REPLACE FUNCTION public.recalculate_assessment_total_marks()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_assessment_id UUID;
BEGIN
  v_assessment_id := COALESCE(NEW.assessment_id, OLD.assessment_id);

  UPDATE public.assessments
  SET total_marks = COALESCE(
    (
      SELECT SUM(aq.marks)
      FROM public.assessment_questions aq
      WHERE aq.assessment_id = v_assessment_id
    ),
    0
  )
  WHERE id = v_assessment_id;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_assessment_questions_recalc ON public.assessment_questions;
CREATE TRIGGER trg_assessment_questions_recalc
  AFTER INSERT OR UPDATE OR DELETE ON public.assessment_questions
  FOR EACH ROW
  EXECUTE FUNCTION public.recalculate_assessment_total_marks();

-- Validate publishing rules and protect published/archived assessment integrity
CREATE OR REPLACE FUNCTION public.validate_assessment_lifecycle()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_question_count INTEGER;
  v_total_marks NUMERIC(8,2);
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status = 'published' THEN
    -- Allow archiving a published assessment, block destructive structural changes
    IF NEW.status NOT IN ('published', 'archived') THEN
      RAISE EXCEPTION 'Published assessments cannot be reverted to draft.'
        USING ERRCODE = '23514';
    END IF;
    IF NEW.course_id IS DISTINCT FROM OLD.course_id
       OR NEW.duration_minutes IS DISTINCT FROM OLD.duration_minutes
       OR NEW.passing_percentage IS DISTINCT FROM OLD.passing_percentage
       OR NEW.max_attempts IS DISTINCT FROM OLD.max_attempts THEN
      RAISE EXCEPTION 'Core settings of a published assessment cannot be modified.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF NEW.status = 'published' AND (TG_OP = 'INSERT' OR OLD.status <> 'published') THEN
    SELECT COUNT(*), COALESCE(SUM(marks), 0)
      INTO v_question_count, v_total_marks
    FROM public.assessment_questions
    WHERE assessment_id = NEW.id;

    IF v_question_count < 1 OR v_total_marks <= 0 THEN
      RAISE EXCEPTION 'Assessment must contain at least one question with total marks greater than zero before publishing.'
        USING ERRCODE = '23514';
    END IF;

    NEW.total_marks = v_total_marks;
    NEW.published_at = COALESCE(NEW.published_at, NOW());
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assessments_lifecycle ON public.assessments;
CREATE TRIGGER trg_assessments_lifecycle
  BEFORE INSERT OR UPDATE ON public.assessments
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_assessment_lifecycle();
