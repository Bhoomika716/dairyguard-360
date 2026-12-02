# DairyGuard 360 — Technical Documentation

## 1. Project Overview
DairyGuard 360 is a full-stack industrial operations, energy intelligence, food-safety compliance, circular packaging recovery, and simulation platform modeled on **Alpha Dairy Plant, Sector 4 (`PLANT-IND-01`, 50,000 L/day capacity, Bengaluru Industrial Hub)**.
All operational views operate on an isolated local simulation database by default and serve strictly as **decision support** with no actuation of physical industrial machinery.

---

## 2. System Architecture
```
+-------------------------------------------------------------------+
| Frontend (React 19 + TypeScript + Tailwind CSS v4 + Recharts)     |
| Vite Dev Server :3000 (/api -> proxied to 127.0.0.1:8000)         |
+---------------------------------+---------------------------------+
                                  | HTTP/JSON
+---------------------------------v---------------------------------+
| Backend API (FastAPI + Uvicorn :8000)                             |
| - Simulation Engine (telemetry ticks, scenarios, reset)           |
| - Isolation Forest Anomaly Detector (thread-safe hash cache)      |
| - Deterministic AI Advisor (DB-grounded telemetry synthesis)      |
| - SwarmTwin AI Orchestrator (4 agents + physics veto + optional   |
|   NVIDIA Nemotron / OpenAI-compatible gateway + fallback)         |
+---------------------------------+---------------------------------+
                                  | SQLAlchemy 2.0 ORM
+---------------------------------v---------------------------------+
| Database Layer                                                    |
| - Local / QA: SQLite (backend/dairyguard.db via                   |
|   DAIRYGUARD_USE_LOCAL_DB=1)                                      |
| - Cloud Target: Supabase PostgreSQL (DATABASE_URL)                |
+-------------------------------------------------------------------+
```

---

