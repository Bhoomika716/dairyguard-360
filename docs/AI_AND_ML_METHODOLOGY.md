# DairyGuard 360 — AI & Machine Learning Methodology

## 1. Multivariate Energy Anomaly Detection (`backend/anomaly_engine.py`)

### Feature Selection & Model Configuration
- **Algorithm**: `sklearn.ensemble.IsolationForest(contamination=0.1, random_state=42)`
- **Input Feature Vector**: Two-dimensional numeric pairs `(production_volume_litres, total_kwh)` extracted across historical `EnergyReading` rows ordered chronologically for the scoped `plant_id`.
- **Training Window**: Requires at least `10` interval samples (`len(historical_energy_data) >= 10`) before fitting the ensemble.

### Thread-Safe SHA-256 Dataset Caching
To avoid retraining `IsolationForest` on every `/api/energy` poll without risking stale models when telemetry rows change:
- `_compute_signature()` serializes `round(vol, 3):round(kwh, 4)` across all ordered training samples into a deterministic **SHA-256 hex digest**.
- `ensure_baseline_trained()` acquires `self._lock`:
  - **Cache Hit**: If `is_fitted` and `_dataset_signature == sig`, reuses the fitted model in memory (`cache_hits += 1`).
  - **Cache Miss**: If data changes (row added or existing value mutated), trains a fresh `IsolationForest` outside/before swap under `self._lock` and updates `_dataset_signature` (`cache_misses += 1`).

### Dual Detection Criteria (Statistical + ML)
In `detect_energy_anomaly(production_litres, total_kwh, baseline_avg_kwh_per_l=0.0017)`:
1. **Physics Baseline Rule**: Computes `expected_kwh = production_litres * 0.0017` and `deviation_pct = ((total_kwh - expected_kwh) / expected_kwh) * 100`. Flags anomaly if `deviation_pct > 20.0%`.
2. **Isolation Forest Runtime Scoring**: Calls `fitted_model.predict([[production_litres, total_kwh]])`. If `pred[0] == -1`, flags anomaly (`confidence >= 0.92`).
3. **Severity Tiers**:
   - `CRITICAL`: `deviation_pct > 35%`
   - `HIGH`: `deviation_pct > 20%`
   - `LOW`: otherwise

---

## 2. Role-Scoped AI Plant Advisor (`backend/ai_advisor.py`)
- **Reasoning Mode**: `DETERMINISTIC_DB_RULES` (`is_llm_generated: False`) — synthesizes operational answers, root-cause diagnostics, and the `DAILY PLANT INTELLIGENCE` banner strictly from live database queries filtered by `plant_id`.
- **RBAC Domain Filtering**: `answer_question(question, db, plant_id, role)` restricts queried tables and response branches to each role's permitted domains:
  - `plant_manager`: full 10-domain coverage (root cause, actions, equipment, energy, hygiene, waste, packaging, alerts, sustainability, overview)
  - `quality_manager`: `hygiene`, `Hygiene`-category alerts
  - `maintenance_manager`: `equipment`, `energy`, `Equipment`/`Energy` alerts
  - `sustainability_manager`: `energy`, `waste`, `packaging`, `sustainability`
  - `consumer`: denied (`403`) at API router level

---

## 3. SwarmTwin AI Multi-Agent Decision Simulator (`backend/swarm_engine.py`)

### Operational Agent Roles & Objectives
Four specialized agents evaluate plant interventions concurrently:
1. **Hygiene Officer** *(Default Weight: `0.40`)* — Safeguards bulk raw milk cooling (`<= 4.0 °C`) and HTST pasteurization hold compliance (`>= 72.0 °C`).
2. **Equipment Engineer** *(Default Weight: `0.30`)* — Guards Chiller Unit B compressor stress and blocks CIP wash pump curtailment without pause.
3. **Energy Manager** *(Default Weight: `0.20`)* — Maximizes peak demand shed (`kW`) and electrical tariff/penalty savings (`INR`).
4. **Sustainability Manager** *(Default Weight: `0.10`)* — Balances energy-cost savings with CEA grid carbon avoidance (`kg CO2e`) and schedule continuity.

*(Agent weights are user-adjustable between `0.05` and `0.80` per slider in the UI and normalized cleanly in backend scoring.)*

### Deterministic Physical Constraint Engine (`PhysicalConstraintEngine`)
Every candidate proposal passes through strict validation (`parse_and_validate_numeric`, rejecting strings, booleans, `NaN`, `Infinity`, and out-of-bounds numbers):
- **Thermodynamic Cooling Model**: Estimates end-of-window bulk milk temperature rise as a function of `chiller_reduction_pct`, `ambient_temp_c`, and `peak_duration_minutes`.
- **Statutory Food-Safety Vetoes**:
  - **Bulk Milk Veto**: Any proposal resulting in `final_milk_temp_c > max_milk_temp_c` (default `4.0 °C`, e.g., a 35% chiller cut reaching `4.15 °C` at `32 °C` ambient) is marked **`VETOED`** (`utility_score = 0.0`).
  - **Pasteurization Veto**: Any curtailment causing `past_temp_c < min_past_temp_c` (default `72.0 °C` for 15s HTST) is marked **`VETOED`**.
  - **CIP Mechanical Safety Veto**: Enabling `curtail_active_cip_pump_without_pause` triggers immediate **`VETOED`** status to prevent pump cavitation/pressure lock.

### Weighted Decision Ranking & Impact Estimates
For `PASSED` proposals:
- **Peak Demand Shed (`kW`)**: Sum of chiller trim, staggered CIP load shifting (`kW`), and auxiliary line shed.
- **Cost Savings (`INR`)**: `(demand_reduction_kw * demand_penalty_inr_kw) + (energy_saved_kwh * electricity_tariff_inr_kwh)` (default penalty `₹350/kW`, tariff `₹9.50/kWh`).
- **Carbon Avoided (`kg CO2e`)**: `energy_saved_kwh * 0.82` (CEA India grid emission factor assumption).
- **Weighted Utility**: Normalized weighted average across sub-scores (`hygiene`, `equipment_safety`, `energy_cost`, `sustainability`) clamped `[0, 100]`.

### Deterministic Fallback & LLM Separation
- When `NEMOTRON_API_KEY` or `OPENAI_API_KEY` is absent (or on HTTP timeout, `401`, `404`, `429`, malformed JSON, or non-finite numeric output), `SwarmLLMGateway` switches cleanly to `FALLBACK_MODE` deterministic agent rules.
- **Verification Note**: Live external NVIDIA Nemotron / OpenAI calls have **NOT** been executed against a live API key in this local phase; hybrid LLM parsing & safety vetoes were verified via mocked HTTP responses in `test_swarm.py`.

---

## 4. Scientific Limitations
1. Thermodynamic equations in `PhysicalConstraintEngine` and sensitivity coefficients in `/api/simulations` are deterministic engineering approximations, not CFD/transient thermal FEM solvers.
2. `IsolationForest` is trained on synthetic historical intervals generated by `seed.py` / `simulation_engine.py`, not real dairy SCADA time-series.
3. No AI output triggers hardware relays or PLC actuators; a plant operator must approve and execute interventions manually.
