-- =============================================================================
-- DairyGuard 360: Synthetic Non-Production Staging Telemetry Seed
-- Target: Isolated STAGING PostgreSQL database ONLY (after 000 + 001 migrations)
-- Safety:
--   - Non-destructive (no DROP TABLE, no TRUNCATE).
--   - Synthetic telemetry only (zero real consumer emails, phones, or PII).
--   - Does NOT insert local dev password_hash accounts (@dairyguard.local).
--   - Resets plants SERIAL sequence safely after inserting explicit Plant IDs 1 & 2.
-- =============================================================================

BEGIN;

-- 1. Synthetic Plants (id=1 primary staging plant, id=2 multi-plant isolation fixture)
INSERT INTO public.plants (id, name, code, location, daily_capacity_litres)
SELECT 1, 'Alpha Dairy Plant - Sector 4 (Staging)', 'PLANT-STG-01', 'Bengaluru Staging Hub', 50000.0
WHERE NOT EXISTS (SELECT 1 FROM public.plants WHERE id = 1);

INSERT INTO public.plants (id, name, code, location, daily_capacity_litres)
SELECT 2, 'Beta Dairy Plant - Chakan (Staging)', 'PLANT-STG-02', 'Pune Staging Hub', 35000.0
WHERE NOT EXISTS (SELECT 1 FROM public.plants WHERE id = 2);

SELECT setval(
    pg_get_serial_sequence('public.plants', 'id'),
    COALESCE((SELECT MAX(id) FROM public.plants), 1),
    true
);

-- 2. Synthetic Equipment (Plant 1 + Plant 2 isolated fixture)
INSERT INTO public.machines (plant_id, name, code, zone, status, power_rating_kw, current_kw, normal_kw, health_score, operating_state, anomaly_status, temperature_c, last_maintenance, recommended_action)
SELECT 1, 'Chiller Unit A', 'CHILL-A', 'Refrigeration', 'NORMAL', 38.0, 38.0, 38.0, 94.0, 'RUNNING', 'NORMAL', 3.2, '2026-09-12', 'Normal operation; schedule oil filter check'
WHERE NOT EXISTS (SELECT 1 FROM public.machines WHERE plant_id = 1 AND code = 'CHILL-A');

INSERT INTO public.machines (plant_id, name, code, zone, status, power_rating_kw, current_kw, normal_kw, health_score, operating_state, anomaly_status, temperature_c, last_maintenance, recommended_action)
SELECT 1, 'Chiller Unit B', 'CHILL-B', 'Refrigeration', 'NORMAL', 42.0, 42.0, 42.0, 89.0, 'RUNNING', 'NORMAL', 3.6, '2026-09-10', 'Monitor thermal expansion valve pressure'
WHERE NOT EXISTS (SELECT 1 FROM public.machines WHERE plant_id = 1 AND code = 'CHILL-B');

INSERT INTO public.machines (plant_id, name, code, zone, status, power_rating_kw, current_kw, normal_kw, health_score, operating_state, anomaly_status, temperature_c, last_maintenance, recommended_action)
SELECT 1, 'Pasteurizer 1', 'PAST-1', 'Pasteurization Hall', 'NORMAL', 45.0, 45.0, 45.0, 96.0, 'RUNNING', 'NORMAL', 72.5, '2026-09-15', 'Optimal holding temp maintained'
WHERE NOT EXISTS (SELECT 1 FROM public.machines WHERE plant_id = 1 AND code = 'PAST-1');

INSERT INTO public.machines (plant_id, name, code, zone, status, power_rating_kw, current_kw, normal_kw, health_score, operating_state, anomaly_status, temperature_c, last_maintenance, recommended_action)
SELECT 1, 'Pasteurizer 2', 'PAST-2', 'Pasteurization Hall', 'NORMAL', 40.0, 40.0, 40.0, 92.0, 'RUNNING', 'NORMAL', 72.1, '2026-09-14', 'Clean holding tubes on next maintenance window'
WHERE NOT EXISTS (SELECT 1 FROM public.machines WHERE plant_id = 1 AND code = 'PAST-2');

INSERT INTO public.machines (plant_id, name, code, zone, status, power_rating_kw, current_kw, normal_kw, health_score, operating_state, anomaly_status, temperature_c, last_maintenance, recommended_action)
SELECT 1, 'Packaging Line 1', 'PKG-1', 'Packaging Floor', 'NORMAL', 28.0, 28.0, 28.0, 95.0, 'RUNNING', 'NORMAL', 21.0, '2026-09-18', 'Form-fill-seal sealer blades calibrated'
WHERE NOT EXISTS (SELECT 1 FROM public.machines WHERE plant_id = 1 AND code = 'PKG-1');

