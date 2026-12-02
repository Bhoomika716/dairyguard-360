-- =============================================================================
-- DairyGuard 360: Least-Privilege Database Permissions Migration (Staging)
-- Target: dairyguard-360-staging (avyrxcujgohhzyeaphho) ONLY
-- Purpose:
--   1. Revokes default TRUNCATE, TRIGGER, REFERENCES, MAINTAIN and blanket DML
--      privileges from `anon` and `authenticated` across all 22 public tables.
--   2. Grants `authenticated` ONLY the exact table-level (and column-level for
--      user_profiles and alerts) SELECT/INSERT/UPDATE/DELETE privileges required
--      by the 23 RLS policies in 001_auth_rbac_rls.sql.
--   3. Keeps `revoked_tokens` and `password_reset_tokens` completely inaccessible
--      to `anon` and `authenticated`.
--   4. Grants `authenticated` USAGE, SELECT ONLY on the 5 sequences backing
--      tables with INSERT policies.
--   5. Restricts `dg_*` function EXECUTE grants (removing PUBLIC/anon).
--   6. Locks `ALTER DEFAULT PRIVILEGES FOR ROLE postgres` to default-deny for
--      anon/authenticated on future objects.
--   7. Grants `service_role` operational DML + sequence usage (without TRUNCATE/TRIGGER/REFERENCES)
--      for trusted backend & staging verification operations.
-- =============================================================================

BEGIN;

-- 1. Baseline Strip: Remove ALL table and sequence grants from anon, authenticated, service_role, PUBLIC
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated, service_role;

-- 2. Trusted Server Role (`service_role`): operational DML & sequence usage only (no TRUNCATE/TRIGGER/REFERENCES)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- 3. `user_profiles`: Column-restricted SELECT (excludes password_hash) & UPDATE (only full_name, updated_at)
-- Prevents authenticated PostgREST sessions from ever modifying role, plant_id, is_active, assigned_by, email, id, or password_hash.
GRANT SELECT (id, email, full_name, role, plant_id, is_active, assigned_by, created_at, updated_at)
    ON public.user_profiles TO authenticated;
GRANT UPDATE (full_name, updated_at)
    ON public.user_profiles TO authenticated;

-- 4. `revoked_tokens` & `password_reset_tokens`: Zero grants for anon & authenticated (already stripped above)

-- 5. Read-Only RLS-Scoped Tables for `authenticated`
GRANT SELECT ON public.plants TO authenticated;
GRANT SELECT ON public.machines TO authenticated;
GRANT SELECT ON public.production_records TO authenticated;
GRANT SELECT ON public.energy_readings TO authenticated;
GRANT SELECT ON public.hygiene_inspections TO authenticated;
GRANT SELECT ON public.hygiene_checklists TO authenticated;
GRANT SELECT ON public.hygiene_violations TO authenticated;
GRANT SELECT ON public.packaging_records TO authenticated;
GRANT SELECT ON public.collection_centers TO authenticated;
GRANT SELECT ON public.ai_insights TO authenticated;
GRANT SELECT ON public.sustainability_scores TO authenticated;
GRANT SELECT ON public.plant_health_scores TO authenticated;
GRANT SELECT ON public.swarm_agent_logs TO authenticated;

-- 6. Selective Write Tables for `authenticated` (matching exact RLS policies)
-- `alerts`: staff SELECT + status/assigned_to acknowledgment UPDATE only (no INSERT/DELETE, no tampering with severity/title/plant_id)
GRANT SELECT ON public.alerts TO authenticated;
GRANT UPDATE (status, assigned_to) ON public.alerts TO authenticated;

-- `consumer_returns`: owner/staff SELECT + owner INSERT only (no UPDATE/DELETE)
GRANT SELECT, INSERT ON public.consumer_returns TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.consumer_returns_id_seq TO authenticated;

-- `corrective_actions`: quality_manager & plant_manager ALL (SELECT, INSERT, UPDATE, DELETE)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.corrective_actions TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.corrective_actions_id_seq TO authenticated;

-- `waste_logs`: sustainability_manager & plant_manager ALL
GRANT SELECT, INSERT, UPDATE, DELETE ON public.waste_logs TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.waste_logs_id_seq TO authenticated;

-- `simulation_scenarios`: sustainability_manager & plant_manager ALL
GRANT SELECT, INSERT, UPDATE, DELETE ON public.simulation_scenarios TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.simulation_scenarios_id_seq TO authenticated;

-- `swarm_simulations`: plant_manager ALL
GRANT SELECT, INSERT, UPDATE, DELETE ON public.swarm_simulations TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.swarm_simulations_id_seq TO authenticated;

-- 7. Restrict Function EXECUTE Privileges (remove PUBLIC and anon)
REVOKE ALL ON FUNCTION public.dg_current_role() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.dg_current_plant_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.dg_prevent_role_escalation() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.dg_current_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.dg_current_plant_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.dg_prevent_role_escalation() TO service_role;

-- 8. Tighten Future Default Privileges for Objects Created by `postgres`
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;

COMMIT;
