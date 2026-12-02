-- =============================================================================
-- DairyGuard 360: Rollback Script for 005_staging_least_privilege_grants.sql
-- Based on captured pre-migration snapshot (pre_005_priv_snapshot.json):
--   Before 005:
--     - `anon` held NO table/sequence grants.
--     - `authenticated` & `service_role` held REFERENCES, TRIGGER, TRUNCATE on all 22 tables (no DML).
--     - `dg_*` functions had default PUBLIC EXECUTE.
--     - `postgres` default ACL granted TRUNCATE, REFERENCES, TRIGGER, MAINTAIN to anon, authenticated, service_role.
-- =============================================================================

BEGIN;

-- 1. Revert all table & sequence privileges granted by 005
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated, service_role;

-- Restore pre-005 explicit table grants captured on authenticated & service_role
GRANT REFERENCES, TRIGGER, TRUNCATE ON ALL TABLES IN SCHEMA public TO authenticated, service_role;

-- 2. Restore pre-005 function EXECUTE grants (default PUBLIC EXECUTE)
GRANT EXECUTE ON FUNCTION public.dg_current_role() TO PUBLIC;
GRANT EXECUTE ON FUNCTION public.dg_current_plant_id() TO PUBLIC;
GRANT EXECUTE ON FUNCTION public.dg_prevent_role_escalation() TO PUBLIC;

-- 3. Restore pre-005 default privileges for role postgres
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    GRANT TRUNCATE, REFERENCES, TRIGGER ON TABLES TO anon, authenticated, service_role;

COMMIT;