INSERT INTO public.machines (plant_id, name, code, zone, status, power_rating_kw, current_kw, normal_kw, health_score, operating_state, anomaly_status, temperature_c, last_maintenance, recommended_action)
SELECT 1, 'Packaging Line 2', 'PKG-2', 'Packaging Floor', 'NORMAL', 32.0, 32.0, 32.0, 90.0, 'RUNNING', 'NORMAL', 21.5, '2026-09-16', 'Inspect pouch alignment sensor'
WHERE NOT EXISTS (SELECT 1 FROM public.machines WHERE plant_id = 1 AND code = 'PKG-2');

INSERT INTO public.machines (plant_id, name, code, zone, status, power_rating_kw, current_kw, normal_kw, health_score, operating_state, anomaly_status, temperature_c, last_maintenance, recommended_action)
SELECT 2, 'Plant 2 Isolated Chiller X', 'P2-CHILL-X', 'Refrigeration', 'NORMAL', 30.0, 30.0, 30.0, 97.0, 'RUNNING', 'NORMAL', 3.1, '2026-09-20', 'Plant 2 isolated staging asset'
WHERE NOT EXISTS (SELECT 1 FROM public.machines WHERE plant_id = 2 AND code = 'P2-CHILL-X');

-- 3. Synthetic 30-Day Telemetry Series for Plant 1 (only if empty)
INSERT INTO public.energy_readings (plant_id, timestamp, machine_id, total_kwh, power_factor, peak_load_kw, refrigeration_load_kwh, cleaning_load_kwh, processing_load_kwh, energy_per_litre, is_anomaly)
SELECT
    1,
    (NOW() AT TIME ZONE 'utc') - ((29 - g.d) * INTERVAL '1 day'),
    (SELECT id FROM public.machines WHERE plant_id = 1 AND code = 'CHILL-B' LIMIT 1),
    ROUND((43000.0 * (CASE WHEN g.d = 18 THEN 0.0029 ELSE 0.0021 END))::numeric, 2)::double precision,
    0.95,
    ROUND((43000.0 * (CASE WHEN g.d = 18 THEN 0.0029 ELSE 0.0021 END) * 1.25)::numeric, 1)::double precision,
    ROUND((43000.0 * (CASE WHEN g.d = 18 THEN 0.0029 ELSE 0.0021 END) * 0.45)::numeric, 2)::double precision,
    ROUND((43000.0 * (CASE WHEN g.d = 18 THEN 0.0029 ELSE 0.0021 END) * 0.25)::numeric, 2)::double precision,
    ROUND((43000.0 * (CASE WHEN g.d = 18 THEN 0.0029 ELSE 0.0021 END) * 0.30)::numeric, 2)::double precision,
    (CASE WHEN g.d = 18 THEN 0.0029 ELSE 0.0021 END),
    (g.d = 18)
FROM generate_series(0, 29) AS g(d)
WHERE NOT EXISTS (SELECT 1 FROM public.energy_readings WHERE plant_id = 1);

INSERT INTO public.production_records (plant_id, timestamp, line_name, volume_litres, batch_number, status)
SELECT
    1,
    (NOW() AT TIME ZONE 'utc') - ((29 - g.d) * INTERVAL '1 day'),
    'Production Line A',
    43000.0 + ((g.d % 5) * 900.0),
    'STG-BATCH-D' || LPAD(g.d::text, 2, '0'),
    CASE WHEN g.d = 18 THEN 'ATTENTION' ELSE 'NORMAL' END
FROM generate_series(0, 29) AS g(d)
WHERE NOT EXISTS (SELECT 1 FROM public.production_records WHERE plant_id = 1);

INSERT INTO public.hygiene_inspections (plant_id, timestamp, zone, inspector_name, overall_score, risk_level, status, missed_checks, last_check_time)
SELECT
    1,
    (NOW() AT TIME ZONE 'utc') - ((29 - g.d) * INTERVAL '1 day'),
    CASE (g.d % 5)
        WHEN 0 THEN 'Receiving Dock'
        WHEN 1 THEN 'Pasteurization Hall'
        WHEN 2 THEN 'Packaging Floor'
        WHEN 3 THEN 'Cold Storage'
        ELSE 'Dispatch Bay'
    END,
    'Staging Auditor S. Nair',
    CASE WHEN g.d = 12 THEN 78.5 ELSE 94.5 END,
    CASE WHEN g.d = 12 THEN 'HIGH' ELSE 'LOW' END,
    CASE WHEN g.d = 12 THEN 'WARNING' ELSE 'PASSED' END,
    CASE WHEN g.d = 12 THEN 1 ELSE 0 END,
    TO_CHAR((NOW() AT TIME ZONE 'utc') - ((29 - g.d) * INTERVAL '1 day'), 'YYYY-MM-DD HH24:MI')
