-- Phase 2: Instructor Row Level Security (RLS), Grants, and Private Storage Bucket
-- Preserves all Admin policies and adds strictly scoped Instructor policies.

-- ---------------------------------------------------------------------------
-- Revoke anon privileges and grant least-privilege authenticated access
-- ---------------------------------------------------------------------------
REVOKE ALL ON public.materials FROM anon;
REVOKE ALL ON public.questions FROM anon;
REVOKE ALL ON public.assessments FROM anon;
REVOKE ALL ON public.assessment_questions FROM anon;

REVOKE ALL ON public.materials FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.materials TO authenticated;

REVOKE ALL ON public.questions FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.questions TO authenticated;

REVOKE ALL ON public.assessments FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assessments TO authenticated;

REVOKE ALL ON public.assessment_questions FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assessment_questions TO authenticated;

-- ---------------------------------------------------------------------------
-- Enable RLS on all new tables
-- ---------------------------------------------------------------------------
ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_questions ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Scoped Instructor read access on existing Phase 1 tables
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS courses_instructor_select ON public.courses;
CREATE POLICY courses_instructor_select
  ON public.courses
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_assigned_instructor(id)));

DROP POLICY IF EXISTS course_instructors_instructor_select ON public.course_instructors;
CREATE POLICY course_instructors_instructor_select
  ON public.course_instructors
  FOR SELECT
  TO authenticated
  USING (
    instructor_id = (SELECT auth.uid())
    AND (SELECT private.is_instructor())
  );

DROP POLICY IF EXISTS enrollments_instructor_select ON public.enrollments;
CREATE POLICY enrollments_instructor_select
  ON public.enrollments
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_assigned_instructor(course_id)));

DROP POLICY IF EXISTS profiles_instructor_select_students ON public.profiles;
CREATE POLICY profiles_instructor_select_students
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    role = 'student'
    AND (SELECT private.is_student_in_instructor_course(id))
  );

-- Allow instructors to update ONLY their own full_name (role/status changes blocked by trg_profiles_invariants)
DROP POLICY IF EXISTS profiles_self_update_name ON public.profiles;
CREATE POLICY profiles_self_update_name
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (
    id = (SELECT auth.uid())
    AND (SELECT private.is_instructor())
  )
  WITH CHECK (
    id = (SELECT auth.uid())
    AND role = 'instructor'
    AND status = 'active'
  );

-- Allow instructors to append audit log entries for their own actions (SELECT stays admin-only)
DROP POLICY IF EXISTS audit_logs_instructor_insert ON public.audit_logs;
CREATE POLICY audit_logs_instructor_insert
  ON public.audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_instructor())
    AND actor_id = (SELECT auth.uid())
  );

-- ---------------------------------------------------------------------------
-- RLS Policies: public.materials
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS materials_admin_all ON public.materials;
CREATE POLICY materials_admin_all
  ON public.materials
  FOR ALL
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

DROP POLICY IF EXISTS materials_instructor_select ON public.materials;
CREATE POLICY materials_instructor_select
  ON public.materials
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_assigned_instructor(course_id)));

DROP POLICY IF EXISTS materials_instructor_insert ON public.materials;
CREATE POLICY materials_instructor_insert
  ON public.materials
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_assigned_instructor(course_id))
    AND uploaded_by = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS materials_instructor_update ON public.materials;
CREATE POLICY materials_instructor_update
  ON public.materials
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_assigned_instructor(course_id)))
  WITH CHECK ((SELECT private.is_assigned_instructor(course_id)));

DROP POLICY IF EXISTS materials_instructor_delete ON public.materials;
CREATE POLICY materials_instructor_delete
  ON public.materials
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_assigned_instructor(course_id)));

-- ---------------------------------------------------------------------------
-- RLS Policies: public.questions
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS questions_admin_all ON public.questions;
CREATE POLICY questions_admin_all
  ON public.questions
  FOR ALL
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

DROP POLICY IF EXISTS questions_instructor_select ON public.questions;
CREATE POLICY questions_instructor_select
  ON public.questions
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_assigned_instructor(course_id)));

DROP POLICY IF EXISTS questions_instructor_insert ON public.questions;
CREATE POLICY questions_instructor_insert
  ON public.questions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_assigned_instructor(course_id))
    AND created_by = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS questions_instructor_update ON public.questions;
CREATE POLICY questions_instructor_update
  ON public.questions
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_assigned_instructor(course_id)))
  WITH CHECK ((SELECT private.is_assigned_instructor(course_id)));

