# DairyGuard 360 — Project Viva & Technical Q&A Preparation

## 1. Architecture & Design Questions

**Q1: What problem does DairyGuard 360 solve in plain terms?**
- **Simple Answer**: It gives a dairy plant manager one unified workspace to catch machine power waste, sanitation risks, and packaging losses early, plus an AI assistant that recommends safe fixes without spoiling milk.
- **Technical Answer**: It correlates equipment load (`kW`), energy intensity (`kWh/L`), HACCP zone sanitation audits, and urban collection-hub recovery metrics in FastAPI + SQLAlchemy, using scikit-learn `IsolationForest` and a deterministic physics-gated multi-agent optimizer (`SwarmTwin AI`) protected by JWT/RBAC and PostgreSQL RLS.

**Q2: Why separate the frontend into lazy-loaded chunks and local font fallbacks?**
- **Technical Answer**: In Phase 5 we lazy-loaded `LandingPage`, `Dashboard`, `AuthPages`, drawers, and domain pages, and separated `vendor-react`, `vendor-supabase`, and `vendor-charts` (`recharts`) in `vite.config.ts`. That dropped the entry `index` bundle from `558.70 kB` to `51.53 kB` (`90.8%` reduction) with zero Vite chunk warnings. Removing external `fonts.googleapis.com` links eliminated offline DNS `ERR_NAME_NOT_RESOLVED` console errors during air-gapped evaluations.

---

## 2. Machine Learning & Isolation Forest Questions

**Q3: How does Isolation Forest detect energy anomalies in DairyGuard 360?**
- **Simple Answer**: Instead of using only a fixed electricity limit, it compares how much electricity the factory used against how many litres of milk were processed, catching unusual combinations automatically.
- **Technical Answer**: `anomaly_engine.py` trains `sklearn.ensemble.IsolationForest(contamination=0.1, random_state=42)` on historical 2D `(production_volume_litres, total_kwh)` vectors (`>= 10` samples). It combines `predict() == -1` outliers (`confidence >= 0.92`) with a statistical rule flagging `> +20%` deviation over `0.0017 kWh/L`.

**Q4: Why did you add SHA-256 dataset signature caching around Isolation Forest?**
- **Technical Answer**: Re-fitting `IsolationForest` on every 5-second dashboard poll wastes CPU, whereas naive boolean flags (`if is_fitted`) serve stale models if telemetry values change. Computing a canonical SHA-256 digest of ordered `(volume, kwh)` pairs under `threading.Lock` avoids redundant retraining on identical data while invalidating immediately upon any row insert or mutation.

---

## 3. SwarmTwin AI & Digital Twin Questions

**Q5: What makes SwarmTwin AI safer than asking ChatGPT or a generic LLM for factory advice?**
- **Simple Answer**: A generic AI might tell you to turn off chillers by 35% to save money, which would spoil raw milk. SwarmTwin runs physics and food-safety checks that automatically reject any unsafe suggestion with a score of zero.
- **Technical Answer**: Every proposal—even from `HYBRID_LLM`—must pass `parse_and_validate_numeric()` (rejecting non-finite/string payloads) and `PhysicalConstraintEngine.evaluate_proposal()`. Proposals breaching `final_milk_temp_c <= 4.0 °C`, `pasteurizer_temp_c >= 72.0 °C`, or curtailing active CIP pumps are strictly labeled `VETOED` with `utility_score = 0.0`, and telemetry age (`FRESH`/`STALE`/`MISSING`/`SIMULATED`) is flagged explicitly.

**Q6: Does DairyGuard 360 automatically control plant chillers or boilers?**
- **Answer**: No. All modules operate strictly in **decision-support-only** mode with explicit operator-approval workflows.

---

## 4. Authentication, RBAC & Security Questions

**Q7: How do you prevent a Consumer or Quality Manager from switching roles in the browser or API?**
- **Simple Answer**: Even if someone edits frontend code or sends fake API requests, the backend checks their cryptographically signed JWT and looks up their real role stored in the server database.
- **Technical Answer**: FastAPI enforces `verify_jwt_token` (algorithm allowlist blocking `alg=none`, `exp`, `iss`, `aud`), `revoked_tokens` `jti` checks, `require_roles(...)`, `resolve_user_plant_id()` cross-plant blocks (`403`), and explicit rejections (`403`) if `POST /api/auth/register` or `PATCH /api/auth/profile` passes `role` or `plant_id`. At the database layer, `001_auth_rbac_rls.sql` adds `ENABLE ROW LEVEL SECURITY` on all 22 tables plus `trg_prevent_role_escalation` trigger reading `dg_current_role()` from `public.user_profiles`.

**Q8: Can local demonstration login accounts leak into production?**
- **Answer**: No. Both `is_local_dev_auth_enabled()` in `auth.py`, `seed_database()` in `seed.py`, and `is_demo_controls_enabled()` fail closed (`403`/`503`/`RuntimeError`) when `ENVIRONMENT=production` or when connected to a non-SQLite PostgreSQL database.

---

## 5. Sustainability & Limitations Questions

**Q9: Are the CO2e numbers real metered measurements?**
- **Answer**: No—clearly labeled simulated estimates. Plant SwarmTwin carbon savings use an `0.82 kg CO2e/kWh` CEA grid emission assumption, and consumer packaging avoidance uses assumed unit polymer weights (`LDPE=12g`, `HDPE=42g`, `Glass=300g`) multiplied by `1.5 kg CO2e/kg`. Real industrial deployment would ingest calibrated energy meters, SCADA tags, and certified LCA factors.
