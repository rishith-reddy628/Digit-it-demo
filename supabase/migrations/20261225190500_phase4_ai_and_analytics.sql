-- Phase 4: AI Question Generation, Review Workflow, Material Extraction Status,
-- and Persisted Student Performance Recommendations (Non-destructive additive migration)

-- ---------------------------------------------------------------------------
-- 1. Extend public.materials with document processing status
-- ---------------------------------------------------------------------------
ALTER TABLE public.materials
  ADD COLUMN IF NOT EXISTS processing_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (processing_status IN ('pending', 'extracted', 'unsupported_scanned', 'unsupported_type', 'failed')),
  ADD COLUMN IF NOT EXISTS extracted_text_length INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS processing_error TEXT,
  ADD COLUMN IF NOT EXISTS processed_at TIMESTAMPTZ;

-- ---------------------------------------------------------------------------
-- 2. public.ai_generation_batches
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_generation_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  material_id UUID REFERENCES public.materials(id) ON DELETE SET NULL,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  mode TEXT NOT NULL CHECK (mode IN ('topic', 'material')),
  subject TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL CHECK (char_length(trim(topic)) >= 2),
  subtopic TEXT NOT NULL DEFAULT '',
  difficulty TEXT NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
  question_type TEXT NOT NULL DEFAULT 'mcq' CHECK (question_type IN ('mcq')),
  requested_count INTEGER NOT NULL CHECK (requested_count >= 1 AND requested_count <= 20),
  generated_count INTEGER NOT NULL DEFAULT 0 CHECK (generated_count >= 0),
  provider TEXT NOT NULL DEFAULT 'ollama',
  model TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'completed', 'partial', 'failed')),
  error_message TEXT,
  duration_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ai_batches_course_id_idx ON public.ai_generation_batches (course_id);
CREATE INDEX IF NOT EXISTS ai_batches_created_by_idx ON public.ai_generation_batches (created_by);
CREATE INDEX IF NOT EXISTS ai_batches_material_id_idx ON public.ai_generation_batches (material_id);
CREATE INDEX IF NOT EXISTS ai_batches_status_idx ON public.ai_generation_batches (status);
CREATE INDEX IF NOT EXISTS ai_batches_created_at_idx ON public.ai_generation_batches (created_at DESC);

