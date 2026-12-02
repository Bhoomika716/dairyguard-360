# DairyGuard 360 — Release Checklist (Staging & Production)

Use this checklist as the formal go/no-go gate before staging sign-off and before production deployment.

---

## Phase A — Local Code & Automated Pre-Release Gate (Status: Phase 6A)

- [ ] `npm --prefix frontend run lint` (`oxlint`) finishes with **0 errors, 0 warnings**
- [ ] `npm --prefix frontend run build` (`tsc -b && vite build`) succeeds cleanly
- [ ] `python backend\test_security.py` passes **18/18** security tests
- [ ] `python backend\test_workflows.py` passes **all workflow & RBAC tests**
- [ ] `python backend\test_swarm.py` passes **SwarmTwin validation & isolation tests**
- [ ] `python backend\test_cors.py` passes **CORS origin & preflight tests**
- [ ] Playwright QA regression & accessibility audit passes (`0` console errors, `0` failed requests, `0` critical/serious axe violations)
- [ ] `git status` contains zero `.env` files, zero plaintext secrets, and zero unintended temporary artifacts

---

## Phase B — Non-Production Staging Gate (Requires Owner Authorization)

- [ ] Dedicated Supabase Staging project provisioned with Email Auth + Email Confirmation enabled
- [ ] Pre-migration inspection executed: [`backend/migrations/002_pre_migration_inspection.sql`](../backend/migrations/002_pre_migration_inspection.sql)
- [ ] Base schema + [`backend/migrations/001_auth_rbac_rls.sql`](../backend/migrations/001_auth_rbac_rls.sql) applied cleanly on Staging DB
- [ ] Post-migration verification passed (22/22 RLS enabled, 0 permissive policies, trigger verified): [`backend/migrations/003_post_migration_verification.sql`](../backend/migrations/003_post_migration_verification.sql)
- [ ] Render Staging service deployed with `ENVIRONMENT=staging`, `DISABLE_LOCAL_DEV_AUTH=true`, `ENABLE_DEMO_CONTROLS=false`, `--workers 1`
- [ ] Vercel Preview deployed with `frontend/vercel.json`, `VITE_API_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- [ ] `GET https://<staging-backend>/api/health` returns `HEALTHY` and `SUPABASE_AUTH`
- [ ] Staging live integration suite passed: `ALLOW_STAGING_TESTS=true python backend\test_staging_rls_and_auth.py`
- [ ] Manual browser check on Vercel preview across `plant_manager`, `quality_manager`, `maintenance_manager`, `sustainability_manager`, `consumer`, and unauthenticated flows

---

## Phase C — Legal & Governance Sign-Off

- [ ] Replace **`DRAFT FOR REVIEW`** placeholders in [`frontend/src/pages/PrivacyPolicy.tsx`](../frontend/src/pages/PrivacyPolicy.tsx) (owner/organization name, contact email, governing jurisdiction, retention period, consumer deletion request SLA, final subprocessor list)
- [ ] Replace **`DRAFT FOR REVIEW`** placeholders in [`frontend/src/pages/TermsOfService.tsx`](../frontend/src/pages/TermsOfService.tsx) (operator entity, jurisdiction/venue, commercial SLA/support terms)
- [ ] Confirm production staff accounts (`plant_manager`, `quality_manager`, `maintenance_manager`, `sustainability_manager`) provisioning plan (no self-signup for staff)

---

## Phase D — Production Go-Live Gate (Requires Explicit `"Deploy DairyGuard 360 now."`)

- [ ] Fresh backup / snapshot of production Supabase database captured and verified
- [ ] Pre-migration inspection reviewed on production database
- [ ] Production migration `001_auth_rbac_rls.sql` + verification `003_post_migration_verification.sql` passed
- [ ] Render production environment configured (`ENVIRONMENT=production`, `ENABLE_DEMO_CONTROLS=false`, `DISABLE_LOCAL_DEV_AUTH=true`, `FRONTEND_URL=https://dairyguard-360.vercel.app`)
- [ ] Vercel production environment configured (`VITE_API_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`)
- [ ] Post-deploy `/api/health`, `/api/auth/config`, security headers, CORS, and live consumer/staff login smoke checks passed
- [ ] Monitoring & log alerts enabled on Render, Supabase, and Vercel
