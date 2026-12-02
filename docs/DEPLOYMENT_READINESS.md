# DairyGuard 360 — Staging & Production Deployment Readiness

## 1. Current Verification Status
| Component / Requirement | Local Status | External / Hosted Status |
| :--- | :--- | :--- |
| React 19 UI, Auth Pages, 5-Role Nav & Profile | **PASS** (Playwright + `axe-core` + `oxlint` + `tsc`) | Pending Vercel staging deploy |
| FastAPI JWT Verification, RBAC, Rate Limit, `jti` Logout | **PASS** (16/16 `test_security.py`, `LOCAL_DEV_JWT` + HS256 mock) | Live Supabase JWKS endpoint **NOT TESTED** |
| Existing Workflows, SwarmTwin Physics Veto, Isolation Forest, CORS | **PASS** (`test_workflows.py`, `test_swarm.py`, `test_cors.py`) | Pending Render staging deploy |
| Fail-Closed Guards (`ENVIRONMENT=production`, Non-SQLite Reset) | **PASS** (Verified automatically in tests) | Ready for staging |
| PostgreSQL Migration & 22-Table RLS Policies | **Static Audit PASS** (`test_16`) | Live PostgreSQL execution **NOT TESTED** (no local Docker/Postgres) |

---

## 2. Supabase Configuration Checklist (Staging First)
1. Provision a **non-production staging Supabase project** before touching production.
2. Enable Email/Password authentication in Supabase Auth; configure Site URL and allowed Redirect URLs (`/reset-password`).
3. Retrieve from Supabase Project Settings -> API:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY` (frontend public anon key only — **never** place `service_role` key in frontend!)
   - `SUPABASE_JWT_SECRET` (or `SUPABASE_JWKS_URL`)
   - `DATABASE_URL` (Supabase PostgreSQL connection string for backend only)

---

## 3. PostgreSQL Migration Checklist (`backend/migrations/001_auth_rbac_rls.sql`)
- Review before applying on staging SQL Editor or `psql`:
  1. **Existing Data Compatibility**: `ADD COLUMN IF NOT EXISTS plant_id INTEGER NOT NULL DEFAULT 1` cleanly backfills existing operational rows to Plant 1 (`Alpha Dairy Plant`). Verify `plants.id = 1` exists prior to altering dependent tables.
  2. **Historical Consumer Returns**: Existing pre-auth `consumer_returns` rows have `consumer_user_id = NULL`; only newly authenticated consumer submissions set `consumer_user_id = auth.uid()::text`.
  3. **SECURITY DEFINER & Trigger Safety**: `dg_current_role()`, `dg_current_plant_id()`, and `dg_prevent_role_escalation()` all specify `SET search_path = public`.
  4. **Staff Account Provisioning**: Assign internal staff roles (`plant_manager`, `quality_manager`, `maintenance_manager`, `sustainability_manager`) and `plant_id` only through privileged server/SQL administration after creating their Supabase Auth users.
- **Rollback Plan**: Because all new columns/tables are additive, back up the staging DB (`pg_dump`) prior to running `001_auth_rbac_rls.sql`; to roll back on staging if needed, drop RLS policies/triggers, drop `revoked_tokens`/`password_reset_tokens`/`user_profiles`, and remove `plant_id`/`consumer_user_id` columns.

---

## 4. Render (Backend) & Vercel (Frontend) Configuration Checklist

### Backend (Render Web Service)
- `ENVIRONMENT=production`
- `ENABLE_DEMO_CONTROLS=false`
- `DAIRYGUARD_LOCAL_RESET_PREVIEW=false`
- `DAIRYGUARD_USE_LOCAL_DB=0`
- `DATABASE_URL=<Supabase PostgreSQL URL>`
- `SUPABASE_URL=<https://your-project.supabase.co>`
- `SUPABASE_JWT_SECRET=<server-only secret>`
- `JWT_AUDIENCE=authenticated`
- `FRONTEND_URL=<https://your-vercel-app.vercel.app>`
- Optional: `NEMOTRON_API_KEY` or `OPENAI_API_KEY` (server-side only)

### Frontend (Vercel)
- Root directory: `frontend`
- Build command: `npm run build`, Output directory: `dist`
- `VITE_API_URL=<https://your-render-backend.onrender.com>`
- `VITE_SUPABASE_URL=<https://your-project.supabase.co>`
- `VITE_SUPABASE_ANON_KEY=<public anon key>`

---

## 5. Production Security Checklist & Approval Gate
- [ ] Confirm `ENVIRONMENT=production` and `ENABLE_DEMO_CONTROLS=false` in live backend env (`GET /api/auth/config` reports `local_dev_jwt_enabled: false`, `supabase_configured: true`).
- [ ] Run staging smoke test verifying live Supabase Auth signup -> `'consumer'` role assignment, JWKS/HS256 verification, and PostgreSQL RLS `USING`/`WITH CHECK` policies.
- [ ] Replace `(Draft)` text in Privacy Policy and Terms of Service with legal counsel-approved policies.
- [ ] Upgrade `SlidingWindowRateLimiter` to Redis if running >1 backend worker instance.
- [ ] **Owner Deployment Authorization Required**: Do not deploy, push, or migrate production until explicit owner instruction `"Deploy DairyGuard 360 now."`.
