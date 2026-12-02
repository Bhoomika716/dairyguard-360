-- DairyGuard 360 — Phase 4 Authentication, RBAC, Plant Isolation & RLS Migration
-- Target: Supabase PostgreSQL (Non-destructive additive migration; DO NOT apply automatically to production)

BEGIN;

-- 1. Trusted Server-Managed User Profiles & Auth Support Tables
CREATE TABLE IF NOT EXISTS public.user_profiles (
    id VARCHAR(64) PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    full_name VARCHAR(120) NOT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'consumer'
        CHECK (role IN (
            'plant_manager',
            'quality_manager',
            'maintenance_manager',
            'sustainability_manager',
            'consumer'
        )),
    plant_id INTEGER REFERENCES public.plants(id) ON DELETE RESTRICT,
    password_hash VARCHAR(255),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    assigned_by VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_profiles_email ON public.user_profiles(email);
CREATE INDEX IF NOT EXISTS idx_user_profiles_role_plant ON public.user_profiles(role, plant_id);

CREATE TABLE IF NOT EXISTS public.revoked_tokens (
    jti VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_revoked_tokens_user ON public.revoked_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_revoked_tokens_exp ON public.revoked_tokens(expires_at);

CREATE TABLE IF NOT EXISTS public.password_reset_tokens (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Plant Membership Foreign Keys & Consumer Ownership
ALTER TABLE public.machines ADD COLUMN IF NOT EXISTS plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id);
ALTER TABLE public.production_records ADD COLUMN IF NOT EXISTS plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id);
ALTER TABLE public.energy_readings ADD COLUMN IF NOT EXISTS plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id);
ALTER TABLE public.hygiene_inspections ADD COLUMN IF NOT EXISTS plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id);
ALTER TABLE public.hygiene_violations ADD COLUMN IF NOT EXISTS plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id);
ALTER TABLE public.corrective_actions ADD COLUMN IF NOT EXISTS plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id);
ALTER TABLE public.packaging_records ADD COLUMN IF NOT EXISTS plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id);
ALTER TABLE public.waste_logs ADD COLUMN IF NOT EXISTS plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id);
ALTER TABLE public.collection_centers ADD COLUMN IF NOT EXISTS plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id);
ALTER TABLE public.alerts ADD COLUMN IF NOT EXISTS plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id);
ALTER TABLE public.ai_insights ADD COLUMN IF NOT EXISTS plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id);
ALTER TABLE public.sustainability_scores ADD COLUMN IF NOT EXISTS plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id);
ALTER TABLE public.plant_health_scores ADD COLUMN IF NOT EXISTS plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id);
ALTER TABLE public.simulation_scenarios ADD COLUMN IF NOT EXISTS plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id);
ALTER TABLE public.swarm_simulations ADD COLUMN IF NOT EXISTS plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id);

ALTER TABLE public.consumer_returns ADD COLUMN IF NOT EXISTS plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id);
ALTER TABLE public.consumer_returns ADD COLUMN IF NOT EXISTS consumer_user_id VARCHAR(64) REFERENCES public.user_profiles(id);

