-- Run this script after `npm run test:supabase` succeeds.
-- Leaves the empty public.connection_test table in place with RLS enabled.

DELETE FROM public.connection_test
WHERE message = 'ANTIGRAVITY_CONNECTION_TEST';

DROP POLICY IF EXISTS connection_test_select
ON public.connection_test;

DROP POLICY IF EXISTS connection_test_insert
ON public.connection_test;

DROP POLICY IF EXISTS connection_test_delete
ON public.connection_test;

REVOKE SELECT, INSERT, DELETE
ON public.connection_test FROM anon;

ALTER TABLE public.connection_test
ENABLE ROW LEVEL SECURITY;
