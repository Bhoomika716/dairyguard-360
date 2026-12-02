# DairyGuard 360 — Project Overview

## Abstract
DairyGuard 360 is an industrial operational intelligence, food-safety compliance, energy-efficiency, and circular packaging platform built for dairy processing facilities. It unifies equipment power monitoring (`kW`), interval electrical energy intensity (`kWh/L`), five-zone hygiene compliance audits, post-consumer packaging recovery tracking, a 9-stage Digital Twin pipeline, a What-If sustainability simulator, **Isolation Forest** multivariate anomaly detection, and **SwarmTwin AI**—a deterministic physics-validated multi-agent decision-support engine secured behind 5-role Role-Based Access Control (RBAC) and PostgreSQL Row-Level Security (RLS).

---

## Problem Statement
Mid-scale and industrial dairy manufacturing facilities suffer from siloed operational telemetry:
1. **Unplanned Thermal & Energy Spikes**: Overlapping Clean-in-Place (CIP) thermal sanitation cycles, pasteurization schedules, and heavy refrigeration loads spike electrical intensity (`kWh/L`) and trigger peak demand tariffs (`INR/kW`).
2. **Delayed Hygiene Incident Visibility**: Fragmented sanitation checklists obscure elevated swab or wash-temperature risks on packaging lines until quality failures arise.
3. **Opaque Post-Consumer Packaging Recovery**: Dairy producers lack a closed-loop link between factory production batches, urban drop-off hubs, and consumer recycling incentives.
4. **Unsafe Unconstrained AI Recommendations**: Generic LLM recommendations can suggest aggressive chiller curtailment or CIP pump throttling that breach statutory Pasteurized Milk Ordinance / HACCP limits (`<= 4.0 °C` bulk milk storage, `>= 72.0 °C` pasteurization hold).

---

## Objectives
- Unify **equipment health, electrical intensity, hygiene audits, waste streams, and circular consumer returns** into one industrial intelligence platform.
- Detect anomalous energy-versus-production intervals using **scikit-learn Isolation Forest** combined with deterministic percentage-deviation baselines.
- Provide **SwarmTwin AI**, enforcing deterministic physical and food-safety veto checks before ranking competing operational interventions.
- Enforce **least-privilege 5-role authentication and multi-plant isolation** across frontend routes, FastAPI JWT/RBAC dependencies, and PostgreSQL RLS policies.

---

## Proposed Solution & System Modules
DairyGuard 360 pairs a **React 19 + TypeScript + Vite** light-industrial interface (`#F5F5F0` / `#176B50`) with a **FastAPI + SQLAlchemy** backend backed by **SQLite** (isolated local demo) or **PostgreSQL/Supabase** (production):

| Module | Primary Purpose | Authorized Roles |
| :--- | :--- | :--- |
| **Platform Overview (`/`)** | Public landing overview displaying aggregate plant health, energy intensity, hygiene, and recovery KPIs | Public |
| **Executive Dashboard** | Composite Plant Health Score (`0–100`), 6 KPI cards with sparklines, Daily Plant Intelligence brief, Top 3 Risks & Opportunities | `plant_manager` |
| **Equipment Intelligence** | Six monitored units across Refrigeration, Pasteurization & Packaging (`current_kw` vs `normal_kw`, deviation %, 7-interval trend) | `plant_manager`, `maintenance_manager` |
| **Energy Intelligence** | Hourly/daily/weekly interval kWh & `kWh/L` intensity, load share, and cached Isolation Forest anomaly logs | `plant_manager`, `maintenance_manager`, `sustainability_manager` |
| **Hygiene & Compliance** | Five-zone sanitation heatmap (`Receiving Dock`, `Pasteurization Hall`, `Packaging Floor`, `Cold Storage`, `Dispatch Bay`) + Corrective Action workflow | `plant_manager`, `quality_manager` |
| **Packaging & Waste** | Recovery rate vs `85.0%` target, collection hub drilldowns with bottlenecks, and factory waste stream logging | `plant_manager`, `sustainability_manager` |
| **Consumer Portal** | Authenticated packaging return registration, personal return history, milestones, and privacy-masked hub leaderboard | `consumer`, `sustainability_manager`, `plant_manager` |
| **Digital Twin** | Interactive 9-stage telemetry pipeline (`production` to `recycling`) synchronized to DB state and active incident simulation | `plant_manager`, `maintenance_manager` |
| **What-If Simulator** | Sensitivity sliders modeling energy, waste, recovery, hygiene risk, carbon delta, and Sustainability Score shifts + saved scenarios | `plant_manager`, `sustainability_manager` |
| **SwarmTwin AI** | Four operational agents (`Hygiene Officer`, `Equipment Engineer`, `Energy Manager`, `Sustainability Manager`) + HACCP/thermal veto checks + utility ranking + run history | `plant_manager` |
| **AI Insights & Advisor** | Diagnostic insights table and drawer assistant answering plant queries from scoped DB telemetry | Staff roles (domain-filtered) |
| **Alerts & Incident Center** | Active incident timeline, deterministic Root-Cause Analysis, and category-scoped `ACKNOWLEDGE` / `ASSIGN` / `RESOLVE` workflow | `plant_manager`, `quality_manager` (`Hygiene`), `maintenance_manager` (`Equipment`/`Energy`) |
| **Analytics & Reports** | Role-scoped period summaries (`daily`, `weekly`, `monthly`, `waste`, `energy`) with CSV export | `plant_manager`, `quality_manager`, `sustainability_manager` |
| **Auth Gateway & Profile** | Login, Consumer-only self-registration, Forgot/Reset Password, Session Expiration, Logout `jti` revocation, and Account Profile | Authenticated / Public |

---

## Innovation
1. **Physics-Gated Multi-Agent AI (`SwarmTwin`)**: Every candidate recommendation (whether from an external LLM or deterministic agent rules) is audited by `PhysicalConstraintEngine` (`swarm_engine.py`); any proposal breaching `max_milk_temp_c` (`4.0 °C`), `min_past_temp_c` (`72.0 °C`), or halting an active CIP wash pump receives status `VETOED` and `utility_score = 0.0`.
2. **Telemetry Freshness Classification**: Automatically flags live telemetry age as `FRESH`, `STALE`, `SIMULATED`, or `MISSING` before trusting decision metrics.
3. **End-to-End Closed-Loop Visibility**: Correlates factory processing loads with urban post-consumer LDPE/HDPE drop-off centers (`Yelahanka Hub`, `Hebbal Center`, `Whitefield Hub`, `Malleswaram Station`).
4. **Dual-Mode Zero-Leak Security**: Identical FastAPI RBAC & plant-scoping logic validates both Supabase Auth JWTs (production) and fail-closed isolated SQLite local dev JWTs (`LOCAL_DEV_JWT`).

---

## Limitations & Future Scope
- **Simulated Telemetry**: All plant readings, carbon avoidance factors, and sustainability indices represent synthetic demonstration data without physical PLC/SCADA/OPC-UA sensors.
- **Decision-Support Only**: DairyGuard 360 performs zero automatic actuation on factory hardware.
- **Hosted Supabase Integration**: Supabase Auth client and PostgreSQL RLS SQL migration are implemented and statically/unit-tested locally, while live hosted Supabase JWKS & Postgres RLS execution require an operator-provisioned staging project.
- **Future Scope**: OPC-UA/MQTT edge gateway ingestion, Redis-backed distributed rate limiting, automated anomaly email/SMS dispatch, and real-time smart collection bin IoT telemetry.
