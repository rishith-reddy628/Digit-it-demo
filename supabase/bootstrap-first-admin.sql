-- ============================================================================
-- FIRST ADMIN BOOTSTRAP PROCEDURE
-- ============================================================================
-- Run this ONLY via a trusted administrative SQL context
-- (Supabase Dashboard -> SQL Editor). Never expose this through the app UI.
--
-- Prerequisites:
-- 1. Database migrations in supabase/migrations/ have been applied.
-- 2. In Supabase Dashboard -> Authentication -> Users -> Add user -> Create new user,
--    create your first Admin account with email + strong password
--    (check "Auto Confirm User" so you can log in immediately).
--
-- Instructions:
-- Replace 'admin@example.com' and 'Platform Administrator' below, then run.
-- ============================================================================

INSERT INTO public.profiles (id, full_name, email, role, status)
SELECT
  u.id,
  'Platform Administrator',
  lower(u.email),
  'admin',
  'active'
FROM auth.users u
WHERE lower(u.email) = lower('admin@example.com')
ON CONFLICT (id) DO UPDATE
SET
  role = 'admin',
  status = 'active',
  updated_at = NOW();

-- Verification query (should return 1 row with role = 'admin' and status = 'active')
SELECT id, full_name, email, role, status, created_at
FROM public.profiles
WHERE lower(email) = lower('admin@example.com');
