# DairyGuard 360 — Academic & Enterprise Demonstration Guide

## 1. Isolated Local Startup Instructions

### Reset Clean Baseline Database (SQLite Only)
```powershell
cd "c:\Users\hbhoo\OneDrive\Desktop\DairyGuard 360"
$env:DAIRYGUARD_USE_LOCAL_DB="1"
$env:ENVIRONMENT="development"
# Optional: set your local demo fixture password before seeding
$env:LOCAL_DEV_TEST_PASSWORD="<your-local-dev-password>"
python backend\seed.py
```
> **Safety Note**: `seed.py` refuses execution if `ENVIRONMENT=production` or if connected to a non-SQLite database without explicit `DAIRYGUARD_ALLOW_REMOTE_SEED=1`.

### Start Local Servers
1. **Backend (`http://127.0.0.1:8000`)**:
   ```powershell
   $env:DAIRYGUARD_USE_LOCAL_DB="1"
   $env:ENABLE_DEMO_CONTROLS="true"
   $env:ENVIRONMENT="development"
   $env:DAIRYGUARD_LOCAL_RESET_PREVIEW="true"
   python -m uvicorn main:app --app-dir backend --host 127.0.0.1 --port 8000
   ```
2. **Frontend (`http://127.0.0.1:3000`)**:
   ```powershell
   npm --prefix frontend run dev -- --host 127.0.0.1 --port 3000
   ```

---

## 2. Safe Local Demonstration Accounts (`LOCAL_DEV_JWT` SQLite Mode)
When running locally in `development` mode against SQLite (`LOCAL_DEV_JWT`), `seed.py` provisions five role fixtures (Plant 1 unless noted). Set `LOCAL_DEV_TEST_PASSWORD` prior to seeding so you control the password without storing secrets in source control or docs.

| Role | Email Address | Plant Scope | Accessible Modules |
| :--- | :--- | :--- | :--- |
| **Plant Manager** | `manager@dairyguard.local` | Plant 1 (`PLANT-IND-01`) | Full command center, all modules, demo controls |
| **Quality Manager** | `quality@dairyguard.local` | Plant 1 | Hygiene & Compliance, Hygiene alerts, `daily`/`monthly` reports |
| **Maintenance Manager** | `maintenance@dairyguard.local` | Plant 1 | Equipment Intelligence, Energy, Digital Twin, Equipment/Energy alerts & insights |
| **Sustainability Manager** | `sustainability@dairyguard.local` | Plant 1 | Energy, Packaging & Waste, What-If Simulator, `weekly`/`waste`/`energy` reports |
| **Consumer** | `ananya@dairyguard.local` *(or self-register)* | Public Consumer Scope | Consumer Circular Packaging Portal, personal returns, profile |

> **Production Safety**: Whenever `ENVIRONMENT=production` or the DB dialect is PostgreSQL, `LOCAL_DEV_JWT` endpoints (`login`, `register`, `forgot-password`, `reset-password`) and `DemoControlBar` fail closed (`403`/`503`).

---

## 3. Five-Minute Executive Demo Script
1. **Public Overview (`http://127.0.0.1:3000/`)**: Highlight aggregated Plant Health, Energy Intensity, Hygiene, and Recovery KPIs with zero unauthorized API calls.
2. **Sign In (`Plant Manager`)**: Authenticate via the Login Gateway (`manager@dairyguard.local`) to open **Executive Operations Dashboard**.
3. **Trigger Energy Incident**: Click **Energy Spike** in the Demo Control Bar -> verify KPI shift and active CRITICAL alert creation.
4. **Root Cause Inspection**: Open **Equipment Intelligence** (`Chiller Unit B` thermal spike) -> open **Energy Intelligence** (Isolation Forest anomaly log) -> ask **AI Advisor** `"Why did energy consumption spike?"`.
5. **SwarmTwin AI Physics Veto**: Open **SwarmTwin AI** -> click **Run SwarmTwin Simulation** -> point out that the aggressive Energy Manager `35%` chiller cut receives **`VETOED`** (`4.15 °C > 4.0 °C` HACCP ceiling) with **`0.0` utility**, while the balanced consensus proposal passes safely.
6. **Recovery & Reset**: Click **Reset Plant** in Demo Control Bar to restore normal baseline.

