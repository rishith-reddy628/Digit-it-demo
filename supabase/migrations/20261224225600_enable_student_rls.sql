-- Phase 3: Student Row Level Security (RLS), Grants, and Storage Read Policy
-- Preserves all Admin and Instructor policies.
-- IMPORTANT: Students have NO SELECT policy on public.questions (answer keys remain strictly hidden).

-- ---------------------------------------------------------------------------
-- Revoke anon privileges and grant least-privilege authenticated access
-- ---------------------------------------------------------------------------
REVOKE ALL ON public.attempts FROM anon;
REVOKE ALL ON public.attempt_answers FROM anon;
REVOKE ALL ON public.attempt_topic_results FROM anon;

-- Students access attempts/answers/topic results read-only via RLS;
-- all writes occur exclusively inside SECURITY DEFINER RPCs.
REVOKE ALL ON public.attempts FROM authenticated;
GRANT SELECT ON public.attempts TO authenticated;

REVOKE ALL ON public.attempt_answers FROM authenticated;
GRANT SELECT ON public.attempt_answers TO authenticated;

REVOKE ALL ON public.attempt_topic_results FROM authenticated;
GRANT SELECT ON public.attempt_topic_results TO authenticated;

ALTER TABLE public.attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempt_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempt_topic_results ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Student self-profile update (full_name only; role/status blocked by trg_profiles_invariants)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS profiles_student_self_update_name ON public.profiles;
CREATE POLICY profiles_student_self_update_name
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (
    id = (SELECT auth.uid())
    AND (SELECT private.is_student())
  )
  WITH CHECK (
    id = (SELECT auth.uid())
    AND role = 'student'
    AND status = 'active'
  );

-- Allow active students to view assigned instructors for their enrolled courses
DROP POLICY IF EXISTS profiles_student_select_instructors ON public.profiles;
CREATE POLICY profiles_student_select_instructors
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    role = 'instructor'
    AND (SELECT private.is_instructor_in_student_course(id))
  );

-- ---------------------------------------------------------------------------
-- Student read policies on existing Phase 1 & Phase 2 tables
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS courses_student_select ON public.courses;
CREATE POLICY courses_student_select
  ON public.courses
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_enrolled_student(id)));

DROP POLICY IF EXISTS course_instructors_student_select ON public.course_instructors;
CREATE POLICY course_instructors_student_select
  ON public.course_instructors
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_enrolled_student(course_id)));

DROP POLICY IF EXISTS enrollments_student_select ON public.enrollments;
CREATE POLICY enrollments_student_select
  ON public.enrollments
  FOR SELECT
  TO authenticated
  USING (
    student_id = (SELECT auth.uid())
    AND (SELECT private.is_student())
  );

DROP POLICY IF EXISTS materials_student_select ON public.materials;
CREATE POLICY materials_student_select
  ON public.materials
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_enrolled_student(course_id)));

-- Published assessments for enrolled courses, OR any assessment where the student has an attempt
DROP POLICY IF EXISTS assessments_student_select ON public.assessments;
CREATE POLICY assessments_student_select
  ON public.assessments
  FOR SELECT
  TO authenticated
  USING (
    (
      status = 'published'
      AND (SELECT private.is_enrolled_student(course_id))
    )
    OR (SELECT private.has_student_attempt_for_assessment(id))
  );

-- Storage: active enrolled students may read/sign objects in private learning-materials bucket
DROP POLICY IF EXISTS learning_materials_student_select ON storage.objects;
CREATE POLICY learning_materials_student_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'learning-materials'
    AND (SELECT private.is_enrolled_student_path(name))
  );

-- Allow students to append audit log entries for own actions (SELECT remains admin-only)
DROP POLICY IF EXISTS audit_logs_student_insert ON public.audit_logs;
CREATE POLICY audit_logs_student_insert
  ON public.audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_student())
    AND actor_id = (SELECT auth.uid())
  );

-- ---------------------------------------------------------------------------
-- RLS Policies: public.attempts
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS attempts_student_select ON public.attempts;
CREATE POLICY attempts_student_select
  ON public.attempts
  FOR SELECT
  TO authenticated
  USING (
    student_id = (SELECT auth.uid())
    AND (SELECT private.is_student())
  );

DROP POLICY IF EXISTS attempts_instructor_select ON public.attempts;
CREATE POLICY attempts_instructor_select
  ON public.attempts
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.assessments a
      WHERE a.id = assessment_id
        AND (SELECT private.is_assigned_instructor(a.course_id))
    )
  );

DROP POLICY IF EXISTS attempts_admin_select ON public.attempts;
CREATE POLICY attempts_admin_select
  ON public.attempts
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

-- ---------------------------------------------------------------------------
-- RLS Policies: public.attempt_answers
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS attempt_answers_student_select ON public.attempt_answers;
CREATE POLICY attempt_answers_student_select
  ON public.attempt_answers
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.attempts a
      WHERE a.id = attempt_id
        AND a.student_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS attempt_answers_admin_select ON public.attempt_answers;
CREATE POLICY attempt_answers_admin_select
  ON public.attempt_answers
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

-- ---------------------------------------------------------------------------
-- RLS Policies: public.attempt_topic_results
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS attempt_topic_results_student_select ON public.attempt_topic_results;
CREATE POLICY attempt_topic_results_student_select
  ON public.attempt_topic_results
  FOR SELECT
  TO authenticated
  USING (
    student_id = (SELECT auth.uid())
    AND (SELECT private.is_student())
  );

DROP POLICY IF EXISTS attempt_topic_results_instructor_select ON public.attempt_topic_results;
CREATE POLICY attempt_topic_results_instructor_select
  ON public.attempt_topic_results
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_assigned_instructor(course_id)));

DROP POLICY IF EXISTS attempt_topic_results_admin_select ON public.attempt_topic_results;
CREATE POLICY attempt_topic_results_admin_select
  ON public.attempt_topic_results
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));
