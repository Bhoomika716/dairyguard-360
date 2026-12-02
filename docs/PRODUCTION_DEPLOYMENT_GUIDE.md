# DairyGuard 360 — Production Deployment Guide

> **CRITICAL GOVERNANCE**: **Do NOT deploy to production without explicit owner sign-off ("Deploy DairyGuard 360 now.") and 100% pass on Staging verification.**

---

## 1. Deployment Architecture Overview

```
Browser (User)
  ├── HTTPS ──> Vercel (frontend/dist + frontend/vercel.json SPA & Security Headers)
  ├── HTTPS ──> Supabase Auth (GoTrue JWT Issue, Refresh, Reset, Email Confirmation)
  └── HTTPS ──> Render FastAPI Backend (uvicorn --workers 1, JWT Verifier + RBAC + SwarmTwin)
                  └── TLS/TCP 5432 ──> Supabase PostgreSQL (22 Tables + RLS + Escalation Trigger)
                  └── Optional HTTPS ──> NVIDIA Nemotron / OpenAI LLM Gateway (5s timeout + fallback)
```

---

## 2. Production Preparation Checklist

### A. Database Backup & Migration Safety
1. Confirm automated daily backups + point-in-time recovery (PITR) or take a manual `pg_dump` / Supabase snapshot **before** running any production DDL.
2. Run [`backend/migrations/002_pre_migration_inspection.sql`](../backend/migrations/002_pre_migration_inspection.sql) on production (read-only) to inspect row counts and verify no legacy column conflicts exist.
3. Apply [`backend/migrations/001_auth_rbac_rls.sql`](../backend/migrations/001_auth_rbac_rls.sql) during a scheduled maintenance window.
4. Immediately run [`backend/migrations/003_post_migration_verification.sql`](../backend/migrations/003_post_migration_verification.sql) and verify all 22 tables show `rls_enabled = true` and `0` permissive `USING (true)` policies.

### B. Render Backend Production Settings
- **Service Type**: Web Service (`Python 3.11+` or `3.12`/`3.14` matching `requirements.txt` compatibility)
- **Root Directory**: `backend`
- **Build Command**: `pip install -r requirements.txt`
- **Start Command**: `uvicorn main:app --host 0.0.0.0 --port $PORT --workers 1`
- **Health Check Path**: `/api/health`
- **Required Environment Variables**:
  - `ENVIRONMENT=production` *(triggers fail-closed auth check at startup)*
  - `DATABASE_URL=<production-supabase-pooler-uri>`
  - `SUPABASE_URL=https://<prod-ref>.supabase.co`
  - `SUPABASE_JWT_SECRET=<prod-jwt-secret>`
  - `SUPABASE_JWKS_URL=https://<prod-ref>.supabase.co/auth/v1/.well-known/jwks.json`
  - `JWT_AUDIENCE=authenticated`
  - `DISABLE_LOCAL_DEV_AUTH=true`
  - `ENABLE_DEMO_CONTROLS=false`
  - `FRONTEND_URL=https://dairyguard-360.vercel.app`
  - Optional: `NEMOTRON_API_KEY` (or leave unset for deterministic SwarmTwin fallback)

### C. Vercel Frontend Production Settings
- **Root Directory**: `frontend`
- **Framework Preset**: Vite
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **SPA & Headers Configuration**: [`frontend/vercel.json`](../frontend/vercel.json)
  - Rewrites all non-file client routes (`/dashboard`, `/swarm-twin`, `/consumer-portal`, `/login`, `/reset-password`, etc.) to `/index.html`.
  - Sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`.
- **Production Environment Variables**:
  - `VITE_API_URL=https://<prod-backend>.onrender.com`
  - `VITE_SUPABASE_URL=https://<prod-ref>.supabase.co`
  - `VITE_SUPABASE_ANON_KEY=<prod-anon-key>`

### D. Supabase Auth Production Configuration
1. **Email Verification**: Enable confirmation emails and custom SMTP provider (avoid Supabase shared default email rate limits in production).
2. **Redirect Allowlist**: Restrict strictly to `https://dairyguard-360.vercel.app/**` (plus any custom domain). Remove localhost redirects if not needed in prod.
3. **Privileged User Provisioning**: Staff roles (`plant_manager`, `quality_manager`, `maintenance_manager`, `sustainability_manager`) MUST be assigned explicitly by an administrator or trusted provisioning workflow — public registration always creates `consumer` profiles (`role='consumer'`).

---

## 3. Post-Deployment Smoke Verification (Production)
1. Query `GET https://<prod-backend>.onrender.com/api/health`:
   - Confirm `"status": "HEALTHY"`, `"environment": "production"`, `"auth_mode": "SUPABASE_AUTH"`, `"local_dev_auth_enabled": false`, `"demo_controls_enabled": false`, `"database_dialect": "postgresql"`.
2. Query `GET https://<prod-backend>.onrender.com/api/auth/config`:
   - Confirm `"provider_mode": "SUPABASE_AUTH"`, `"local_dev_jwt_enabled": false`, `"demo_controls_enabled": false`.
3. Open `https://dairyguard-360.vercel.app`:
   - Confirm no `authConfigMismatch` banner appears.
   - Verify unauthenticated landing page loads (`200 OK`, zero PII exposed).
   - Verify `GET /api/dashboard` without token returns `401 Unauthorized`.
   - Verify consumer signup/sign-in flow and confirm consumer cannot access `/dashboard`.
   - Verify `POST /api/auth/login` with local dev path returns `403`.
4. Confirm Legal Pages Notice: `/privacy` and `/terms` carry **`DRAFT FOR REVIEW`** until legal counsel / organization owner populates entity details and retention SLAs.

---

## 4. Rollback Plan

1. **Frontend Rollback (Vercel)**: Instant 1-click promote previous deployment in Vercel Dashboard.
2. **Backend Rollback (Render)**: Roll back to previous Render deployment / Git commit tag.
3. **Database Migration Rollback (Non-Destructive)**:
   - Restore from pre-migration snapshot **or** follow the commented non-destructive rollback block in [`backend/migrations/003_post_migration_verification.sql`](../backend/migrations/003_post_migration_verification.sql) to drop newly added RLS triggers/policies while preserving plant & consumer rows.
4. **Incident Secret Rotation**: Immediately rotate `SUPABASE_JWT_SECRET`, `service_role` key, DB password, and AI API keys if compromise is suspected.

---

## 5. Known Production Operational Caveats

- **In-Memory Rate Limiter**: `backend/rate_limit.py` (`SlidingWindowRateLimiter`: 20 req/min auth, 30 req/min AI/Swarm) operates in-process. Keep Render at `--workers 1` until replaced by Redis (`redis.asyncio`) or edge WAF rate limiting for multi-worker horizontal scaling.
- **PostgreSQL `rolbypassrls`**: Ensure `user_profiles` and all application queries continue enforcing backend RBAC (`require_roles`, `resolve_user_plant_id`, `consumer_user_id`), because the Supabase `postgres` user bypasses PostgreSQL RLS for FastAPI SQLAlchemy sessions while PostgREST enforces RLS.