## 3. Frontend Architecture
- **Entry & Shell**: [App.tsx](file:///c:/Users/hbhoo/OneDrive/Desktop/DairyGuard%20360/frontend/src/App.tsx) manages route tabs across 16 views, lazy-loaded module chunks (`React.lazy` + `Suspense`), global polling cadence (`dairyguard_refresh_interval_ms` in `localStorage`), `Header`, `Sidebar`, `DemoControlBar`, `AIAssistantDrawer`, and `OnboardingTour`.
- **Design System**: Warm-neutral canvas (`#F5F5F0`), crisp surface cards (`#FAFAF7`), muted chrome (`#ECEEE9`), forest-green primary accent (`#176B50`), deep forest panel (`#14241E`), semantic tones (`#247A50`, `#A96B16`, `#B63A3A`), typography (`Manrope` headings, `Source Sans 3` UI body, `IBM Plex Mono` telemetry readouts).
- **16 Application Views**: `LandingPage`, `Dashboard`, `EquipmentIntelligence`, `EnergyIntelligence`, `HygieneCompliance`, `PackagingWaste`, `DigitalTwin`, `WhatIfSimulator`, `SwarmTwin`, `AIInsights`, `AlertsCenter`, `ConsumerPortal`, `AnalyticsReports`, `SettingsPage`, `PrivacyPolicy` (Draft), `TermsOfService` (Draft).
- **API Client**: [api.ts](file:///c:/Users/hbhoo/OneDrive/Desktop/DairyGuard%20360/frontend/src/services/api.ts) wraps all REST endpoints with structured error parsing (`parseError`).

---

## 4. Backend Architecture & Database Schema
- **Core Modules**:
  - [main.py](file:///c:/Users/hbhoo/OneDrive/Desktop/DairyGuard%20360/backend/main.py): FastAPI app, CORS middleware, lifespan SQLite auto-seeding, fail-closed `ENABLE_DEMO_CONTROLS` dependency, and REST endpoints.
  - [database.py](file:///c:/Users/hbhoo/OneDrive/Desktop/DairyGuard%20360/backend/database.py): Supports `DAIRYGUARD_USE_LOCAL_DB=1` (isolated `backend/dairyguard.db`) or normalized `postgresql+psycopg2://` Supabase pooler connection.
  - [models.py](file:///c:/Users/hbhoo/OneDrive/Desktop/DairyGuard%20360/backend/models.py): Core tables:
    `plants`, `machines`, `production_records`, `energy_readings`, `hygiene_inspections`, `hygiene_checklists`, `hygiene_violations`, `corrective_actions`, `packaging_records`, `collection_centers`, `waste_logs`, `consumer_returns`, `sustainability_scores`, `plant_health_scores`, `alerts`, `ai_insights`, `simulation_scenarios`, `swarm_simulations`, `swarm_agent_logs`.
  - [schemas.py](file:///c:/Users/hbhoo/OneDrive/Desktop/DairyGuard%20360/backend/schemas.py): Strict Pydantic v2 request/response schemas with numeric bounds and pattern enforcement.
  - [seed.py](file:///c:/Users/hbhoo/OneDrive/Desktop/DairyGuard%20360/backend/seed.py): Populates baseline plant entities and 30 days of historical records; refuses non-SQLite `drop_all` without `DAIRYGUARD_ALLOW_REMOTE_SEED=1`.

---

## 5. Key API Endpoints

| Method & Path | Purpose | Security / Validation Notes |
| :--- | :--- | :--- |
| `GET /` | API health check | Public status JSON |
| `GET /api/dashboard` | KPIs, health score, line statuses, AI summary | Reflects `demo_controls_enabled` |
| `GET /api/risks-and-opportunities` | DB-driven operational risks & efficiency tips | Computed dynamically |
| `GET /api/equipment` | 6 monitored machines + 7-point load trend | Computes `deviation_pct` |
| `GET /api/energy?timeframe=` | `hourly` \| `daily` \| `weekly` readings & anomalies | Runs cached `IsolationForest` |
| `GET /api/hygiene` | 5 zone heatmap scores, violations, checklists | Summarizes missed/failed checks |
| `GET/POST /api/hygiene/corrective-actions`, `PATCH .../{id}` | Create/list/resolve sanitation corrective actions | Validated status & severity patterns |
| `GET /api/waste`, `GET /api/waste/collection-centers`, `GET .../explanation` | Packaging recovery & hub diagnosis | DB-aggregated hub & return metrics |
| `POST /api/waste`, `GET /api/waste/logs` | Log factory waste recycling records | `qty > 0`, unit pattern validated |
| `POST /api/consumer/returns`, `GET /api/consumer/leaderboard` | Register consumer returns & aggregate leaderboard | `1 <= quantity <= 5000` |
| `GET /api/digital-twin` | 9-stage plant pipeline telemetry | Synchronized to DB + incident state |
| `POST /api/simulations`, `POST /api/simulations/save`, `GET /api/simulations/saved` | What-If scenario prediction & persistence | DB-grounded `current_metrics` |
| `GET /api/incident/timeline`, `GET /api/incident/root-cause` | Incident chronology & rule-based RCA | `reasoning_source = DETERMINISTIC_DB_RULES` |
| `GET /api/ai/status`, `POST /api/ai/ask` | Safe server AI config inspection & Q&A | Never exposes keys; 10 topic rules |
| `GET /api/insights`, `GET /api/alerts`, `POST /api/alerts/action`, `POST .../acknowledge\|resolve` | Insights & alert triage workflow | Strict action pattern |
| `GET /api/reports?report_type=&days=` | Period report summary & equipment comparison | Exports `total_energy_kwh` & `total_energy_mwh` |
| `POST /api/swarm/simulations/run`, `GET .../latest`, `GET .../history` | SwarmTwin AI multi-agent simulation | Limits pagination `1 <= limit <= 100` |
| `GET /api/demo/status`, `POST /api/demo/mode`, `/trigger-incident`, `/reset`, `POST /api/simulation/tick` | Controlled demonstration actions | Fail-closed (`403` if `ENABLE_DEMO_CONTROLS != true`); `/reset` locked on non-SQLite |

---

## 6. Machine Learning Implementation (Isolation Forest)
- Implemented in [anomaly_engine.py](file:///c:/Users/hbhoo/OneDrive/Desktop/DairyGuard%20360/backend/anomaly_engine.py) using `sklearn.ensemble.IsolationForest(contamination=0.1, random_state=42)` on 2D multivariate pairs `(estimated_production_litres, total_kwh)` plus a statistical rule (`deviation_pct > 20%` above `0.0017 kWh/L` target).
- **Thread-Safe Dataset Signature Caching**: `ensure_baseline_trained()` hashes canonicalized `(volume, total_kwh)` training tuples with SHA-256 and guards `self.model` updates/reads with `threading.Lock()`. Replacing or mutating existing rows without changing count invalidates the cache immediately; identical polling reads hit the cached model.

---

## 7. Digital Twin & SwarmTwin AI Architecture
- **Digital Twin**: 9 sequential virtual stages (`Raw Intake & Pasteurization` → `Processing & Homogenization` → `CIP Cleaning Station` → `Packaging Rigs` → `Cold Storage & Refrigeration Array` → `Fleet Distribution` → `Consumer Retail & Return Touchpoints` → `Collection Center Network` → `Circular Polymer Recycling Facility`).
- **SwarmTwin AI** ([swarm_engine.py](file:///c:/Users/hbhoo/OneDrive/Desktop/DairyGuard%20360/backend/swarm_engine.py)):
  1. **Telemetry Freshness Check**: Labels DB readings as `FRESH`, `STALE`, `MISSING`, or `SIMULATED` against `telemetry_freshness_threshold_hours`.
  2. **4 Operational Agents**: `Hygiene Officer` (default 40%), `Equipment Engineer` (30%), `Energy Manager` (20%), `Sustainability Manager` (10%).
  3. **Execution Modes**:
     - `DETERMINISTIC_RULES`: Used when neither `NEMOTRON_API_KEY` nor `OPENAI_API_KEY` is configured.
     - `HYBRID_LLM`: Used when an external key is configured and 4 proposals pass strict numeric/JSON schema validation (`parse_and_validate_numeric`, rejecting strings, booleans, `NaN`, `Inf`, out-of-bounds values).
     - `FALLBACK_MODE`: Activated automatically on timeout (`5.0s`), HTTP errors (`401/403/404/429`), invalid JSON, or invalid parameters.
  4. **Deterministic Physics & Constraint Veto (`PhysicalConstraintEngine`)**: Every proposal (including LLM output) undergoes deterministic checks:
     - **Bulk Milk Thermal Drift**: $dT = \frac{(Q_{\text{inflow}} + 0.4 \cdot Q_{\text{ambient}} - Q_{\text{cool}}) \cdot \Delta t}{m_{\text{milk}} \cdot c_p}$, vetoed (`0` utility) if $T_{\text{final}} > T_{\max}$ (default `4.0 C`).
     - **Pasteurizer HTST Hold**: $T_{\text{past}} = 72.5 - 0.45 \cdot \text{curtail\_pct}$, vetoed if $T_{\text{past}} < T_{\min}$ (default `72.0 C`).
     - **CIP Pump Cavitation**: Vetoed if active CIP throttling flag is set.

---

## 8. Sustainability & Operational Calculation Audit

| Metric | Formula | Inputs & Units | Data Source | Configurable / Fixed Assumptions & Limitations |
| :--- | :--- | :--- | :--- | :--- |
| **Energy Intensity** | `total_kwh / production_litres` | `total_kwh` (kWh), `production_litres` (L) → `kWh/L` | `EnergyReading`, `ProductionRecord` | Target baseline `0.0017 kWh/L`. All interval energy totals are in `kWh` (1 MWh = 1,000 kWh). |
| **Packaging Recovery Rate** | `(sum(collected_today_qty) / sum(daily_target_qty)) * 100` | Daily hub units → `%` | `CollectionCenter` | Target `85.0%`. Measures returned units vs hub collection target. |
| **Consumer CO2e Avoided** | `(quantity * unit_weight_g / 1000) * 1.5` | `quantity`, type weight (`LDPE=12g`, `HDPE=42g`, `Glass/Other=300g`) → `kg CO2e` | `ConsumerReturn` | Fixed `1.5 kg CO2e / kg` emission savings assumption; estimated savings, not verified offset credit. |
| **Plant Health Score** | `0.5 * sust + 0.3 * hygiene + 0.2 * (85 if normal else 60)` | Dimensionless `0–100` indices | `SimulationEngine` & `PlantHealthScore` | Clamped `[40, 100]` during ticks; synthetic composite indicator. |
| **Sustainability Score** | `100 - ((e_per_l - 0.0017) * 25000) - (100 - hyg)*0.5 - (85 - rec)*0.8` | `e_per_l` (`kWh/L`), `hyg` (`%`), `rec` (`%`) → `0–100` | `SimulationEngine` & `SustainabilityScore` | Clamped `[50, 100]`; weighted penalty model for simulated demonstration. |
| **Hygiene Compliance** | Mean of 5 monitored zone inspection scores | 5 zone scores (`%`) → `%` | `HygieneInspection`, `HygieneViolation` | Active incident forces Packaging Floor ≤ `78.5%`; open violations cap zone ≤ `84.0%`. |
| **Equipment Health** | `base_health - (dev_pct * 0.5)` when `deviation_pct > 20%` | `current_kw` (kW), `normal_kw` (kW) → `0–100` | `Machine` | Instantaneous power in `kW` cleanly separated from interval energy in `kWh`. |
| **What-If Projections** | Linear sensitivity coefficients over current DB baseline (`prod_pct`, `clean_pct`, `eff_pct`, `rec_pct`, `recy_pct`) | `%` & cycles/day deltas | `/api/simulations` + DB baseline | Linearized operational sensitivity model; predictions are non-certified estimates. |
| **SwarmTwin Cost & Carbon** | `(kw_cut * demand_penalty_inr_kw) + (kw_cut * duration_h * tariff_inr_kwh)` & `kwh_saved * 0.82` | `kW`, `h`, `INR/kWh`, `INR/kW` | `SwarmRunRequestSchema` | Configurable tariff (`₹9.50/kWh`), demand penalty (`₹350/kW`), grid factor `0.82 kg CO2e/kWh` (CEA baseline). |
| **SwarmTwin Utility Rank** | `sum(w_i * s_i)` (`s_hyg`, `s_equip`, `s_energy`, `s_sust`) | Normalized weights (`sum=1`), sub-scores `0–100` | `SwarmOrchestrator` | Any `VETOED` or `UNVERIFIED` proposal strictly receives `0.0` utility. |

---

## 9. Local Setup, Environment & Demonstration Guide

### Local Startup (Isolated SQLite)
1. **Backend**:
   ```powershell
   cd "c:\Users\hbhoo\OneDrive\Desktop\DairyGuard 360"
   $env:DAIRYGUARD_USE_LOCAL_DB="1"
   $env:ENABLE_DEMO_CONTROLS="true"
   python -m uvicorn main:app --app-dir backend --host 127.0.0.1 --port 8000
   ```
2. **Frontend**:
   ```powershell
   npm --prefix frontend run dev -- --host 127.0.0.1 --port 3000
   ```

### Verification Commands
- Backend tests: `python backend\test_workflows.py`, `python backend\test_swarm.py`, `python backend\test_cors.py`
- Frontend lint & build: `npm --prefix frontend run lint`, `npm --prefix frontend run build`

### Recommended Academic / Industrial Evaluation Sequence
1. Start at `/` (`Landing Page`) to inspect live hydrated KPIs, interactive 9-stage Digital Twin preview, and What-If sliders.
2. Click **Launch Live Dashboard** and review baseline `Plant Health Score (89/100)` and `DAILY PLANT INTELLIGENCE`.
3. Click **Energy Spike** in the Demo Control Bar → inspect `Alerts Center` → inspect `Equipment Intelligence` (`Chiller Unit B` load spike) and `Energy Intelligence` (`IsolationForest` anomaly log).
4. Open **AI Advisor** drawer and query root cause or recommended corrective actions.
5. Open **SwarmTwin AI** → run simulation → show deterministic `VETOED` (`Energy Manager` 35% chiller cut exceeding 4.0°C) alongside `PASSED` consensus ranking.
6. Trigger **Hygiene Breach** → open **Hygiene & Compliance** → create & resolve a Corrective Action.
7. Open **Packaging & Waste** + **Consumer Portal** → submit return & verify live leaderboard update; open **Analytics & Reports** and export CSV.
8. Click **Reset Plant** to restore healthy baseline telemetry.

---

## 10. Known Limitations & Future Deployment Checklist
- **Known Limitations**: Simulated telemetry only; no physical PLC/SCADA connection; isolated local authentication verified via `LOCAL_DEV_JWT` mode (and HS256 unit test mock for `SUPABASE_AUTH`) while live external Supabase Auth project credentials/JWKS endpoints remain untested until owner provisioning; optional LLM mode (`HYBRID_LLM`) validated with mocked responses while no live external API key is provisioned; legal Privacy/Terms pages are marked `(Draft)`.
- **Deployment Readiness Checklist (DO NOT RUN WITHOUT APPROVAL)**:
  1. Provision Supabase Auth (`SUPABASE_URL`, `SUPABASE_JWT_SECRET` or JWKS, `SUPABASE_ANON_KEY`) and apply `backend/migrations/001_auth_rbac_rls.sql` cleanly in a staging Supabase project first.
  2. Set `ENVIRONMENT=production` and `ENABLE_DEMO_CONTROLS=false` on production Render backend (`LOCAL_DEV_JWT` automatically disables fail-closed outside isolated SQLite development).
  3. Finalize legal entity/contact/retention details in Privacy Policy and Terms of Service.
  4. Configure production `DATABASE_URL` (Supabase Session Pooler), `FRONTEND_URL`, and server-only secrets.
  5. Deploy backend (Render) and frontend (Vercel) only after explicit owner authorization.

---

## 11. Authentication, 5-Role RBAC & Row-Level Security (Phase 4)

### Dual-Mode Authentication Engine (`backend/auth.py` & `frontend/src/services/authClient.ts`)
- **`SUPABASE_AUTH` mode** (activated when `SUPABASE_URL` + `SUPABASE_JWT_SECRET`/`SUPABASE_JWKS_URL`/`SUPABASE_ANON_KEY` are configured): verifies HS256/RS256/ES256 JWTs (`exp`, `iss`, `aud`), blocks `alg=none`, and assigns `'consumer'` (`plant_id=NULL`) on first login for self-registered users.
- **`LOCAL_DEV_JWT` mode** (enabled **only** in isolated SQLite development/test environments when `ENVIRONMENT` is non-production and `DISABLE_LOCAL_DEV_AUTH` is unset/false): issues HS256 JWTs signed with ephemeral or `LOCAL_JWT_SECRET` and PBKDF2-HMAC-SHA256 (`310,000` iterations) password hashes stored in `user_profiles`, supporting `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` (`revoked_tokens` `jti` denylist), `/api/auth/forgot-password`, `/api/auth/reset-password`, `/api/auth/me`, and `/api/auth/profile`.
- **Fail-Closed Guard**: `is_local_dev_auth_enabled()` refuses `LOCAL_DEV_JWT` login, registration, password reset, and token verification (`403`/`503`) if `ENVIRONMENT=production`, `DISABLE_LOCAL_DEV_AUTH=true`, or the database dialect is non-SQLite.

### Role-Based Access Control (5 Canonical Roles)
| Role Code | Scope | Authorized Modules & Endpoints |
| :--- | :--- | :--- |
| `plant_manager` | Assigned `plant_id` | Full operational command center (`/api/dashboard`, `/api/risks-and-opportunities`, `/api/equipment`, `/api/energy`, `/api/hygiene`, `/api/waste`, `/api/digital-twin`, `/api/simulations`, `/api/swarm/*`, `/api/insights`, `/api/alerts/*`, `/api/reports`, `/api/ai/*`, `/api/consumer/*`, and non-production `/api/demo/*`). |
| `quality_manager` | Assigned `plant_id` | Hygiene & food safety audits (`/api/hygiene*`), `Hygiene`-category alerts only (`/api/alerts*`), hygiene-scoped AI (`/api/ai/*`), and `daily`/`monthly` reports (`/api/reports`). |
| `maintenance_manager` | Assigned `plant_id` | Equipment health (`/api/equipment`), energy intensity (`/api/energy`), Digital Twin (`/api/digital-twin`), `Equipment`/`Energy` insights & alerts (`/api/insights`, `/api/alerts*`), incident diagnostics (`/api/incident/*`), and asset-scoped AI (`/api/ai/*`). |
| `sustainability_manager` | Assigned `plant_id` | Energy (`/api/energy`), packaging recovery & waste logs (`/api/waste*`), What-If Simulator (`/api/simulations*`), sustainability-scoped AI (`/api/ai/*`), consumer return logs (`/api/consumer/*`), and `weekly`/`waste`/`energy` reports. |
| `consumer` | Self (`consumer_user_id`) | Public overview (`/api/public/overview`), drop-off centers (`/api/consumer/centers`), own return registration & personal history (`/api/consumer/returns`, `/api/consumer/my-returns`, `/api/consumer/returns/{id}`), anonymized leaderboard (`/api/consumer/leaderboard`), and own profile (`/api/auth/me`, `/api/auth/profile`). Strictly blocked (`403`) from all plant telemetry. |

### Database Migration & RLS (`backend/migrations/001_auth_rbac_rls.sql`)
- Creates `user_profiles`, `revoked_tokens`, `password_reset_tokens`, adds `plant_id` FKs across 15 operational tables + `consumer_returns`, and adds `consumer_user_id` FK on `consumer_returns`.
- Enables PostgreSQL Row Level Security (`ENABLE ROW LEVEL SECURITY`) on all 22 public tables with `SECURITY DEFINER` helpers (`dg_current_role()`, `dg_current_plant_id()`) and `trg_prevent_role_escalation` trigger blocking self-service `role` or `plant_id` tampering.
- Security suite verification command (uses isolated in-memory SQLite, zero external secrets):
  ```powershell
  python backend\test_security.py
  python backend\test_workflows.py
  python backend\test_swarm.py
  python backend\test_cors.py
  ```
