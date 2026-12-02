-- =============================================================================
-- DairyGuard 360: Staging Baseline PostgreSQL Schema (Atomic Initialization)
-- Target: Empty Non-Production Staging PostgreSQL / Supabase Database ONLY
-- Purpose:
--   1. Creates all 22 tables matching backend/models.py inside a single atomic
--      transaction (BEGIN ... COMMIT).
--   2. Enables Row Level Security (ENABLE ROW LEVEL SECURITY) on every table
--      AND revokes all table/sequence privileges from `anon` BEFORE COMMIT so
--      zero tables are ever exposed to unauthorized users during setup.
--   3. Follow immediately with 001_auth_rbac_rls.sql and 003_post_migration_verification.sql.
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.plants (
    id SERIAL PRIMARY KEY,
    name VARCHAR DEFAULT 'Alpha Dairy Plant - Sector 4',
    code VARCHAR DEFAULT 'PLANT-IND-01',
    location VARCHAR DEFAULT 'Bengaluru Industrial Hub',
    daily_capacity_litres DOUBLE PRECISION DEFAULT 50000.0,
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (NOW() AT TIME ZONE 'utc')
);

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

CREATE TABLE IF NOT EXISTS public.revoked_tokens (
    jti VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.password_reset_tokens (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.machines (
    id SERIAL PRIMARY KEY,
    plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id),
    name VARCHAR,
    code VARCHAR,
    zone VARCHAR,
    status VARCHAR DEFAULT 'NORMAL',
    power_rating_kw DOUBLE PRECISION DEFAULT 45.0,
    current_kw DOUBLE PRECISION DEFAULT 45.0,
    normal_kw DOUBLE PRECISION DEFAULT 45.0,
    health_score DOUBLE PRECISION DEFAULT 95.0,
    operating_state VARCHAR DEFAULT 'RUNNING',
    anomaly_status VARCHAR DEFAULT 'NORMAL',
    temperature_c DOUBLE PRECISION,
    last_maintenance VARCHAR DEFAULT '2026-09-15',
    recommended_action TEXT
);

CREATE TABLE IF NOT EXISTS public.production_records (
    id SERIAL PRIMARY KEY,
    plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id),
    timestamp TIMESTAMP WITHOUT TIME ZONE DEFAULT (NOW() AT TIME ZONE 'utc'),
    line_name VARCHAR DEFAULT 'Production Line A',
    volume_litres DOUBLE PRECISION,
    batch_number VARCHAR,
    status VARCHAR DEFAULT 'NORMAL'
);

CREATE TABLE IF NOT EXISTS public.energy_readings (
    id SERIAL PRIMARY KEY,
    plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id),
    timestamp TIMESTAMP WITHOUT TIME ZONE DEFAULT (NOW() AT TIME ZONE 'utc'),
    machine_id INTEGER REFERENCES public.machines(id),
    total_kwh DOUBLE PRECISION,
    power_factor DOUBLE PRECISION DEFAULT 0.95,
    peak_load_kw DOUBLE PRECISION,
    refrigeration_load_kwh DOUBLE PRECISION,
    cleaning_load_kwh DOUBLE PRECISION,
    processing_load_kwh DOUBLE PRECISION,
    energy_per_litre DOUBLE PRECISION,
    is_anomaly BOOLEAN DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS public.hygiene_inspections (
    id SERIAL PRIMARY KEY,
    plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id),
    timestamp TIMESTAMP WITHOUT TIME ZONE DEFAULT (NOW() AT TIME ZONE 'utc'),
    zone VARCHAR,
    inspector_name VARCHAR,
    overall_score DOUBLE PRECISION,
    risk_level VARCHAR DEFAULT 'LOW',
    status VARCHAR DEFAULT 'PASSED',
    missed_checks INTEGER DEFAULT 0,
    last_check_time VARCHAR
);

CREATE TABLE IF NOT EXISTS public.hygiene_checklists (
    id SERIAL PRIMARY KEY,
    inspection_id INTEGER REFERENCES public.hygiene_inspections(id),
    item_name VARCHAR,
    status VARCHAR,
    notes TEXT
);

CREATE TABLE IF NOT EXISTS public.hygiene_violations (
    id SERIAL PRIMARY KEY,
    plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id),
    timestamp TIMESTAMP WITHOUT TIME ZONE DEFAULT (NOW() AT TIME ZONE 'utc'),
    zone VARCHAR,
    title VARCHAR,
    description TEXT,
    severity VARCHAR DEFAULT 'MEDIUM',
    status VARCHAR DEFAULT 'OPEN'
);

