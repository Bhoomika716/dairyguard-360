# DairyGuard 360 — Security Verification Matrix

This matrix records the exact verification scope, evidence source, and environment status for every security control in DairyGuard 360. Controls verified **only** with mocked/local SQLite vs controls tested against live hosted Supabase PostgreSQL are strictly distinguished.

---

## 1. Security Control Matrix

| Control ID | Security Control | Enforcement Mechanism | Local Verification Status | Hosted Staging / Prod Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| **SEC-01** | Public landing & overview leak zero PII | `/api/platform/overview`, `/api/health`, `/api/auth/config` omit emails/phones/names/tokens | **PASS** (Local SQLite + Playwright) | Pending Staging Smoke | `backend/test_security.py::test_02` |
| **SEC-02** | Fail-closed unauthenticated access | All plant, AI, Swarm, consumer & profile APIs require Bearer JWT (`401`) | **PASS** (Local FastAPI TestClient) | Pending Staging (`test_staging_rls_and_auth.py`) | `backend/test_security.py::test_03` |
| **SEC-03** | JWT signature, `alg`, `iss`, `aud`, `exp` validation | `decode_and_verify_jwt` checks signature (HS256 / RS256 / ES256), rejects `alg=none`, tampered payload, expired token, bad issuer/audience | **PASS** (Mocked RS256 JWKS + HS256 in local tests) | **NOT TESTED** against live Supabase GoTrue JWKS | `backend/test_security.py::test_04, test_05` |
| **SEC-04** | Consumer blocked from all plant endpoints | `PLANT_STAFF_ROLES` / `require_roles` denies `consumer` with `403` | **PASS** | Pending Staging | `backend/test_security.py::test_06` |
| **SEC-05** | Granular staff RBAC role matrix | `plant_manager`, `quality_manager`, `maintenance_manager`, `sustainability_manager` permissions enforced on mutations & views | **PASS** | Pending Staging | `backend/test_security.py::test_07` |
| **SEC-06** | Privilege escalation prevention | Public registration forces `role='consumer'`, `plant_id=1`; `PATCH /api/auth/profile` strips/rejects `role`/`plant_id`; SQL trigger `trg_prevent_role_escalation` | **PASS** (API layer verified) | **NOT TESTED** (Live PG trigger in `test_staging_rls_and_auth.py`) | `backend/test_security.py::test_08` |
| **SEC-07** | Consumer data ownership & PII isolation | `consumer_user_id == user.id` filtering; returns omit raw email/phone (`_mask_name`) for staff; cross-consumer reads return `403` | **PASS** | Pending Staging PostgREST RLS | `backend/test_security.py::test_09` |
| **SEC-08** | Multi-plant tenant isolation | `resolve_user_plant_id` restricts non-admin staff to assigned `plant_id`; cross-plant reads/writes rejected `403` | **PASS** | Pending Staging PostgREST RLS | `backend/test_security.py::test_10` |
| **SEC-09** | Token revocation on logout | `POST /api/auth/logout` stores SHA-256 hash (`token_hash`) in `revoked_tokens`; subsequent calls rejected `401` | **PASS** | Pending Staging | `backend/test_security.py::test_11` |
| **SEC-10** | Password reset integrity | Single-use SHA-256 hashed token, 30-min expiry, password complexity validation, `403` when Supabase auth owns passwords | **PASS** (Local dev mode) | N/A (Supabase Auth owns email reset in staging/prod) | `backend/test_security.py::test_12` |
| **SEC-11** | Auth & AI endpoint rate limiting | `SlidingWindowRateLimiter` (20 req/min auth, 30 req/min AI/Swarm -> HTTP `429`) | **PASS** (Single-worker process) | Note: multi-worker requires Redis | `backend/test_security.py::test_13` |
| **SEC-12** | Demo controls disabled in production | `is_demo_controls_enabled()` checks `ENVIRONMENT != 'production'`; `role` check restricts to manager/admin | **PASS** | Pending Prod `/api/health` check | `backend/test_security.py::test_14` |
| **SEC-13** | Local Dev JWT disabled outside isolated dev | `is_local_dev_auth_enabled()` returns `False` in `production` / `staging` or when `DISABLE_LOCAL_DEV_AUTH=true`; issued dev tokens rejected (`503`) | **PASS** | Pending Staging/Prod smoke | `backend/test_security.py::test_15` |
| **SEC-14** | Production fail-closed startup check | `validate_auth_runtime_configuration(strict=True)` raises `RuntimeError` in `ENVIRONMENT=production` if `SUPABASE_AUTH` is unconfigured | **PASS** | Pending Prod boot check | `backend/test_security.py::test_17` |
| **SEC-15** | Health endpoint leaks zero secrets | `GET /api/health` returns non-secret operational metadata only (`SELECT 1` DB check) | **PASS** | Pending Staging/Prod smoke | `backend/test_security.py::test_18` |
| **SEC-16** | CORS origin restriction | Explicit localhost + `https://dairyguard-360.vercel.app` + `*.vercel.app` regex + `FRONTEND_URL`; rejects disallowed origins | **PASS** | Pending Vercel -> Render check | `backend/test_cors.py` |
| **SEC-17** | PostgreSQL RLS across all 22 tables | `001_auth_rbac_rls.sql` enables RLS on all 22 tables; zero `USING (true)`/`WITH CHECK (true)` policies; `search_path=public` on functions | **PASS** (Static SQL audit only) | **NOT TESTED** against live PostgreSQL (`docker`/`psql` absent locally) | `backend/test_security.py::test_16`, `003_post_migration_verification.sql` |
| **SEC-18** | Secrets hygiene & client exposure audit | Zero hardcoded keys; `frontend/.env` absent locally; `backend/.env` contains only `DATABASE_URL`; zero `VITE_` backend secrets | **PASS** (Local repo inspection) | Must verify Vercel/Render dashboards | Phase 6A audit |
| **SEC-19** | SwarmTwin AI safety & numeric validation | `SwarmLLMGateway` enforces 5s timeout, strict schema bounds, and offline test guard (`ALLOW_NON_LOCAL_AI_IN_TESTS`), falling back safely | **PASS** | Pending Staging optional key test | `backend/test_swarm.py` |
| **SEC-20** | Browser CSP/Security headers | `frontend/vercel.json` enforces `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` | **CONFIGURED** | Pending Vercel preview header inspection | `frontend/vercel.json` |

---

## 2. Explicit Scope Distinction (Local Simulation vs Live Hosted Verification)

- **Verified Locally**: FastAPI JWT parsing, HS256 & RS256 cryptographic signature checks, RBAC 401/403 enforcement, privilege escalation API rejections, consumer ownership filtering, cross-plant tenant isolation, token revocation, rate limiting, fail-closed `ENVIRONMENT=production` guards, CORS, Playwright RBAC UI flows, and SQL static policy structure.
- **Not Yet Verified Live (`NOT TESTED`)**: Live Supabase GoTrue email confirmation, live Supabase password recovery email delivery, live PostgreSQL transaction execution of `001_auth_rbac_rls.sql`, live `pg_policies` enforcement via PostgREST/Supabase client, and Vercel -> Render cross-origin live browser authentication. Execute `backend/test_staging_rls_and_auth.py` on approved staging to convert these to live **PASS**.
