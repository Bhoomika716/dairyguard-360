-- =============================================================================
-- DairyGuard 360: Post-Migration Verification Script (READ-ONLY)
-- Target: Non-production staging PostgreSQL / Supabase database
-- Purpose: Verify 001_auth_rbac_rls.sql applied cleanly across all 22 tables,
--          indexes, security-definer functions, anti-escalation trigger, and
--          zero permissive USING (true) / WITH CHECK (true) policies.
-- =============================================================================

-- 1. Verify all 22 expected public tables exist and have RLS enabled
WITH expected_tables(table_name) AS (
    VALUES
        ('plants'),
        ('user_profiles'),
        ('revoked_tokens'),
        ('password_reset_tokens'),
        ('machines'),
        ('production_records'),
        ('energy_readings'),
        ('hygiene_inspections'),
        ('hygiene_checklists'),
        ('hygiene_violations'),
        ('corrective_actions'),
        ('packaging_records'),
        ('collection_centers'),
        ('waste_logs'),
        ('consumer_returns'),
        ('alerts'),
        ('ai_insights'),
        ('sustainability_scores'),
        ('plant_health_scores'),
        ('simulation_scenarios'),
        ('swarm_simulations'),
        ('swarm_agent_logs')
)
SELECT
    e.table_name,
    (c.oid IS NOT NULL) AS table_exists,
    COALESCE(c.relrowsecurity, false) AS rls_enabled,
    COUNT(p.policyname) AS policy_count
FROM expected_tables e
LEFT JOIN pg_class c
    ON c.relname = e.table_name
   AND c.relnamespace = 'public'::regnamespace
   AND c.relkind = 'r'
LEFT JOIN pg_policies p
    ON p.schemaname = 'public'
   AND p.tablename = e.table_name
GROUP BY e.table_name, c.oid, c.relrowsecurity
ORDER BY e.table_name;

-- 2. Verify zero overly permissive RLS policies (USING (true) / WITH CHECK (true))
SELECT
    schemaname,
    tablename,
    policyname,
    cmd,
    qual,
    with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND (
      COALESCE(lower(trim(qual)), '') = 'true'
      OR COALESCE(lower(trim(with_check)), '') = 'true'
  );

-- 3. Verify tenant and consumer ownership columns exist with expected nullability
SELECT
    table_name,
    column_name,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND column_name IN ('plant_id', 'consumer_user_id')
ORDER BY table_name, column_name;

-- 4. Verify expected indexes were created
SELECT
    tablename,
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND indexname LIKE 'idx_%'
ORDER BY tablename, indexname;

-- 5. Verify helper functions have SECURITY DEFINER and locked search_path=public
SELECT
    p.proname AS function_name,
    p.prosecdef AS security_definer,
    p.proconfig AS function_config
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('dg_current_role', 'dg_current_plant_id', 'dg_prevent_role_escalation')
ORDER BY p.proname;

-- 6. Verify anti-privilege-escalation trigger on public.user_profiles
SELECT
    event_object_table,
    trigger_name,
    event_manipulation,
    action_timing,
    action_statement
FROM information_schema.triggers
WHERE trigger_schema = 'public'
  AND event_object_table = 'user_profiles';

-- 7. Verify default plant row id=1 exists
SELECT id, code, name, location, daily_capacity_litres
FROM public.plants
ORDER BY id;

-- 8. Check whether the backend DATABASE_URL role bypasses RLS (informational audit)
SELECT
    current_user AS inspected_role,
    rolbypassrls,
    rolsuper
FROM pg_roles
WHERE rolname = current_user;

-- =============================================================================
-- SAFE NON-DESTRUCTIVE ROLLBACK TEMPLATE (DO NOT RUN WITHOUT BACKUP)
-- Preserves all operational & consumer data while reverting RLS policies/triggers
-- if an emergency rollback during staging validation is required:
--
-- BEGIN;
--   DROP TRIGGER IF EXISTS trg_prevent_role_escalation ON public.user_profiles;
--   -- Drop policies on specific tables if needed, or temporarily disable RLS
--   -- while keeping schema & data intact:
--   -- ALTER TABLE public.<table_name> DISABLE ROW LEVEL SECURITY;
-- COMMIT;
-- =============================================================================