CREATE TABLE IF NOT EXISTS public.corrective_actions (
    id SERIAL PRIMARY KEY,
    plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id),
    violation_id INTEGER REFERENCES public.hygiene_violations(id),
    issue VARCHAR,
    area VARCHAR,
    severity VARCHAR,
    assigned_to VARCHAR,
    due_date TIMESTAMP WITHOUT TIME ZONE,
    status VARCHAR DEFAULT 'OPEN',
    resolution TEXT,
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (NOW() AT TIME ZONE 'utc')
);

CREATE TABLE IF NOT EXISTS public.packaging_records (
    id SERIAL PRIMARY KEY,
    plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id),
    timestamp TIMESTAMP WITHOUT TIME ZONE DEFAULT (NOW() AT TIME ZONE 'utc'),
    packaging_produced_qty INTEGER,
    packaging_type VARCHAR,
    weight_kg DOUBLE PRECISION,
    recovered_qty INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.collection_centers (
    id SERIAL PRIMARY KEY,
    plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id),
    name VARCHAR,
    code VARCHAR,
    daily_target_qty INTEGER,
    collected_today_qty INTEGER,
    recovery_percentage DOUBLE PRECISION,
    consumer_participation_count INTEGER,
    status VARCHAR DEFAULT 'ACTIVE'
);

CREATE TABLE IF NOT EXISTS public.waste_logs (
    id SERIAL PRIMARY KEY,
    plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id),
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (NOW() AT TIME ZONE 'utc'),
    type VARCHAR,
    qty DOUBLE PRECISION,
    unit VARCHAR DEFAULT 'kg',
    status VARCHAR DEFAULT 'Scheduled',
    collection_date VARCHAR,
    processing_method VARCHAR DEFAULT 'Recycling Plant',
    recycling_rate_pct DOUBLE PRECISION DEFAULT 85.0
);

CREATE TABLE IF NOT EXISTS public.consumer_returns (
    id SERIAL PRIMARY KEY,
    plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id),
    consumer_user_id VARCHAR(64) REFERENCES public.user_profiles(id),
    timestamp TIMESTAMP WITHOUT TIME ZONE DEFAULT (NOW() AT TIME ZONE 'utc'),
    consumer_name VARCHAR DEFAULT 'Eco Citizen',
    packaging_id VARCHAR,
    packaging_type VARCHAR,
    quantity INTEGER,
    weight_grams DOUBLE PRECISION,
    collection_center VARCHAR,
    reward_points_earned INTEGER,
    co2e_avoided_kg DOUBLE PRECISION
);

CREATE TABLE IF NOT EXISTS public.alerts (
    id SERIAL PRIMARY KEY,
    plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id),
    timestamp TIMESTAMP WITHOUT TIME ZONE DEFAULT (NOW() AT TIME ZONE 'utc'),
    category VARCHAR,
    severity VARCHAR,
    title VARCHAR,
    message TEXT,
    affected_target VARCHAR,
    observed_value VARCHAR,
    expected_value VARCHAR,
    deviation VARCHAR,
    recommended_action TEXT,
    status VARCHAR DEFAULT 'NEW',
    assigned_to VARCHAR
);

CREATE TABLE IF NOT EXISTS public.ai_insights (
    id SERIAL PRIMARY KEY,
    plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id),
    timestamp TIMESTAMP WITHOUT TIME ZONE DEFAULT (NOW() AT TIME ZONE 'utc'),
    category VARCHAR,
    severity VARCHAR,
    title VARCHAR,
    evidence TEXT,
    possible_cause TEXT,
    recommended_action TEXT,
    confidence_score DOUBLE PRECISION DEFAULT 0.92
);

CREATE TABLE IF NOT EXISTS public.sustainability_scores (
    id SERIAL PRIMARY KEY,
    plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id),
    timestamp TIMESTAMP WITHOUT TIME ZONE DEFAULT (NOW() AT TIME ZONE 'utc'),
    overall_score DOUBLE PRECISION,
    energy_score DOUBLE PRECISION,
    hygiene_score DOUBLE PRECISION,
    waste_score DOUBLE PRECISION,
    operations_score DOUBLE PRECISION,
    carbon_co2e_tonnes DOUBLE PRECISION
);

