# DairyGuard 360 — Sustainability & Scientific Methodology

## 1. Standardized Physical Units Across Platform
Every backend calculation, API JSON response, database table, and UI chart enforces consistent engineering units:

| Metric | Standard Unit | Code / API Verification |
| :--- | :--- | :--- |
| **Milk Production Throughput** | Litres (`L`, `L/day`, `L/h`) | `ProductionRecord.volume_litres` |
| **Instantaneous Machine Load** | Kilowatts (`kW`) | `Machine.current_kw`, `Machine.normal_kw`, `EnergyReading.peak_load_kw` |
| **Interval Electricity Draw** | Kilowatt-hours (`kWh`) | `EnergyReading.total_kwh`, `Dashboard.kpis.energy_consumption` |
| **Energy Efficiency Intensity** | `kWh/L` | `EnergyReading.energy_per_litre` (`total_kwh / volume_litres`) |
| **Process & Cold-Chain Temp** | Degrees Celsius (`°C`) | `Machine.temperature_c`, `final_milk_temp_c`, `pasteurizer_temp_c` |
| **Greenhouse Gas Estimates** | `kg CO2e` (consumer/SwarmTwin) or `tonnes CO2e` (`t`, plant-level) | `co2e_avoided_kg`, `carbon_co2e_tonnes` |
| **Packaging Recovery Rate** | Percentage (`%`) | `(collected_today_qty / daily_target_qty) * 100` vs `85.0%` target |
| **Factory Waste Streams** | Kilograms (`kg`) / Units | `WasteLog.qty`, `WasteLog.unit` (`kg`, `units`, `tonnes`) |
| **Estimated Cost Savings** | Indian Rupees (`INR` / `₹`) | `SwarmSimulation.cost_savings_inr` |

---

## 2. Sustainability & Operational Formulas

### Energy Efficiency & Intensity Baseline
$$\text{Energy Intensity}\;(\text{kWh/L}) = \frac{\text{Total Interval Energy}\;(\text{kWh})}{\text{Milk Throughput}\;(\text{L})}$$
- Target design baseline intensity: **`0.0017 kWh/L`**.
- Deviation percentage: `(observed_intensity - 0.0017) / 0.0017 * 100`.

### Circular Packaging Recovery Rate
$$\text{Recovery Rate}\;(\%) = \frac{\sum_{i} \text{Collected Today}_i}{\max\left(1, \sum_{i} \text{Daily Target}_i\right)} \times 100$$
Tracked across four Bengaluru hubs (`Malleswaram Station`, `Yelahanka Hub`, `Hebbal Center`, `Whitefield Hub`) against an **`85.0%`** circular collection benchmark.

### Carbon Emission & Avoidance Estimations
1. **Post-Consumer Polymer Recycling Avoidance (`ConsumerReturn`)**:
   - Unit weight lookup: `LDPE Pouch 500ml = 12 g`, `HDPE Bottle 1L = 42 g`, `Glass / Other = 300 g`.
   - Formula: `co2e_avoided_kg = round((quantity * unit_weight_g / 1000.0) * 1.5, 2)` (assumed `1.5 kg CO2e` avoided per kg diverted material).
   - Reward points: `5` simulated eco-points per unit returned.
2. **SwarmTwin Grid Electricity Carbon Avoidance (`swarm_engine.py`)**:
   - Formula: `carbon_avoided_kg = energy_saved_kwh * 0.82` (based on India Central Electricity Authority baseline grid emission factor assumption `0.82 kg CO2e/kWh`).

### Composite Scores (Synthetic Indices)
- **Sustainability Score (`0–100`, clamped `[50, 100]`)**:
  `100 - ((energy_per_litre - 0.0017) * 25000) - ((100 - hygiene) * 0.5) - ((85 - recovery) * 0.8)`
- **Plant Health Score (`0–100`, clamped `[40, 100]`)**:
  `0.5 * sustainability_score + 0.3 * hygiene_score + 0.2 * (85 if not incident_active else 60)`

---

## 3. Alignment with UN Sustainable Development Goals (SDGs)
- **SDG 6 (Clean Water & Sanitation)**: Five-zone CIP and hygiene audit tracking reduces water/chemical waste from repeated re-washes.
- **SDG 7 (Affordable & Clean Energy)**: Real-time `kWh/L` intensity and peak demand shaving curb grid stress.
- **SDG 9 (Industry, Innovation & Infrastructure)**: Digital Twin and Isolation Forest anomaly detection modernize dairy processing reliability.
- **SDG 12 (Responsible Consumption & Production)**: Circular consumer return portal, reward incentives, and hub recovery analytics target closed-loop polymer recovery (`85%` goal).
- **SDG 13 (Climate Action)**: Models Scope 2 electrical and packaging Scope 3 avoidance (`kg CO2e`) prior to operational dispatch.

---

## 4. Telemetry Provenance & Scientific Disclaimers
| Data Category | Provenance Label in UI/API | Measured Real-World Data? |
| :--- | :--- | :--- |
| Live Sensor Telemetry (`total_kwh`, temps, machine kW) | `SIMULATED TELEMETRY` | **No** — seeded/generated locally by `seed.py` & `simulation_engine.py` |
| Energy Anomaly Flags | `IsolationForest` + statistical rule | **No** — ML model scored over simulated plant baseline |
| AI Advisor Explanations | `DETERMINISTIC_DB_RULES` | Deterministic synthesis over local DB rows |
| SwarmTwin Savings & CO2e | `DECISION SUPPORT ONLY` / `FALLBACK_MODE` | Modeled physics/tariff estimates; **not** utility-bill metered |
| Consumer Sustainability Score & CO2e | `SIMULATED REWARDS & ESTIMATES` | Modeled plastic-diversion estimate; **not** certified GHG audit |
