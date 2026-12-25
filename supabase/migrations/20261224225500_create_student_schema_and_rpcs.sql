-- Phase 3: Student Module Schema & Atomic Timed Assessment Engine RPCs
-- Adds results release metadata to assessments and creates:
--   attempts, attempt_answers, attempt_topic_results
-- Adds strictly scoped private helpers and atomic SECURITY DEFINER RPCs.

-- ---------------------------------------------------------------------------
-- 1. Extend assessments with result release configuration
-- ---------------------------------------------------------------------------
ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS results_released_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS results_released_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- ---------------------------------------------------------------------------
-- 2. Private student authorization helpers (not exposed via Data API)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.is_student()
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
      AND p.role = 'student'
      AND p.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION private.is_enrolled_student(p_course_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.enrollments e
    JOIN public.profiles p ON p.id = e.student_id
    JOIN public.courses c ON c.id = e.course_id
    WHERE e.course_id = p_course_id
      AND e.student_id = (SELECT auth.uid())
      AND e.status = 'active'
      AND p.role = 'student'
      AND p.status = 'active'
      AND c.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION private.is_enrolled_student_path(p_object_name TEXT)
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
  RETURN private.is_enrolled_student(v_folder::uuid);
END;
$$;

CREATE OR REPLACE FUNCTION private.is_instructor_in_student_course(p_instructor_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.course_instructors ci
    JOIN public.enrollments e ON e.course_id = ci.course_id
    JOIN public.profiles s ON s.id = e.student_id
    WHERE ci.instructor_id = p_instructor_id
      AND e.student_id = (SELECT auth.uid())
      AND e.status = 'active'
      AND s.role = 'student'
      AND s.status = 'active'
  );
$$;

REVOKE ALL ON FUNCTION private.is_student() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_enrolled_student(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_enrolled_student_path(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_instructor_in_student_course(UUID) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION private.is_student() TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_enrolled_student(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_enrolled_student_path(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_instructor_in_student_course(UUID) TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. public.attempts
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id UUID NOT NULL REFERENCES public.assessments(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL CHECK (attempt_number >= 1),
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'timed_out')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  submitted_at TIMESTAMPTZ,
  obtained_marks NUMERIC(8,2) CHECK (obtained_marks IS NULL OR obtained_marks >= 0),
  total_marks NUMERIC(8,2) CHECK (total_marks IS NULL OR total_marks >= 0),
  percentage NUMERIC(5,2) CHECK (percentage IS NULL OR (percentage >= 0 AND percentage <= 100)),
  is_passed BOOLEAN,
  results_generated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT attempts_unique_number UNIQUE (assessment_id, student_id, attempt_number),
  CONSTRAINT attempts_window_chk CHECK (expires_at > started_at)
);

CREATE OR REPLACE FUNCTION private.has_student_attempt_for_assessment(p_assessment_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.attempts a
    WHERE a.assessment_id = p_assessment_id
      AND a.student_id = (SELECT auth.uid())
  );
$$;

REVOKE ALL ON FUNCTION private.has_student_attempt_for_assessment(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.has_student_attempt_for_assessment(UUID) TO authenticated;

-- At most one in-progress attempt per student per assessment
CREATE UNIQUE INDEX IF NOT EXISTS attempts_one_active_idx
  ON public.attempts (assessment_id, student_id)
  WHERE status = 'in_progress';

CREATE INDEX IF NOT EXISTS attempts_student_id_idx ON public.attempts (student_id);
CREATE INDEX IF NOT EXISTS attempts_assessment_id_idx ON public.attempts (assessment_id);
CREATE INDEX IF NOT EXISTS attempts_status_idx ON public.attempts (status);
CREATE INDEX IF NOT EXISTS attempts_submitted_at_idx ON public.attempts (submitted_at DESC);

DROP TRIGGER IF EXISTS trg_attempts_updated_at ON public.attempts;
CREATE TRIGGER trg_attempts_updated_at
  BEFORE UPDATE ON public.attempts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. public.attempt_answers
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.attempt_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES public.attempts(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE RESTRICT,
  selected_option TEXT CHECK (selected_option IS NULL OR selected_option IN ('A', 'B', 'C', 'D')),
  is_marked_for_review BOOLEAN NOT NULL DEFAULT FALSE,
  saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT attempt_answers_unique UNIQUE (attempt_id, question_id)
);

CREATE INDEX IF NOT EXISTS attempt_answers_attempt_id_idx
  ON public.attempt_answers (attempt_id);
CREATE INDEX IF NOT EXISTS attempt_answers_question_id_idx
  ON public.attempt_answers (question_id);

-- ---------------------------------------------------------------------------
-- 5. public.attempt_topic_results (derived during atomic server-side grading)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.attempt_topic_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES public.attempts(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  questions_total INTEGER NOT NULL CHECK (questions_total >= 0),
  questions_attempted INTEGER NOT NULL CHECK (questions_attempted >= 0),
  correct_count INTEGER NOT NULL CHECK (correct_count >= 0),
  incorrect_count INTEGER NOT NULL CHECK (incorrect_count >= 0),
  obtained_marks NUMERIC(8,2) NOT NULL CHECK (obtained_marks >= 0),
  total_marks NUMERIC(8,2) NOT NULL CHECK (total_marks >= 0),
  percentage NUMERIC(5,2) NOT NULL CHECK (percentage >= 0 AND percentage <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT attempt_topic_results_unique UNIQUE (attempt_id, topic)
);

CREATE INDEX IF NOT EXISTS attempt_topic_results_student_idx
  ON public.attempt_topic_results (student_id);
CREATE INDEX IF NOT EXISTS attempt_topic_results_course_idx
  ON public.attempt_topic_results (course_id);
CREATE INDEX IF NOT EXISTS attempt_topic_results_attempt_idx
  ON public.attempt_topic_results (attempt_id);

-- ---------------------------------------------------------------------------
-- 6. Atomic Grading Helper (private schema — never callable directly by clients)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.finalize_attempt_locked(
  p_attempt_id UUID,
  p_force_timeout BOOLEAN DEFAULT FALSE
)
RETURNS public.attempts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_attempt public.attempts;
  v_assessment public.assessments;
  v_total_marks NUMERIC(8,2) := 0;
  v_obtained_marks NUMERIC(8,2) := 0;
  v_percentage NUMERIC(5,2) := 0;
  v_is_passed BOOLEAN := FALSE;
  v_final_status TEXT;
BEGIN
  -- Lock the attempt row to prevent concurrent double-submission / double-grading
  SELECT * INTO v_attempt
  FROM public.attempts
  WHERE id = p_attempt_id
  FOR UPDATE;

  IF v_attempt.id IS NULL THEN
    RAISE EXCEPTION 'Attempt not found.' USING ERRCODE = 'P0002';
  END IF;

  -- Idempotent return if already finalized
  IF v_attempt.status IN ('submitted', 'timed_out') THEN
    RETURN v_attempt;
  END IF;

  SELECT * INTO v_assessment
  FROM public.assessments
  WHERE id = v_attempt.assessment_id;

  v_final_status := CASE
    WHEN p_force_timeout OR NOW() > v_attempt.expires_at THEN 'timed_out'
    ELSE 'submitted'
  END;

  -- Calculate exact marks from authoritative questions table
  SELECT
    COALESCE(SUM(aq.marks), 0),
    COALESCE(
      SUM(
        CASE
          WHEN aa.selected_option IS NOT NULL
               AND aa.selected_option = q.correct_option
          THEN aq.marks
          ELSE 0
        END
      ),
      0
    )
  INTO v_total_marks, v_obtained_marks
  FROM public.assessment_questions aq
  JOIN public.questions q ON q.id = aq.question_id
  LEFT JOIN public.attempt_answers aa
    ON aa.attempt_id = v_attempt.id
   AND aa.question_id = aq.question_id
  WHERE aq.assessment_id = v_attempt.assessment_id;

  IF v_total_marks > 0 THEN
    v_percentage := ROUND((v_obtained_marks / v_total_marks) * 100.0, 2);
  ELSE
    v_percentage := 0;
  END IF;

  v_is_passed := (v_percentage >= COALESCE(v_assessment.passing_percentage, 0));

  -- Replace topic results cleanly (safe inside row lock)
  DELETE FROM public.attempt_topic_results WHERE attempt_id = v_attempt.id;

  INSERT INTO public.attempt_topic_results (
    attempt_id,
    course_id,
    student_id,
    topic,
    questions_total,
    questions_attempted,
    correct_count,
    incorrect_count,
    obtained_marks,
    total_marks,
    percentage
  )
  SELECT
    v_attempt.id,
    v_assessment.course_id,
    v_attempt.student_id,
    q.topic,
    COUNT(*)::integer AS questions_total,
    COUNT(*) FILTER (WHERE aa.selected_option IS NOT NULL)::integer AS questions_attempted,
    COUNT(*) FILTER (WHERE aa.selected_option IS NOT NULL AND aa.selected_option = q.correct_option)::integer AS correct_count,
    COUNT(*) FILTER (WHERE aa.selected_option IS NULL OR aa.selected_option <> q.correct_option)::integer AS incorrect_count,
    COALESCE(SUM(CASE WHEN aa.selected_option IS NOT NULL AND aa.selected_option = q.correct_option THEN aq.marks ELSE 0 END), 0) AS obtained_marks,
    COALESCE(SUM(aq.marks), 0) AS total_marks,
    CASE
      WHEN COALESCE(SUM(aq.marks), 0) > 0
      THEN ROUND(
        (
          COALESCE(SUM(CASE WHEN aa.selected_option IS NOT NULL AND aa.selected_option = q.correct_option THEN aq.marks ELSE 0 END), 0)
          / SUM(aq.marks)
        ) * 100.0,
        2
      )
      ELSE 0
    END AS percentage
  FROM public.assessment_questions aq
  JOIN public.questions q ON q.id = aq.question_id
  LEFT JOIN public.attempt_answers aa
    ON aa.attempt_id = v_attempt.id
   AND aa.question_id = aq.question_id
  WHERE aq.assessment_id = v_attempt.assessment_id
  GROUP BY q.topic;

  UPDATE public.attempts
  SET
    status = v_final_status,
    submitted_at = NOW(),
    obtained_marks = v_obtained_marks,
    total_marks = v_total_marks,
    percentage = v_percentage,
    is_passed = v_is_passed,
    results_generated_at = NOW(),
    updated_at = NOW()
  WHERE id = v_attempt.id
  RETURNING * INTO v_attempt;

  RETURN v_attempt;
END;
$$;

REVOKE ALL ON FUNCTION private.finalize_attempt_locked(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7. Student RPC: start_or_resume_attempt(p_assessment_id)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.start_or_resume_attempt(p_assessment_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_assessment public.assessments;
  v_existing public.attempts;
  v_attempt_count INTEGER := 0;
  v_expires_at TIMESTAMPTZ;
  v_new public.attempts;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF NOT private.is_student() THEN
    RAISE EXCEPTION 'Active student privileges required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_assessment
  FROM public.assessments
  WHERE id = p_assessment_id;

  IF v_assessment.id IS NULL THEN
    RAISE EXCEPTION 'Assessment not found.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT private.is_enrolled_student(v_assessment.course_id) THEN
    RAISE EXCEPTION 'You are not actively enrolled in this course.' USING ERRCODE = '42501';
  END IF;

  IF v_assessment.status <> 'published' THEN
    RAISE EXCEPTION 'This assessment is not currently published.' USING ERRCODE = '23514';
  END IF;

  -- Check for existing in-progress attempt first (serialize per user+assessment)
  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text || ':' || p_assessment_id::text));

  SELECT * INTO v_existing
  FROM public.attempts
  WHERE assessment_id = p_assessment_id
    AND student_id = v_user_id
    AND status = 'in_progress'
  LIMIT 1;

  IF v_existing.id IS NOT NULL THEN
    -- If expired, finalize it now using saved answers
    IF NOW() > v_existing.expires_at THEN
      PERFORM private.finalize_attempt_locked(v_existing.id, TRUE);
    ELSE
      RETURN jsonb_build_object(
        'attempt', to_jsonb(v_existing),
        'resumed', TRUE
      );
    END IF;
  END IF;

  -- Check availability window for starting a NEW attempt
  IF v_assessment.available_from IS NOT NULL AND NOW() < v_assessment.available_from THEN
    RAISE EXCEPTION 'This assessment is not open yet.' USING ERRCODE = '23514';
  END IF;

  IF v_assessment.available_until IS NOT NULL AND NOW() > v_assessment.available_until THEN
    RAISE EXCEPTION 'This assessment availability window has closed.' USING ERRCODE = '23514';
  END IF;

  -- Enforce max_attempts
  SELECT COUNT(*)::integer INTO v_attempt_count
  FROM public.attempts
  WHERE assessment_id = p_assessment_id
    AND student_id = v_user_id;

  IF v_attempt_count >= v_assessment.max_attempts THEN
    RAISE EXCEPTION 'Maximum permitted attempts reached for this assessment.' USING ERRCODE = '23514';
  END IF;

  -- Server-authoritative expiry timestamp
  v_expires_at := NOW() + make_interval(mins => v_assessment.duration_minutes);
  IF v_assessment.available_until IS NOT NULL AND v_assessment.available_until < v_expires_at THEN
    v_expires_at := v_assessment.available_until;
  END IF;

  IF v_expires_at <= NOW() THEN
    RAISE EXCEPTION 'This assessment availability window has closed.' USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.attempts (
    assessment_id,
    student_id,
    attempt_number,
    status,
    started_at,
    expires_at,
    total_marks
  )
  VALUES (
    p_assessment_id,
    v_user_id,
    v_attempt_count + 1,
    'in_progress',
    NOW(),
    v_expires_at,
    v_assessment.total_marks
  )
  RETURNING * INTO v_new;

  RETURN jsonb_build_object(
    'attempt', to_jsonb(v_new),
    'resumed', FALSE
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 8. Student RPC: get_attempt_questions(p_attempt_id)
-- NEVER returns correct_option or explanation.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_attempt_questions(p_attempt_id UUID)
RETURNS TABLE (
  question_id UUID,
  question_order INTEGER,
  marks NUMERIC,
  topic TEXT,
  question_text TEXT,
  option_a TEXT,
  option_b TEXT,
  option_c TEXT,
  option_d TEXT,
  selected_option TEXT,
  is_marked_for_review BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_attempt public.attempts;
BEGIN
  IF v_user_id IS NULL OR NOT private.is_student() THEN
    RAISE EXCEPTION 'Active student privileges required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_attempt
  FROM public.attempts
  WHERE id = p_attempt_id
    AND student_id = v_user_id;

  IF v_attempt.id IS NULL THEN
    RAISE EXCEPTION 'Attempt not found or access denied.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    q.id AS question_id,
    aq.question_order,
    aq.marks,
    q.topic,
    q.question_text,
    q.option_a,
    q.option_b,
    q.option_c,
    q.option_d,
    aa.selected_option,
    COALESCE(aa.is_marked_for_review, FALSE) AS is_marked_for_review
  FROM public.assessment_questions aq
  JOIN public.questions q ON q.id = aq.question_id
  LEFT JOIN public.attempt_answers aa
    ON aa.attempt_id = v_attempt.id
   AND aa.question_id = aq.question_id
  WHERE aq.assessment_id = v_attempt.assessment_id
  ORDER BY aq.question_order ASC;
END;
$$;

-- ---------------------------------------------------------------------------
-- 9. Student RPC: save_attempt_answer(...)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.save_attempt_answer(
  p_attempt_id UUID,
  p_question_id UUID,
  p_selected_option TEXT DEFAULT NULL,
  p_is_marked_for_review BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_attempt public.attempts;
  v_valid_question BOOLEAN;
  v_saved public.attempt_answers;
BEGIN
  IF v_user_id IS NULL OR NOT private.is_student() THEN
    RAISE EXCEPTION 'Active student privileges required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_attempt
  FROM public.attempts
  WHERE id = p_attempt_id
    AND student_id = v_user_id
  FOR UPDATE;

  IF v_attempt.id IS NULL THEN
    RAISE EXCEPTION 'Attempt not found or access denied.' USING ERRCODE = '42501';
  END IF;

  IF v_attempt.status <> 'in_progress' THEN
    RAISE EXCEPTION 'This attempt has already been finalized.' USING ERRCODE = '23514';
  END IF;

  IF NOW() > v_attempt.expires_at THEN
    PERFORM private.finalize_attempt_locked(v_attempt.id, TRUE);
    RAISE EXCEPTION 'Time has expired. Your attempt has been finalized.' USING ERRCODE = '23514';
  END IF;

  IF p_selected_option IS NOT NULL AND p_selected_option NOT IN ('A', 'B', 'C', 'D') THEN
    RAISE EXCEPTION 'Invalid answer option.' USING ERRCODE = '22P02';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.assessment_questions aq
    WHERE aq.assessment_id = v_attempt.assessment_id
      AND aq.question_id = p_question_id
  ) INTO v_valid_question;

  IF NOT v_valid_question THEN
    RAISE EXCEPTION 'Question does not belong to this assessment.' USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.attempt_answers (
    attempt_id,
    question_id,
    selected_option,
    is_marked_for_review,
    saved_at
  )
  VALUES (
    p_attempt_id,
    p_question_id,
    p_selected_option,
    COALESCE(p_is_marked_for_review, FALSE),
    NOW()
  )
  ON CONFLICT (attempt_id, question_id) DO UPDATE
  SET
    selected_option = EXCLUDED.selected_option,
    is_marked_for_review = EXCLUDED.is_marked_for_review,
    saved_at = NOW()
  RETURNING * INTO v_saved;

  RETURN to_jsonb(v_saved);
END;
$$;

-- ---------------------------------------------------------------------------
-- 10. Student RPC: submit_attempt(p_attempt_id) — Atomic & Idempotent
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_attempt(p_attempt_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_owner UUID;
  v_was_finalized BOOLEAN;
  v_result public.attempts;
BEGIN
  IF v_user_id IS NULL OR NOT private.is_student() THEN
    RAISE EXCEPTION 'Active student privileges required.' USING ERRCODE = '42501';
  END IF;

  SELECT student_id, (status IN ('submitted', 'timed_out'))
    INTO v_owner, v_was_finalized
  FROM public.attempts
  WHERE id = p_attempt_id;

  IF v_owner IS NULL OR v_owner <> v_user_id THEN
    RAISE EXCEPTION 'Attempt not found or access denied.' USING ERRCODE = '42501';
  END IF;

  v_result := private.finalize_attempt_locked(p_attempt_id, FALSE);

  RETURN jsonb_build_object(
    'attempt', to_jsonb(v_result),
    'alreadyFinalized', v_was_finalized
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 11. Student RPC: get_attempt_review(p_attempt_id)
-- Exposes correct_option & explanation ONLY when results_released_at IS NOT NULL
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_attempt_review(p_attempt_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_attempt public.attempts;
  v_assessment public.assessments;
  v_released BOOLEAN;
  v_items JSONB;
BEGIN
  IF v_user_id IS NULL OR NOT private.is_student() THEN
    RAISE EXCEPTION 'Active student privileges required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_attempt
  FROM public.attempts
  WHERE id = p_attempt_id
    AND student_id = v_user_id;

  IF v_attempt.id IS NULL THEN
    RAISE EXCEPTION 'Attempt not found or access denied.' USING ERRCODE = '42501';
  END IF;

  IF v_attempt.status = 'in_progress' THEN
    RAISE EXCEPTION 'Cannot review an attempt that is still in progress.' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO v_assessment
  FROM public.assessments
  WHERE id = v_attempt.assessment_id;

  v_released := (v_assessment.results_released_at IS NOT NULL);

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'question_id', q.id,
        'question_order', aq.question_order,
        'topic', q.topic,
        'difficulty', q.difficulty,
        'marks', aq.marks,
        'question_text', q.question_text,
        'option_a', q.option_a,
        'option_b', q.option_b,
        'option_c', q.option_c,
        'option_d', q.option_d,
        'selected_option', aa.selected_option,
        'correct_option', CASE WHEN v_released THEN q.correct_option ELSE NULL END,
        'explanation', CASE WHEN v_released THEN q.explanation ELSE NULL END,
        'is_correct', CASE
          WHEN v_released THEN (aa.selected_option IS NOT NULL AND aa.selected_option = q.correct_option)
          ELSE NULL
        END
      ) ORDER BY aq.question_order ASC
    ),
    '[]'::jsonb
  ) INTO v_items
  FROM public.assessment_questions aq
  JOIN public.questions q ON q.id = aq.question_id
  LEFT JOIN public.attempt_answers aa
    ON aa.attempt_id = v_attempt.id
   AND aa.question_id = aq.question_id
  WHERE aq.assessment_id = v_attempt.assessment_id;

  RETURN jsonb_build_object(
    'resultsReleased', v_released,
    'resultsReleasedAt', v_assessment.results_released_at,
    'questions', v_items
  );
END;
$$;

-- Restrict RPC execution strictly to authenticated users (revoked from PUBLIC/anon)
REVOKE ALL ON FUNCTION public.start_or_resume_attempt(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_attempt_questions(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_attempt_answer(UUID, UUID, TEXT, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_attempt(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_attempt_review(UUID) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.start_or_resume_attempt(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_attempt_questions(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_attempt_answer(UUID, UUID, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_attempt(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_attempt_review(UUID) TO authenticated;

-- ---------------------------------------------------------------------------
-- 12. Safe question count RPC for instructions page (zero answer leakage)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_student_assessment_question_count(p_assessment_id UUID)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN private.is_student() AND EXISTS (
      SELECT 1 FROM public.assessments a
      WHERE a.id = p_assessment_id
        AND (
          (a.status = 'published' AND private.is_enrolled_student(a.course_id))
          OR private.has_student_attempt_for_assessment(a.id)
        )
    )
    THEN (SELECT COUNT(*)::integer FROM public.assessment_questions aq WHERE aq.assessment_id = p_assessment_id)
    ELSE 0
  END;
$$;

REVOKE ALL ON FUNCTION public.get_student_assessment_question_count(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_student_assessment_question_count(UUID) TO authenticated;
