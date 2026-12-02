# DairyGuard 360 — Authentication & Authorization Architecture Proposal

> [!IMPORTANT]
> **Proposal Status**: Architectural plan for owner review and approval.
> No Supabase Auth settings, production database policies, or login flows have been activated in Phase 3. The current header role selector remains a client-side UI perspective toggle only.

## 1. Security Objectives
- Eliminate unauthenticated access to operational telemetry, alert mutations, hygiene corrective actions, simulations, and saved reports.
- Enforce server-side identity verification (`Authorization: Bearer <jwt>`) and Role-Based Access Control (RBAC) in FastAPI without trusting client-supplied role headers or dropdown values.
- Guarantee consumers can read and submit only their own packaging returns and public sustainability summaries, never factory floor metrics or internal alerts.
- Protect against privilege escalation, missing/expired tokens, and accidental demo-control execution in production.

---

## 2. Target Identity & Auth Flow (React + Supabase Auth + FastAPI)

1. **Identity Provider**: Supabase Auth (email/password + optional enterprise OIDC/SSO).
   - **Frontend (`@supabase/supabase-js`)**: Uses only `VITE_SUPABASE_URL` and the public `VITE_SUPABASE_ANON_KEY`. **Never** embeds `SUPABASE_SERVICE_ROLE_KEY`.
   - **Sign-In / Sign-Out**: Dedicated authenticated entry modal/route (`supabase.auth.signInWithPassword`, `supabase.auth.signOut`).
   - **Session Lifecycle**: Supabase client auto-refreshes short-lived access tokens (`onAuthStateChange`); API helper (`frontend/src/services/api.ts`) injects `Authorization: Bearer <access_token>` into every FastAPI request.
   - **Session Expiration Handling**: HTTP `401 Unauthorized` responses from FastAPI trigger session re-validation or clean sign-out back to the login view with an explicit expiration notice.

2. **Server-Side Role Assignment (`user_profiles` + JWT Claims)**:
   - Store authoritative role mappings in a Postgres table (`public.user_profiles` with `user_id UUID PRIMARY KEY REFERENCES auth.users(id)`, `role TEXT NOT NULL`, `plant_id INT REFERENCES plants(id)`), writable **only** by backend admin / service-role provisioning scripts or SQL migrations — **never** modifiable by end users via self-signup metadata (`user_metadata`).
   - Optionally sync `role` and `plant_id` into JWT `app_metadata` via a PostgreSQL Auth Hook / database trigger so tokens are cryptographically bound to server-assigned roles.

3. **FastAPI JWT Verification (`backend/auth.py`)**:
   - Verify bearer tokens using PyJWT / `python-jose` against the project's JWKS endpoint (`{SUPABASE_URL}/auth/v1/.well-known/jwks.json`) or `SUPABASE_JWT_SECRET` (ES256/RS256/HS256 depending on Supabase project config).
   - Validate all mandatory claims:
     - **Signature** (fail closed if key invalid or algorithm mismatched — reject `alg=none`)
     - **`exp`** (reject expired tokens with `401`)
     - **`iss`** (`{SUPABASE_URL}/auth/v1`)
     - **`aud`** (`authenticated`)
   - Cross-check server DB `user_profiles` (cached briefly or indexed PK lookup) for `role` and `plant_id`, ignoring any client-supplied role string.

---

## 3. Five-Role RBAC & Endpoint Access Matrix