FROM generate_series(0, 29) AS g(d)
WHERE NOT EXISTS (SELECT 1 FROM public.hygiene_inspections WHERE plant_id = 1);

INSERT INTO public.packaging_records (plant_id, timestamp, packaging_produced_qty, packaging_type, weight_kg, recovered_qty)
SELECT
    1,
    (NOW() AT TIME ZONE 'utc') - ((29 - g.d) * INTERVAL '1 day'),
    76000,
    'LDPE Pouch 500ml',
    912.0,
    59280
FROM generate_series(0, 29) AS g(d)
WHERE NOT EXISTS (SELECT 1 FROM public.packaging_records WHERE plant_id = 1);

INSERT INTO public.sustainability_scores (plant_id, timestamp, overall_score, energy_score, hygiene_score, waste_score, operations_score, carbon_co2e_tonnes)
SELECT
    1,
    (NOW() AT TIME ZONE 'utc') - ((29 - g.d) * INTERVAL '1 day'),
    CASE WHEN g.d = 18 THEN 74.2 ELSE 88.0 END,
    83.5,
    CASE WHEN g.d = 12 THEN 78.5 ELSE 94.5 END,
    78.2,
    91.0,
    1.82
FROM generate_series(0, 29) AS g(d)
WHERE NOT EXISTS (SELECT 1 FROM public.sustainability_scores WHERE plant_id = 1);

-- 4. Minimal Plant 2 Isolated Baseline Telemetry
INSERT INTO public.energy_readings (plant_id, timestamp, total_kwh, power_factor, peak_load_kw, refrigeration_load_kwh, cleaning_load_kwh, processing_load_kwh, energy_per_litre, is_anomaly)
SELECT 2, (NOW() AT TIME ZONE 'utc'), 64.0, 0.96, 80.0, 28.0, 16.0, 20.0, 0.0018, FALSE
WHERE NOT EXISTS (SELECT 1 FROM public.energy_readings WHERE plant_id = 2);

INSERT INTO public.plant_health_scores (plant_id, timestamp, overall_health, energy_health, hygiene_health, production_health, waste_health, alert_health)
SELECT 2, (NOW() AT TIME ZONE 'utc'), 93.0, 92.0, 95.0, 91.0, 88.0, 96.0
WHERE NOT EXISTS (SELECT 1 FROM public.plant_health_scores WHERE plant_id = 2);

-- 5. Collection Centers, Waste Logs, Checklists, Violations, Corrective Actions, Alerts, Insights, Health Score
INSERT INTO public.collection_centers (plant_id, name, code, daily_target_qty, collected_today_qty, recovery_percentage, consumer_participation_count, status)
SELECT 1, 'Yelahanka Hub', 'CTR-YEL', 12000, 9840, 82.0, 420, 'ACTIVE'
WHERE NOT EXISTS (SELECT 1 FROM public.collection_centers WHERE code = 'CTR-YEL');

INSERT INTO public.collection_centers (plant_id, name, code, daily_target_qty, collected_today_qty, recovery_percentage, consumer_participation_count, status)
SELECT 1, 'Hebbal Center', 'CTR-HEB', 10000, 7400, 74.0, 310, 'BELOW_TARGET'
WHERE NOT EXISTS (SELECT 1 FROM public.collection_centers WHERE code = 'CTR-HEB');

INSERT INTO public.collection_centers (plant_id, name, code, daily_target_qty, collected_today_qty, recovery_percentage, consumer_participation_count, status)
SELECT 1, 'Whitefield Hub', 'CTR-WHI', 15000, 9150, 61.0, 510, 'BELOW_TARGET'
WHERE NOT EXISTS (SELECT 1 FROM public.collection_centers WHERE code = 'CTR-WHI');

INSERT INTO public.collection_centers (plant_id, name, code, daily_target_qty, collected_today_qty, recovery_percentage, consumer_participation_count, status)
SELECT 1, 'Malleswaram Station', 'CTR-MAL', 8000, 7280, 91.0, 280, 'ACTIVE'
WHERE NOT EXISTS (SELECT 1 FROM public.collection_centers WHERE code = 'CTR-MAL');

INSERT INTO public.waste_logs (plant_id, type, qty, unit, status, collection_date, processing_method, recycling_rate_pct)
SELECT 1, 'Plastic Packaging', 120.0, 'kg', 'Recycled', '2026-09-27', 'Mechanical Recycling', 92.0
WHERE NOT EXISTS (SELECT 1 FROM public.waste_logs WHERE plant_id = 1);