CREATE TABLE IF NOT EXISTS public.plant_health_scores (
    id SERIAL PRIMARY KEY,
    plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id),
    timestamp TIMESTAMP WITHOUT TIME ZONE DEFAULT (NOW() AT TIME ZONE 'utc'),
    overall_health DOUBLE PRECISION,
    energy_health DOUBLE PRECISION,
    hygiene_health DOUBLE PRECISION,
    production_health DOUBLE PRECISION,
    waste_health DOUBLE PRECISION,
    alert_health DOUBLE PRECISION
);

CREATE TABLE IF NOT EXISTS public.simulation_scenarios (
    id SERIAL PRIMARY KEY,
    plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id),
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (NOW() AT TIME ZONE 'utc'),
    name VARCHAR DEFAULT 'Custom Scenario',
    production_volume_change_pct DOUBLE PRECISION,
    cleaning_frequency_change DOUBLE PRECISION,
    energy_efficiency_change_pct DOUBLE PRECISION,
    packaging_recovery_change_pct DOUBLE PRECISION,
    recycling_rate_change_pct DOUBLE PRECISION,
    predicted_energy_kwh_pct DOUBLE PRECISION,
    predicted_waste_qty_pct DOUBLE PRECISION,
    predicted_recovery_rate_pct DOUBLE PRECISION,
    predicted_hygiene_risk_pct DOUBLE PRECISION,
    predicted_carbon_impact_pct DOUBLE PRECISION,
    predicted_sustainability_score_change DOUBLE PRECISION,
    ai_explanation TEXT
);

CREATE TABLE IF NOT EXISTS public.swarm_simulations (
    id SERIAL PRIMARY KEY,
    plant_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.plants(id),
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT (NOW() AT TIME ZONE 'utc'),
    scenario_type VARCHAR DEFAULT 'ENERGY_SPIKE',
    status VARCHAR DEFAULT 'COMPLETED',
    runtime_ms DOUBLE PRECISION DEFAULT 0.0,
    reasoning_source VARCHAR DEFAULT 'HYBRID_LLM',
    is_fallback BOOLEAN DEFAULT FALSE,
    baseline_kwh DOUBLE PRECISION,
    spike_kwh DOUBLE PRECISION,
    peak_demand_kw DOUBLE PRECISION,
    ambient_temp_c DOUBLE PRECISION DEFAULT 32.0,
    electricity_tariff_inr DOUBLE PRECISION DEFAULT 9.5,
    demand_penalty_inr_kw DOUBLE PRECISION DEFAULT 350.0,
    telemetry_status VARCHAR DEFAULT 'FRESH',
    weights_json TEXT,
    selected_intervention VARCHAR,
    executive_summary TEXT,
    is_validated BOOLEAN DEFAULT TRUE,
    uncertainty_level VARCHAR DEFAULT 'LOW',
    assumptions_json TEXT,
    demand_reduction_kw DOUBLE PRECISION DEFAULT 0.0,
    energy_reduction_pct DOUBLE PRECISION DEFAULT 0.0,
    cost_savings_inr DOUBLE PRECISION DEFAULT 0.0,
    carbon_avoided_kg DOUBLE PRECISION DEFAULT 0.0,
    final_milk_temp_c DOUBLE PRECISION DEFAULT 3.8,
    pasteurizer_temp_c DOUBLE PRECISION DEFAULT 72.2,
    hygiene_score_final DOUBLE PRECISION DEFAULT 98.0,
    equipment_stress_delta DOUBLE PRECISION DEFAULT -10.0
);

CREATE TABLE IF NOT EXISTS public.swarm_agent_logs (
    id SERIAL PRIMARY KEY,
    simulation_id INTEGER REFERENCES public.swarm_simulations(id) ON DELETE CASCADE,
    agent_role VARCHAR,
    proposal_title VARCHAR,
    parameters_json TEXT,
    rationale TEXT,
    risks TEXT,
    trade_offs TEXT,
    constraint_status VARCHAR DEFAULT 'PASSED',
    veto_reason TEXT,
    calculated_milk_temp_c DOUBLE PRECISION,
    calculated_demand_reduction_kw DOUBLE PRECISION,
    utility_score DOUBLE PRECISION DEFAULT 0.0,
    rank INTEGER DEFAULT 0
);

-- Enable RLS immediately in the same transaction so no table commits unguarded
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

-- Default-deny anonymous table/sequence privileges in public schema
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;

COMMIT;