DROP TRIGGER IF EXISTS trg_ai_batches_updated_at ON public.ai_generation_batches;
CREATE TRIGGER trg_ai_batches_updated_at
  BEFORE UPDATE ON public.ai_generation_batches
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Extend public.questions with AI source & review workflow metadata
--    Existing manual questions remain valid with source_type='manual', review_status='approved'
-- ---------------------------------------------------------------------------
ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS subtopic TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS source_type TEXT NOT NULL DEFAULT 'manual'
    CHECK (source_type IN ('manual', 'ai_topic', 'ai_material')),
  ADD COLUMN IF NOT EXISTS generation_batch_id UUID REFERENCES public.ai_generation_batches(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_material_id UUID REFERENCES public.materials(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'approved'
    CHECK (review_status IN ('ai_generated', 'pending_review', 'approved', 'rejected', 'published')),
  ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

CREATE INDEX IF NOT EXISTS questions_review_status_idx ON public.questions (review_status);
CREATE INDEX IF NOT EXISTS questions_source_type_idx ON public.questions (source_type);
CREATE INDEX IF NOT EXISTS questions_generation_batch_idx ON public.questions (generation_batch_id);
CREATE INDEX IF NOT EXISTS questions_source_material_idx ON public.questions (source_material_id);

-- Enforce that only active AND approved/published questions can be added to assessments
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
  v_review_status TEXT;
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

  SELECT course_id, status, review_status
    INTO v_question_course, v_question_status, v_review_status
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

  IF v_review_status NOT IN ('approved', 'published') THEN
    RAISE EXCEPTION 'Only approved questions can be added to an assessment.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. public.student_recommendations (persisted weak-topic guidance + status)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.student_recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  topic TEXT NOT NULL CHECK (char_length(trim(topic)) >= 1),
  accuracy_percentage NUMERIC(5,2) NOT NULL CHECK (accuracy_percentage >= 0 AND accuracy_percentage <= 100),
  performance_category TEXT NOT NULL CHECK (performance_category IN ('weak', 'needs_improvement', 'good', 'strong')),
  priority TEXT NOT NULL DEFAULT 'high' CHECK (priority IN ('high', 'medium', 'low')),
  reason TEXT NOT NULL,
  suggested_activity TEXT NOT NULL,
  revision_sequence JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommended_material_ids UUID[] NOT NULL DEFAULT ARRAY[]::uuid[],
  ai_guidance TEXT,
  ai_provider TEXT NOT NULL DEFAULT 'deterministic-rule-engine-v1',
  ai_model TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT student_recommendations_unique UNIQUE (student_id, course_id, topic)
);

CREATE INDEX IF NOT EXISTS student_recs_student_id_idx ON public.student_recommendations (student_id);
CREATE INDEX IF NOT EXISTS student_recs_course_id_idx ON public.student_recommendations (course_id);
CREATE INDEX IF NOT EXISTS student_recs_status_idx ON public.student_recommendations (status);
CREATE INDEX IF NOT EXISTS student_recs_priority_idx ON public.student_recommendations (priority);

DROP TRIGGER IF EXISTS trg_student_recs_updated_at ON public.student_recommendations;
CREATE TRIGGER trg_student_recs_updated_at
  BEFORE UPDATE ON public.student_recommendations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. RLS & least-privilege grants
-- ---------------------------------------------------------------------------
REVOKE ALL ON public.ai_generation_batches FROM anon;
REVOKE ALL ON public.student_recommendations FROM anon;

REVOKE ALL ON public.ai_generation_batches FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON public.ai_generation_batches TO authenticated;

REVOKE ALL ON public.student_recommendations FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON public.student_recommendations TO authenticated;

ALTER TABLE public.ai_generation_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_recommendations ENABLE ROW LEVEL SECURITY;

-- ai_generation_batches policies
DROP POLICY IF EXISTS ai_batches_admin_all ON public.ai_generation_batches;
CREATE POLICY ai_batches_admin_all
  ON public.ai_generation_batches
  FOR ALL
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

DROP POLICY IF EXISTS ai_batches_instructor_select ON public.ai_generation_batches;
CREATE POLICY ai_batches_instructor_select
  ON public.ai_generation_batches
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_assigned_instructor(course_id)));

DROP POLICY IF EXISTS ai_batches_instructor_insert ON public.ai_generation_batches;
CREATE POLICY ai_batches_instructor_insert
  ON public.ai_generation_batches
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_assigned_instructor(course_id))
    AND created_by = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS ai_batches_instructor_update ON public.ai_generation_batches;
CREATE POLICY ai_batches_instructor_update
  ON public.ai_generation_batches
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_assigned_instructor(course_id)))
  WITH CHECK ((SELECT private.is_assigned_instructor(course_id)));

-- student_recommendations policies
DROP POLICY IF EXISTS student_recs_admin_select ON public.student_recommendations;
CREATE POLICY student_recs_admin_select
  ON public.student_recommendations
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS student_recs_instructor_select ON public.student_recommendations;
CREATE POLICY student_recs_instructor_select
  ON public.student_recommendations
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_assigned_instructor(course_id)));

DROP POLICY IF EXISTS student_recs_student_select ON public.student_recommendations;
CREATE POLICY student_recs_student_select
  ON public.student_recommendations
  FOR SELECT
  TO authenticated
  USING (
    student_id = (SELECT auth.uid())
    AND (SELECT private.is_student())
  );

DROP POLICY IF EXISTS student_recs_student_insert ON public.student_recommendations;
CREATE POLICY student_recs_student_insert
  ON public.student_recommendations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    student_id = (SELECT auth.uid())
    AND (SELECT private.is_student())
    AND (SELECT private.is_enrolled_student(course_id))
  );

DROP POLICY IF EXISTS student_recs_student_update ON public.student_recommendations;
CREATE POLICY student_recs_student_update
  ON public.student_recommendations
  FOR UPDATE
  TO authenticated
  USING (
    student_id = (SELECT auth.uid())
    AND (SELECT private.is_student())
  )
  WITH CHECK (
    student_id = (SELECT auth.uid())
    AND (SELECT private.is_student())
  );
