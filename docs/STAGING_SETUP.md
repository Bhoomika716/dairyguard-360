# DairyGuard 360 — Non-Production Staging Setup Guide

> **Rule**: Complete and verify every step in this guide on an **isolated non-production staging** Supabase project, Render service, and Vercel preview project before ever touching production.

---

## 1. Staging Architecture Topology

- **Database & Auth**: Dedicated Supabase **Staging** Project (`<staging-ref>.supabase.co`, separate from production).
- **Backend API**: Render Web Service (`dairyguard-360-api-staging`, branch/tag preview, single worker initially).
- **Frontend Web App**: Vercel Preview Deployment (`https://<staging-preview>.vercel.app`), built from `frontend/` with `frontend/vercel.json`.

---

## 2. Step-by-Step Staging Provisioning

### Step A — Provision Supabase Staging Project
1. Create a new Supabase project dedicated strictly to staging.
2. Under **Project Settings -> API**, record:
   - `SUPABASE_URL` (`https://<staging-ref>.supabase.co`)
   - `anon` public key (`VITE_SUPABASE_ANON_KEY`)
   - **Project Settings -> Auth -> JWT Settings**: `SUPABASE_JWT_SECRET` (for HS256 verification) or JWKS endpoint (`https://<staging-ref>.supabase.co/auth/v1/.well-known/jwks.json`).
3. Under **Authentication -> Providers -> Email**:
   - Enable Email/Password auth.
   - Require email verification (**Confirm email = ON**) for realistic testing.
   - Configure **Authentication -> URL Configuration**:
     - Site URL: `https://<staging-preview>.vercel.app`
     - Additional Redirect URLs: `https://<staging-preview>.vercel.app/**`, `http://127.0.0.1:3000/**`
   - Configure Auth Rate Limits in Supabase Dashboard (signup, password recovery, token refresh).

### Step B — Pre-Migration Inspection (Read-Only)
Before applying schema changes or RLS, connect to staging PostgreSQL and run:
- [`backend/migrations/002_pre_migration_inspection.sql`](../backend/migrations/002_pre_migration_inspection.sql)

Verify:
- Existing tables and row counts.
- Whether `current_user` (`postgres`) has `rolbypassrls = true` (see Section 4 note below).
- No unexpected conflicts on `plant_id`, `consumer_user_id`, or `user_profiles`.

### Step C — Create Base Tables & Apply Phase 4 Schema + RLS Migration
1. If staging DB is blank, boot the FastAPI app once (or run `Base.metadata.create_all(bind=engine)` targeting staging) so all 22 tables are created cleanly, OR run schema initialization followed by migration.
2. Execute [`backend/migrations/001_auth_rbac_rls.sql`](../backend/migrations/001_auth_rbac_rls.sql) in the Supabase Staging SQL Editor inside a transaction check.
3. Run [`backend/migrations/003_post_migration_verification.sql`](../backend/migrations/003_post_migration_verification.sql) to confirm:
   - All 22 tables have `rls_enabled = true`.
   - Zero policies use `USING (true)` or `WITH CHECK (true)`.
   - `dg_current_role()`, `dg_current_plant_id()`, and `dg_prevent_role_escalation()` exist with `search_path=public`.
   - Trigger `trg_prevent_role_escalation` is active on `public.user_profiles`.
   - `plants` row `id = 1` exists.

### Step D — Seed Synthetic Staging Data & Test Accounts
- Populate synthetic staging telemetry (non-production plant data). Do **not** import real consumer emails or real PII into staging.
- Provision test accounts per canonical role in Supabase Auth and `public.user_profiles`:
  - `plant_manager` (`plant_id=1`)
  - `quality_manager` (`plant_id=1`)
  - `maintenance_manager` (`plant_id=1`)
  - `sustainability_manager` (`plant_id=1`)
  - `plant_manager` (`plant_id=2`, for cross-plant isolation test)
  - 2x `consumer` accounts (`plant_id=NULL`, for cross-consumer ownership tests)

### Step E — Configure Staging Backend (Render)
- Root Directory: `backend`
- Build Command: `pip install -r requirements.txt`
- Start Command: `uvicorn main:app --host 0.0.0.0 --port $PORT --workers 1`
  - *(Note: `--workers 1` keeps the in-memory `SlidingWindowRateLimiter` consistent across requests in staging/starter tiers.)*
- Environment Variables:
  - `ENVIRONMENT=staging`
  - `DATABASE_URL=<staging-postgres-pooler-uri>`
  - `SUPABASE_URL=https://<staging-ref>.supabase.co`
  - `SUPABASE_JWT_SECRET=<staging-jwt-secret>`
  - `SUPABASE_JWKS_URL=https://<staging-ref>.supabase.co/auth/v1/.well-known/jwks.json`
  - `DISABLE_LOCAL_DEV_AUTH=true`
  - `ENABLE_DEMO_CONTROLS=false`
  - `FRONTEND_URL=https://<staging-preview>.vercel.app`
- Verify `GET https://<staging-backend>.onrender.com/api/health` returns `status: "HEALTHY"`, `auth_mode: "SUPABASE_AUTH"`, `local_dev_auth_enabled: false`.

### Step F — Configure Staging Frontend (Vercel Preview)
- Root Directory: `frontend`
- Framework Preset: Vite
- Build Command: `npm run build`
- Output Directory: `dist`
- Routing/Headers: Automatically handled by [`frontend/vercel.json`](../frontend/vercel.json).
- Preview Environment Variables:
  - `VITE_API_URL=https://<staging-backend>.onrender.com`
  - `VITE_SUPABASE_URL=https://<staging-ref>.supabase.co`
  - `VITE_SUPABASE_ANON_KEY=<staging-anon-key>`

---

## 3. Staging Verification Gate (Mandatory Before Production)

Run the dedicated staging suite against staging **only after setting `ALLOW_STAGING_TESTS=true`**:
```powershell
python backend\test_staging_rls_and_auth.py
```
This script verifies live Supabase password sign-in, RS256/HS256 JWT validation, token refresh, logout revocation, consumer vs staff RBAC, PostgREST `anon` block, cross-consumer isolation, and anti-escalation triggers.

---

## 4. Important PostgreSQL Privilege Note (`rolbypassrls`)

On Supabase, the default `postgres` / `service_role` database users carry `rolbypassrls = true`.
- **What this means**: Direct Supabase client queries (`anon` / `authenticated` JWTs via PostgREST) strictly enforce all PostgreSQL RLS policies in `001_auth_rbac_rls.sql`. FastAPI SQLAlchemy connections using the default `postgres` user bypass Postgres RLS and rely on **FastAPI application-layer RBAC, `resolve_user_plant_id`, `consumer_user_id` ownership filters, and `_check_alert_access`**.
- **Best Practice**: Keep both defense-in-depth layers intact (never relax app-layer authorization), or optionally provision a dedicated `NOBYPASSRLS` application role for `DATABASE_URL` if moving to database-enforced session claim propagation.