CREATE INDEX IF NOT EXISTS idx_machines_plant ON public.machines(plant_id);
CREATE INDEX IF NOT EXISTS idx_energy_plant_ts ON public.energy_readings(plant_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_hygiene_plant_ts ON public.hygiene_inspections(plant_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_plant_status ON public.alerts(plant_id, status);
CREATE INDEX IF NOT EXISTS idx_consumer_returns_owner ON public.consumer_returns(consumer_user_id);

-- 3. Trusted Helper Functions Reading Server-Managed user_profiles (Never user_metadata)
CREATE OR REPLACE FUNCTION public.dg_current_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role FROM public.user_profiles WHERE id = auth.uid()::text AND is_active = TRUE LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.dg_current_plant_id()
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT plant_id FROM public.user_profiles WHERE id = auth.uid()::text AND is_active = TRUE LIMIT 1;
$$;

-- Trigger preventing non-privileged users from escalating role or changing plant_id
CREATE OR REPLACE FUNCTION public.dg_prevent_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF current_setting('role', TRUE) IN ('authenticated', 'anon') THEN
        IF TG_OP = 'INSERT' AND NEW.role <> 'consumer' THEN
            RAISE EXCEPTION 'Public self-registration is restricted to consumer role.';
        END IF;
        IF TG_OP = 'UPDATE' AND (NEW.role IS DISTINCT FROM OLD.role OR NEW.plant_id IS DISTINCT FROM OLD.plant_id) THEN
            RAISE EXCEPTION 'Role and plant assignment modifications require administrative authority.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_role_escalation ON public.user_profiles;
CREATE TRIGGER trg_prevent_role_escalation
    BEFORE INSERT OR UPDATE ON public.user_profiles
    FOR EACH ROW EXECUTE FUNCTION public.dg_prevent_role_escalation();

-- 4. Enable Row Level Security (RLS) Across All Public Tables
ALTER TABLE public.plants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revoked_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_reset_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.machines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.production_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.energy_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_checklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_violations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corrective_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.packaging_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.waste_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consumer_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_insights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sustainability_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plant_health_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.simulation_scenarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.swarm_simulations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.swarm_agent_logs ENABLE ROW LEVEL SECURITY;

-- 5. Least-Privilege RLS Policies
-- User profiles: read/update own profile only (trigger blocks role/plant escalation)
DROP POLICY IF EXISTS user_profiles_self_select ON public.user_profiles;
CREATE POLICY user_profiles_self_select ON public.user_profiles
    FOR SELECT TO authenticated
    USING (id = auth.uid()::text);

DROP POLICY IF EXISTS user_profiles_self_update ON public.user_profiles;
CREATE POLICY user_profiles_self_update ON public.user_profiles
    FOR UPDATE TO authenticated
    USING (id = auth.uid()::text)
    WITH CHECK (id = auth.uid()::text);

-- Consumer returns: owners see and insert ONLY their own rows; plant/sustainability managers see plant-scoped
DROP POLICY IF EXISTS consumer_returns_owner_select ON public.consumer_returns;
CREATE POLICY consumer_returns_owner_select ON public.consumer_returns
    FOR SELECT TO authenticated
    USING (
        consumer_user_id = auth.uid()::text
        OR (
            public.dg_current_role() IN ('plant_manager', 'sustainability_manager')
            AND plant_id = public.dg_current_plant_id()
        )
    );

DROP POLICY IF EXISTS consumer_returns_owner_insert ON public.consumer_returns;
CREATE POLICY consumer_returns_owner_insert ON public.consumer_returns
    FOR INSERT TO authenticated
    WITH CHECK (
        consumer_user_id = auth.uid()::text
        AND public.dg_current_role() IN ('consumer', 'sustainability_manager', 'plant_manager')
    );

-- Restricted Industrial Operational Tables: Explicitly block 'consumer' and cross-plant access
DROP POLICY IF EXISTS machines_staff_plant_select ON public.machines;
CREATE POLICY machines_staff_plant_select ON public.machines
    FOR SELECT TO authenticated
    USING (
        public.dg_current_role() IN ('plant_manager', 'maintenance_manager')
        AND plant_id = public.dg_current_plant_id()
    );

DROP POLICY IF EXISTS energy_staff_plant_select ON public.energy_readings;
CREATE POLICY energy_staff_plant_select ON public.energy_readings
    FOR SELECT TO authenticated
    USING (
        public.dg_current_role() IN ('plant_manager', 'maintenance_manager', 'sustainability_manager')
        AND plant_id = public.dg_current_plant_id()
    );

DROP POLICY IF EXISTS hygiene_staff_plant_select ON public.hygiene_inspections;
CREATE POLICY hygiene_staff_plant_select ON public.hygiene_inspections
    FOR SELECT TO authenticated
    USING (
        public.dg_current_role() IN ('plant_manager', 'quality_manager')
        AND plant_id = public.dg_current_plant_id()
    );

DROP POLICY IF EXISTS corrective_actions_staff_all ON public.corrective_actions;
CREATE POLICY corrective_actions_staff_all ON public.corrective_actions
    FOR ALL TO authenticated
    USING (
        public.dg_current_role() IN ('plant_manager', 'quality_manager')
        AND plant_id = public.dg_current_plant_id()
    )
    WITH CHECK (
        public.dg_current_role() IN ('plant_manager', 'quality_manager')
        AND plant_id = public.dg_current_plant_id()
    );

DROP POLICY IF EXISTS alerts_staff_select ON public.alerts;
CREATE POLICY alerts_staff_select ON public.alerts
    FOR SELECT TO authenticated
    USING (
        plant_id = public.dg_current_plant_id()
        AND (
            public.dg_current_role() = 'plant_manager'
            OR (public.dg_current_role() = 'quality_manager' AND lower(category) = 'hygiene')
            OR (public.dg_current_role() = 'maintenance_manager' AND lower(category) IN ('equipment', 'energy'))
        )
    );

DROP POLICY IF EXISTS alerts_staff_update ON public.alerts;
CREATE POLICY alerts_staff_update ON public.alerts
    FOR UPDATE TO authenticated
    USING (
        plant_id = public.dg_current_plant_id()
        AND (
            public.dg_current_role() = 'plant_manager'
            OR (public.dg_current_role() = 'quality_manager' AND lower(category) = 'hygiene')
            OR (public.dg_current_role() = 'maintenance_manager' AND lower(category) IN ('equipment', 'energy'))
        )
    )
    WITH CHECK (
        plant_id = public.dg_current_plant_id()
        AND (
            public.dg_current_role() = 'plant_manager'
            OR (public.dg_current_role() = 'quality_manager' AND lower(category) = 'hygiene')
            OR (public.dg_current_role() = 'maintenance_manager' AND lower(category) IN ('equipment', 'energy'))
        )
    );

DROP POLICY IF EXISTS waste_staff_all ON public.waste_logs;
CREATE POLICY waste_staff_all ON public.waste_logs
    FOR ALL TO authenticated
    USING (
        public.dg_current_role() IN ('plant_manager', 'sustainability_manager')
        AND plant_id = public.dg_current_plant_id()
    )
    WITH CHECK (
        public.dg_current_role() IN ('plant_manager', 'sustainability_manager')
        AND plant_id = public.dg_current_plant_id()
    );

DROP POLICY IF EXISTS swarm_manager_all ON public.swarm_simulations;
CREATE POLICY swarm_manager_all ON public.swarm_simulations
    FOR ALL TO authenticated
    USING (
        public.dg_current_role() = 'plant_manager'
        AND plant_id = public.dg_current_plant_id()
    )
    WITH CHECK (
        public.dg_current_role() = 'plant_manager'
        AND plant_id = public.dg_current_plant_id()
    );

DROP POLICY IF EXISTS plants_staff_select ON public.plants;
CREATE POLICY plants_staff_select ON public.plants
    FOR SELECT TO authenticated
    USING (
        public.dg_current_role() IN ('plant_manager', 'quality_manager', 'maintenance_manager', 'sustainability_manager')
        AND id = public.dg_current_plant_id()
    );

DROP POLICY IF EXISTS production_manager_select ON public.production_records;
CREATE POLICY production_manager_select ON public.production_records
    FOR SELECT TO authenticated
    USING (
        public.dg_current_role() = 'plant_manager'
        AND plant_id = public.dg_current_plant_id()
    );

DROP POLICY IF EXISTS hygiene_violations_staff_select ON public.hygiene_violations;
CREATE POLICY hygiene_violations_staff_select ON public.hygiene_violations
    FOR SELECT TO authenticated
    USING (
        public.dg_current_role() IN ('plant_manager', 'quality_manager')
        AND plant_id = public.dg_current_plant_id()
    );

DROP POLICY IF EXISTS hygiene_checklists_staff_select ON public.hygiene_checklists;
CREATE POLICY hygiene_checklists_staff_select ON public.hygiene_checklists
    FOR SELECT TO authenticated
    USING (
        public.dg_current_role() IN ('plant_manager', 'quality_manager')
        AND EXISTS (
            SELECT 1 FROM public.hygiene_inspections hi
            WHERE hi.id = hygiene_checklists.inspection_id
              AND hi.plant_id = public.dg_current_plant_id()
        )
    );

DROP POLICY IF EXISTS packaging_records_staff_select ON public.packaging_records;
CREATE POLICY packaging_records_staff_select ON public.packaging_records
    FOR SELECT TO authenticated
    USING (
        public.dg_current_role() IN ('plant_manager', 'sustainability_manager')
        AND plant_id = public.dg_current_plant_id()
    );

DROP POLICY IF EXISTS collection_centers_select ON public.collection_centers;
CREATE POLICY collection_centers_select ON public.collection_centers
    FOR SELECT TO authenticated
    USING (
        public.dg_current_role() IN ('consumer', 'plant_manager', 'sustainability_manager')
        AND (public.dg_current_role() = 'consumer' OR plant_id = public.dg_current_plant_id())
    );

DROP POLICY IF EXISTS ai_insights_staff_select ON public.ai_insights;
CREATE POLICY ai_insights_staff_select ON public.ai_insights
    FOR SELECT TO authenticated
    USING (
        plant_id = public.dg_current_plant_id()
        AND (
            public.dg_current_role() = 'plant_manager'
            OR (public.dg_current_role() = 'maintenance_manager' AND lower(category) IN ('equipment', 'energy'))
        )
    );

DROP POLICY IF EXISTS sustainability_scores_staff_select ON public.sustainability_scores;
CREATE POLICY sustainability_scores_staff_select ON public.sustainability_scores
    FOR SELECT TO authenticated
    USING (
        public.dg_current_role() IN ('plant_manager', 'sustainability_manager')
        AND plant_id = public.dg_current_plant_id()
    );

DROP POLICY IF EXISTS plant_health_scores_manager_select ON public.plant_health_scores;
CREATE POLICY plant_health_scores_manager_select ON public.plant_health_scores
    FOR SELECT TO authenticated
    USING (
        public.dg_current_role() = 'plant_manager'
        AND plant_id = public.dg_current_plant_id()
    );

DROP POLICY IF EXISTS simulation_scenarios_staff_all ON public.simulation_scenarios;
CREATE POLICY simulation_scenarios_staff_all ON public.simulation_scenarios
    FOR ALL TO authenticated
    USING (
        public.dg_current_role() IN ('plant_manager', 'sustainability_manager')
        AND plant_id = public.dg_current_plant_id()
    )
    WITH CHECK (
        public.dg_current_role() IN ('plant_manager', 'sustainability_manager')
        AND plant_id = public.dg_current_plant_id()
    );

DROP POLICY IF EXISTS swarm_agent_logs_manager_select ON public.swarm_agent_logs;
CREATE POLICY swarm_agent_logs_manager_select ON public.swarm_agent_logs
    FOR SELECT TO authenticated
    USING (
        public.dg_current_role() = 'plant_manager'
        AND EXISTS (
            SELECT 1 FROM public.swarm_simulations s
            WHERE s.id = swarm_agent_logs.simulation_id
              AND s.plant_id = public.dg_current_plant_id()
        )
    );

-- revoked_tokens and password_reset_tokens have RLS enabled with zero authenticated/anon policies
-- (service_role backend only; never readable via browser anon/authenticated JWTs).
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;

COMMIT;