DROP POLICY IF EXISTS questions_instructor_delete ON public.questions;
CREATE POLICY questions_instructor_delete
  ON public.questions
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_assigned_instructor(course_id)));

-- ---------------------------------------------------------------------------
-- RLS Policies: public.assessments
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS assessments_admin_all ON public.assessments;
CREATE POLICY assessments_admin_all
  ON public.assessments
  FOR ALL
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

DROP POLICY IF EXISTS assessments_instructor_select ON public.assessments;
CREATE POLICY assessments_instructor_select
  ON public.assessments
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_assigned_instructor(course_id)));

DROP POLICY IF EXISTS assessments_instructor_insert ON public.assessments;
CREATE POLICY assessments_instructor_insert
  ON public.assessments
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_assigned_instructor(course_id))
    AND created_by = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS assessments_instructor_update ON public.assessments;
CREATE POLICY assessments_instructor_update
  ON public.assessments
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_assigned_instructor(course_id)))
  WITH CHECK ((SELECT private.is_assigned_instructor(course_id)));

DROP POLICY IF EXISTS assessments_instructor_delete ON public.assessments;
CREATE POLICY assessments_instructor_delete
  ON public.assessments
  FOR DELETE
  TO authenticated
  USING (
    status = 'draft'
    AND (SELECT private.is_assigned_instructor(course_id))
  );

-- ---------------------------------------------------------------------------
-- RLS Policies: public.assessment_questions
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS assessment_questions_admin_all ON public.assessment_questions;
CREATE POLICY assessment_questions_admin_all
  ON public.assessment_questions
  FOR ALL
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

DROP POLICY IF EXISTS assessment_questions_instructor_select ON public.assessment_questions;
CREATE POLICY assessment_questions_instructor_select
  ON public.assessment_questions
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

DROP POLICY IF EXISTS assessment_questions_instructor_insert ON public.assessment_questions;
CREATE POLICY assessment_questions_instructor_insert
  ON public.assessment_questions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.assessments a
      WHERE a.id = assessment_id
        AND a.status = 'draft'
        AND (SELECT private.is_assigned_instructor(a.course_id))
    )
  );

DROP POLICY IF EXISTS assessment_questions_instructor_update ON public.assessment_questions;
CREATE POLICY assessment_questions_instructor_update
  ON public.assessment_questions
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.assessments a
      WHERE a.id = assessment_id
        AND a.status = 'draft'
        AND (SELECT private.is_assigned_instructor(a.course_id))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.assessments a
      WHERE a.id = assessment_id
        AND a.status = 'draft'
        AND (SELECT private.is_assigned_instructor(a.course_id))
    )
  );

DROP POLICY IF EXISTS assessment_questions_instructor_delete ON public.assessment_questions;
CREATE POLICY assessment_questions_instructor_delete
  ON public.assessment_questions
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.assessments a
      WHERE a.id = assessment_id
        AND a.status = 'draft'
        AND (SELECT private.is_assigned_instructor(a.course_id))
    )
  );

-- ---------------------------------------------------------------------------
-- Private Supabase Storage bucket: learning-materials
-- Object naming convention: <course_id>/<uuid>.<ext>
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'learning-materials',
  'learning-materials',
  FALSE,
  20971520,
  ARRAY[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]
)
ON CONFLICT (id) DO UPDATE
SET
  public = FALSE,
  file_size_limit = 20971520,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS learning_materials_admin_all ON storage.objects;
CREATE POLICY learning_materials_admin_all
  ON storage.objects
  FOR ALL
  TO authenticated
  USING (
    bucket_id = 'learning-materials'
    AND (SELECT private.is_admin())
  )
  WITH CHECK (
    bucket_id = 'learning-materials'
    AND (SELECT private.is_admin())
  );

DROP POLICY IF EXISTS learning_materials_instructor_select ON storage.objects;
CREATE POLICY learning_materials_instructor_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'learning-materials'
    AND (SELECT private.is_assigned_instructor_path(name))
  );

DROP POLICY IF EXISTS learning_materials_instructor_insert ON storage.objects;
CREATE POLICY learning_materials_instructor_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'learning-materials'
    AND (SELECT private.is_assigned_instructor_path(name))
  );

DROP POLICY IF EXISTS learning_materials_instructor_delete ON storage.objects;
CREATE POLICY learning_materials_instructor_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'learning-materials'
    AND (SELECT private.is_assigned_instructor_path(name))
  );
