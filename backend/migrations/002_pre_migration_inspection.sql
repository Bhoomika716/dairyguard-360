-- =============================================================================
-- DairyGuard 360: Pre-Migration Inspection Script (READ-ONLY)
-- Target: Non-production staging PostgreSQL / Supabase database
-- Purpose: Inspect current tables, row estimates, roles, RLS status, and triggers
--          BEFORE executing 001_auth_rbac_rls.sql. Contains NO DDL or DML.
-- =============================================================================

-- 1. Session & Role Privilege Check (inspect whether connected role bypasses RLS)
SELECT
    current_database() AS database_name,
    current_user AS connected_role,
    session_user AS session_role,
    version() AS postgres_version;

SELECT
    rolname,
    rolsuper,
    rolbypassrls,
    rolcanlogin
FROM pg_roles
WHERE rolname IN (current_user, 'postgres', 'authenticated', 'anon', 'service_role')
ORDER BY rolname;

-- 2. Existing public tables, approximate row counts, and current RLS flags
SELECT
    n.nspname AS schema_name,
    c.relname AS table_name,
    c.relrowsecurity AS rls_enabled,
    c.relforcerowsecurity AS rls_forced,
    GREATEST(c.reltuples::bigint, 0) AS estimated_rows
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
ORDER BY c.relname;

-- 3. Check whether Phase 4 auth/tenant columns already exist on key tables
SELECT
    table_name,
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND column_name IN ('plant_id', 'consumer_user_id', 'auth_uid', 'role', 'password_hash')
ORDER BY table_name, column_name;

-- 4. Check existing plants or orphaned operational rows before adding NOT NULL DEFAULT 1
SELECT
    table_name,
    (xpath('/row/cnt/text()', xml_count))[1]::text::int AS exact_row_count
FROM (
    SELECT
        t.table_name,
        query_to_xml(format('SELECT count(*) AS cnt FROM public.%I', t.table_name), false, true, '') AS xml_count
    FROM information_schema.tables t
    WHERE t.table_schema = 'public'
      AND t.table_type = 'BASE TABLE'
) sub
ORDER BY table_name;

-- 5. Check whether Supabase auth.users schema exists and how many auth accounts exist
SELECT
    n.nspname AS auth_schema,
    c.relname AS auth_table,
    GREATEST(c.reltuples::bigint, 0) AS estimated_rows
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'auth'
  AND c.relkind = 'r'
ORDER BY c.relname;

-- 6. Existing RLS policies, triggers, and helper functions in public
SELECT
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

SELECT
    event_object_table AS table_name,
    trigger_name,
    event_manipulation,
    action_timing
FROM information_schema.triggers
WHERE trigger_schema = 'public'
ORDER BY event_object_table, trigger_name;

SELECT
    p.proname AS function_name,
    p.prosecdef AS security_definer,
    p.proconfig AS function_config
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname LIKE 'dg_%'
ORDER BY p.proname;