---

## 4. Full Ten-Minute / 20-Step Evaluation Walkthrough
1. Open `http://127.0.0.1:3000/` (Landing Page).
2. Click **Sign In to Platform** (or **Launch Live Dashboard** redirect).
3. Authenticate as **Plant Manager** (`manager@dairyguard.local`).
4. Review baseline `Plant Health Score (89/100)`, `Energy Consumption`, and `DAILY PLANT INTELLIGENCE`.
5. Click **Energy Spike** in the top Demo Control Bar.
6. Return to **Dashboard** and observe updated incident banner, energy intensity deviation, and open alert counter.
7. Open **Equipment Intelligence** -> inspect `Chiller Unit B` elevated `current_kw` vs `normal_kw` and 7-interval trend chart.
8. Open **Energy Intelligence** -> toggle `Hourly` / `Daily` / `Weekly` views and inspect the **Isolation Forest Anomaly Log**.
9. Open **Digital Twin** -> click stages `01` through `09` (`Cold Storage & Refrigeration Array` / `CIP Cleaning Station`) to inspect synchronized pipeline telemetry.
10. Open **Alerts** -> review CRITICAL energy spike alert, acknowledge/assign it, and inspect Timeline & Root Cause breakdown.
11. Open **AI Advisor** -> query `"What is the root cause?"` -> show `DETERMINISTIC_DB_RULES` response grounded in DB telemetry.
12. Open **What-If Simulator** -> adjust sliders (`+15%` production, `+15%` recovery) and inspect predicted energy/carbon/score deltas.
13. Open **SwarmTwin AI** -> keep `32 °C` ambient & run deliberation (`HYBRID_LLM` fallback to deterministic engine).
14. Compare all four agent cards (`Hygiene Officer`, `Equipment Engineer`, `Energy Manager`, `Sustainability Manager`).
15. Review deterministic thermodynamic/HACCP constraint bounds (`4.0 °C` milk, `72.0 °C` pasteurizer).
16. Inspect the rejected `Energy Manager` **`VETOED`** card (`0.0` utility).
17. Review **Rank #1 Feasible Intervention** (`Tri-Phased Eco-Load Optimization`).
18. Inspect predicted **Demand Shed (`-38.9 kW`)**, **Estimated Savings (`INR`)**, and **CO2e Avoided (`kg`)**.
19. Click **Reset Plant** (or resolve active alerts) to restore normal operational state.
20. Open **Analytics & Reports** -> switch period (`weekly` / `energy`), click **Export CSV**, and verify clean tabular export.

*(Bonus RBAC Demonstration)*: Sign out -> sign in as **Quality Manager** (`quality@dairyguard.local`) or self-register as a **Consumer** to show server-enforced sidebar reduction, personal return history isolation, and `anonymized leaderboard`.

---

## 5. Incident Scenarios & Troubleshooting
- **Scenarios available**: `Energy Spike` (`?scenario=energy_spike`), `Hygiene Breach` (`?scenario=hygiene_breach`), `Waste Surge` (`?scenario=waste_surge`), and general `Trigger Plant Incident`.
- **If login shows "Rate limit exceeded (429)"**: Wait 60 seconds or restart the backend process during local evaluation.
- **If demo buttons are missing**: Ensure backend started with `ENVIRONMENT="development"`, `ENABLE_DEMO_CONTROLS="true"`, `DAIRYGUARD_USE_LOCAL_DB="1"`, and you are signed in as `plant_manager`.
- **Safe DB Reset**: Run `POST /api/demo/reset` (as `plant_manager`) or stop/re-run `python backend\seed.py` locally.