| Role | Allowed Capabilities & Endpoints | Explicitly Denied |
| :--- | :--- | :--- |
| **Plant Manager** (`plant_manager`) | Plant-wide read telemetry (`dashboard`, `equipment`, `energy`, `hygiene`, `waste`, `digital-twin`, `insights`, `reports`), alert acknowledge/assign/resolve, What-If & SwarmTwin simulations, AI Advisor, authorized demo controls (only when `ENABLE_DEMO_CONTROLS=true`) | Cross-plant telemetry for unassigned facilities; raw Postgres admin operations |
| **Quality Manager** (`quality_manager`) | Hygiene compliance reads, `POST/PATCH /api/hygiene/corrective-actions`, food safety alerts (`Hygiene` category), relevant compliance reports (`daily`/`monthly`), AI Advisor hygiene queries | Demo resets/ticks, SwarmTwin weight overrides, equipment thermal overrides, unrelated waste edits |
| **Maintenance Manager** (`maintenance_manager`) | Equipment intelligence, energy telemetry & Isolation Forest anomalies, equipment/energy alert actions, Digital Twin reads, relevant engineering reports | Hygiene corrective action closure, consumer return registry mutations, demo resets |
| **Sustainability Manager** (`sustainability_manager`) | Packaging & waste reads, `POST /api/waste`, collection center bottlenecks, consumer aggregate recovery KPIs (non-PII), What-If Simulator, sustainability reports & CSV exports | Hygiene zone compliance modifications, machinery maintenance alerts, demo resets |
| **Consumer** (`consumer`) | `POST /api/consumer/returns` (bound server-side to authenticated `user_id`), personal return history (`GET /api/consumer/my-returns`), personal eco points & CO2e stats, anonymized public leaderboard (`display_name` / aggregate recovery) | **All** factory operational endpoints (`/api/dashboard`, `/api/equipment`, `/api/energy`, `/api/hygiene`, `/api/alerts`, `/api/digital-twin`, `/api/swarm/*`, `/api/reports`, `/api/demo/*`) |

---

## 4. Plant-Level Isolation & Consumer Privacy

- **Multi-Plant Scoping**: Add `plant_id` foreign keys across operational tables (`machines`, `energy_readings`, `hygiene_inspections`, `alerts`, `waste_logs`, `swarm_simulations`). All operational queries apply `.filter(Model.plant_id == current_user.plant_id)`.
- **Consumer Data Privacy**:
  - Add `consumer_user_id` (`UUID`, nullable for legacy demo seed rows) to `consumer_returns`.
  - When a `consumer` calls `POST /api/consumer/returns`, override `consumer_user_id = current_user.id` and validated profile display name on the server — ignoring any spoofed `consumer_name` in JSON payloads.
  - Replace full consumer name exposure in public feeds/leaderboards with anonymized initials/handles unless viewing one's own records.
- **Supabase Postgres Row-Level Security (RLS)**:
  - Enable RLS on all public schema tables (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`).
  - Default-deny policy for `anon` role; restrict `consumer_returns` `SELECT`/`INSERT` policies to `auth.uid() = consumer_user_id`; scope plant operational tables to `plant_id = (auth.jwt()->'app_metadata'->>'plant_id')::int`.

---

## 5. Required Environment & Configuration Changes (When Approved)

| Component | New Variables Required | Notes |
| :--- | :--- | :--- |
| **Backend** | `SUPABASE_URL`, `SUPABASE_JWKS_URL`, `AUTH_REQUIRED=true` | Verification library (`PyJWT[crypto]`) added to `backend/requirements.txt` |
| **Frontend** | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Public anon key only; `@supabase/supabase-js` added to `frontend/package.json` |
| **Production Security** | `ENABLE_DEMO_CONTROLS=false`, `DAIRYGUARD_USE_LOCAL_DB=0` | Fail-closed demo guard remains active |

---

## 6. Phased Rollout Plan (Post-Approval)

1. Provision `user_profiles`, `plant_id` scoping columns, and `consumer_user_id` via Alembic/SQL migration on staging.
2. Add FastAPI `get_current_user` + `require_roles(...)` dependencies and unit-test `401` (expired/invalid/missing JWT), `403` (consumer hitting `/api/dashboard`, role escalation attempts), and isolated plant scoping.
3. Integrate `@supabase/supabase-js` login screen, session guard, and auto-logout on `401` in React `App.tsx`, keeping the existing UI shell for authenticated users.
4. Enable Postgres RLS policies before exposing staging or production endpoints.