INSERT INTO public.hygiene_checklists (inspection_id, item_name, status, notes)
SELECT
    (SELECT id FROM public.hygiene_inspections WHERE plant_id = 1 ORDER BY id DESC LIMIT 1),
    'Surface sanitation & ATP swab',
    'PASS',
    'Staging baseline ATP < 15 RLU'
WHERE NOT EXISTS (SELECT 1 FROM public.hygiene_checklists);

INSERT INTO public.hygiene_violations (plant_id, timestamp, zone, title, description, severity, status)
SELECT 1, (NOW() AT TIME ZONE 'utc') - INTERVAL '6 hours', 'Packaging Floor',
       'Filler Nozzle Micro-Bacterial Film Warning',
       'Staging synthetic ATP audit reading 45 RLU on Filler Nozzle 3.',
       'MEDIUM', 'IN_PROGRESS'
WHERE NOT EXISTS (SELECT 1 FROM public.hygiene_violations WHERE plant_id = 1);

INSERT INTO public.corrective_actions (plant_id, violation_id, issue, area, severity, assigned_to, due_date, status, resolution)
SELECT 1,
       (SELECT id FROM public.hygiene_violations WHERE plant_id = 1 ORDER BY id DESC LIMIT 1),
       'Filler Nozzle 3 Sanitization', 'Packaging Floor', 'MEDIUM', 'QA Staging Lead',
       (NOW() AT TIME ZONE 'utc') + INTERVAL '2 hours', 'IN PROGRESS', 'Steam flush initiated.'
WHERE NOT EXISTS (SELECT 1 FROM public.corrective_actions WHERE plant_id = 1);

INSERT INTO public.alerts (plant_id, category, severity, title, message, affected_target, observed_value, expected_value, deviation, recommended_action, status, assigned_to)
SELECT 1, 'Energy', 'CRITICAL', 'Refrigeration Energy Spike - Chiller Unit B',
       'Chiller Unit B power draw increased 43% above normal operating baseline (62 kW vs 42 kW).',
       'Chiller Unit B', '62.0 kW', '42.0 kW', '+47.6%',
       'Inspect thermal expansion valve and stagger pasteurization load.', 'NEW', 'Plant Manager'
WHERE NOT EXISTS (SELECT 1 FROM public.alerts WHERE plant_id = 1 AND category = 'Energy');

INSERT INTO public.alerts (plant_id, category, severity, title, message, affected_target, observed_value, expected_value, deviation, recommended_action, status, assigned_to)
SELECT 2, 'Equipment', 'LOW', 'Plant 2 Secret Inspection Alert',
       'Restricted to Plant 2 personnel only.', 'Plant 2 Isolated Chiller X',
       '31.0 kW', '30.0 kW', '+3.3%', 'Routine log.', 'NEW', 'Plant Manager'
WHERE NOT EXISTS (SELECT 1 FROM public.alerts WHERE plant_id = 2);

INSERT INTO public.ai_insights (plant_id, category, severity, title, evidence, possible_cause, recommended_action, confidence_score)
SELECT 1, 'ENERGY ANOMALY', 'HIGH', 'Energy consumption increased 23% faster than production output',
       'Observed 11.8 kWh vs Expected 8.2 kWh (+43.9% deviation).',
       'Chiller Array refrigeration load overlapping CIP wash cycles.',
       'Inspect expansion valve and stagger CIP schedule.', 0.94
WHERE NOT EXISTS (SELECT 1 FROM public.ai_insights WHERE plant_id = 1);

INSERT INTO public.plant_health_scores (plant_id, timestamp, overall_health, energy_health, hygiene_health, production_health, waste_health, alert_health)
SELECT 1, (NOW() AT TIME ZONE 'utc'), 89.0, 82.0, 94.8, 88.0, 78.2, 85.0
WHERE NOT EXISTS (SELECT 1 FROM public.plant_health_scores WHERE plant_id = 1);

-- Synthetic anonymous baseline returns (no real consumer accounts or PII)
INSERT INTO public.consumer_returns (plant_id, consumer_user_id, consumer_name, packaging_id, packaging_type, quantity, weight_grams, collection_center, reward_points_earned, co2e_avoided_kg)
SELECT 1, NULL, 'Synthetic Sample Participant 1', 'PKG-STG-9041', 'LDPE Pouch 500ml', 12, 144.0, 'Malleswaram Station', 60, 0.22
WHERE NOT EXISTS (SELECT 1 FROM public.consumer_returns WHERE packaging_id = 'PKG-STG-9041');

COMMIT;
