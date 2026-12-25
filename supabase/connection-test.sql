CREATE TABLE IF NOT EXISTS public.connection_test (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.connection_test
ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE
ON public.connection_test TO anon;

DROP POLICY IF EXISTS connection_test_select
ON public.connection_test;

DROP POLICY IF EXISTS connection_test_insert
ON public.connection_test;

DROP POLICY IF EXISTS connection_test_delete
ON public.connection_test;

CREATE POLICY connection_test_select
ON public.connection_test
FOR SELECT TO anon
USING (message = 'ANTIGRAVITY_CONNECTION_TEST');

CREATE POLICY connection_test_insert
ON public.connection_test
FOR INSERT TO anon
WITH CHECK (message = 'ANTIGRAVITY_CONNECTION_TEST');

CREATE POLICY connection_test_delete
ON public.connection_test
FOR DELETE TO anon
USING (message = 'ANTIGRAVITY_CONNECTION_TEST');
