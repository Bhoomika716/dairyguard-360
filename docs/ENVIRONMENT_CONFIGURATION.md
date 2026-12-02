# DairyGuard 360 — Environment Configuration Guide

> **Security Notice**: Never commit real `.env` files, passwords, API keys, service-role keys, or database connection strings to Git. All examples below use placeholders only.

---

## 1. Environment Matrix

| Variable | Local Isolated Dev | Non-Production Staging | Production | Required? | Secret? |
| --- | --- | --- | --- | --- | --- |
| `ENVIRONMENT` | `development` | `staging` | `production` | Yes | No |
| `DAIRYGUARD_USE_LOCAL_DB` | `1` (SQLite) | `0` (or unset) | `0` (or unset) | Local only | No |
| `DATABASE_URL` | Unset (uses `./dairyguard.db`) | `postgresql://postgres.<staging-ref>:<pw>@aws-0-<region>.pooler.supabase.com:5432/postgres` | `postgresql://postgres.<prod-ref>:<pw>@aws-0-<region>.pooler.supabase.com:5432/postgres` | Staging & Prod | **YES** |
| `SUPABASE_URL` | Unset | `https://<staging-ref>.supabase.co` | `https://<prod-ref>.supabase.co` | Staging & Prod | No |
| `SUPABASE_JWT_SECRET` | Unset | `<staging-supabase-jwt-secret>` | `<prod-supabase-jwt-secret>` | Yes (HS256) | **YES** |
| `SUPABASE_JWKS_URL` | Unset | `https://<staging-ref>.supabase.co/auth/v1/.well-known/jwks.json` | `https://<prod-ref>.supabase.co/auth/v1/.well-known/jwks.json` | Optional / Asymmetric | No |
| `JWT_AUDIENCE` | `authenticated` | `authenticated` | `authenticated` | Optional | No |
| `LOCAL_JWT_SECRET` | Optional random per-process fallback | **Do not set / unused** | **Do not set / unused** | No | Dev only |
| `DISABLE_LOCAL_DEV_AUTH` | `false` | `true` | `true` | Staging & Prod | No |
| `ENABLE_DEMO_CONTROLS` | `true` (local demo) | `false` (or `true` only if intentional demo) | **`false` (MANDATORY)** | Prod = `false` | No |
| `FRONTEND_URL` | `http://127.0.0.1:3000` | `https://<staging-frontend>.vercel.app` | `https://dairyguard-360.vercel.app` | Yes | No |
| `NEMOTRON_API_KEY` | Unset (uses deterministic fallback) | Optional staging key | Optional key | Optional | **YES** |
| `OPENAI_API_KEY` | Unset | Optional fallback key | Optional fallback key | Optional | **YES** |
| `AI_API_URL` | `https://api.nvidia.com/v1/chat/completions` | Same or provider gateway | Same or provider gateway | Optional | No |
| `LLM_MODEL_NAME` | `nvidia/nemotron-4-340b-instruct` | Same or configured model | Same or configured model | Optional | No |
| `ALLOW_NON_LOCAL_AI_IN_TESTS` | Unset / `false` | Unset / `false` | Unset / `false` | Test only | No |

### Frontend (`frontend/.env` / Vercel Environment Variables)

| Variable | Local Isolated Dev | Non-Production Staging | Production | Required? | Public vs Secret |
| --- | --- | --- | --- | --- | --- |
| `VITE_API_URL` | `http://127.0.0.1:8000` | `https://<staging-backend>.onrender.com` | `https://<prod-backend>.onrender.com` | Staging & Prod | Public (client bundle) |
| `VITE_SUPABASE_URL` | Unset (`LOCAL_DEV_JWT` mode) | `https://<staging-ref>.supabase.co` | `https://<prod-ref>.supabase.co` | Staging & Prod | Public (client bundle) |
| `VITE_SUPABASE_ANON_KEY` | Unset (`LOCAL_DEV_JWT` mode) | `<staging-supabase-anon-key>` | `<prod-supabase-anon-key>` | Staging & Prod | Public (`anon` role only; protected by RLS) |

---

## 2. Fail-Closed Runtime Guarantees

1. **Production Startup Validation (`validate_auth_runtime_configuration`)**:
   - In `backend/auth.py` and `backend/main.py` (`lifespan`), setting `ENVIRONMENT=production` without `SUPABASE_URL` + JWT verifier (`SUPABASE_JWT_SECRET` or `SUPABASE_JWKS_URL`) raises `RuntimeError` immediately on startup so the server refuses to boot in insecure `LOCAL_DEV_JWT` mode.
2. **Local Dev Auth Cutoff (`is_local_dev_auth_enabled`)**:
   - Disabled automatically whenever `ENVIRONMENT != "development"` or `DISABLE_LOCAL_DEV_AUTH=true`.
3. **Demo Controls Guard (`is_demo_controls_enabled`)**:
   - Returns `false` unconditionally whenever `ENVIRONMENT == "production"`, even if `ENABLE_DEMO_CONTROLS=true` is left in environment variables.
4. **Frontend / Backend Mode Alignment Check (`App.tsx`)**:
   - On boot, the frontend compares `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` presence against `GET /api/auth/config`. If a deployment mixes `LOCAL_DEV_JWT` frontend with `SUPABASE_AUTH` backend (or runs `ENVIRONMENT=production` without `SUPABASE_AUTH`), a warning banner (`authConfigMismatch`) alerts the operator immediately.
5. **SwarmTwin Deterministic Fallback (`SwarmLLMGateway`)**:
   - If `NEMOTRON_API_KEY` and `OPENAI_API_KEY` are omitted, or if the LLM API times out (>5s) or returns invalid JSON/schema, SwarmTwin cleanly executes in deterministic `FALLBACK_MODE` without runtime crashes.

---

## 3. Never Expose Backend Secrets to Vite

- Only variables prefixed with `VITE_` are embedded in the frontend bundle.
- **NEVER** create `VITE_SUPABASE_SERVICE_ROLE_KEY`, `VITE_DATABASE_URL`, `VITE_SUPABASE_JWT_SECRET`, or `VITE_NEMOTRON_API_KEY`.
- Service-role keys are strictly for offline admin provisioning or temporary staging test cleanup (`backend/test_staging_rls_and_auth.py`), never for frontend code or standard FastAPI requests.
