-- Migration: Add mobile_no to cancel_calls table
-- Run this in your Supabase SQL Editor

-- 1. Add the mobile_no column to cancel_calls
ALTER TABLE public.cancel_calls
  ADD COLUMN IF NOT EXISTS mobile_no text;

-- 2. Inspect existing RPC function definitions before updating them
-- Run this query to view your current function bodies for:
--   - api_submit      (add p_mobile text DEFAULT NULL and insert into mobile_no)
--   - api_bulk_submit (read elem->>'mobile' and insert into mobile_no)
--   - api_calls       (return mobile_no in row JSON and include mobile_no in search filter f->>'q')
--   - api_call_crud   (update mobile_no = NULLIF(trim(d->>'mobile_no'), '') on p_action = 'update')
SELECT
  p.proname AS function_name,
  pg_get_functiondef(p.oid) AS definition
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('api_submit', 'api_bulk_submit', 'api_calls', 'api_call_crud')
ORDER BY p.proname;
