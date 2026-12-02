# DairyGuard 360 — System Architecture

## 1. End-to-End Platform Architecture
```mermaid
flowchart LR
    subgraph Client["React 19 + TypeScript Frontend (Vite 8)"]
        UI["Lazy-Loaded Pages & Charts (Recharts)"]
        AuthC["authClient.ts (@supabase/supabase-js | LOCAL_DEV_JWT)"]
        Api["api.ts (authFetch + 401 Expiry Listener)"]
        RBAC_UI["utils/rbac.ts (Role-Filtered Nav & Views)"]
        UI --> Api
        AuthC --> Api
        RBAC_UI --> UI
    end

    subgraph Backend["FastAPI Application (Python 3 / Uvicorn)"]
        RL["rate_limit.py (Sliding Window 20/60s Auth, 30/60s AI)"]
        JWT["auth.py (verify_jwt_token, require_roles, resolve_user_plant_id)"]
        Routes["main.py (Scoped API Endpoints)"]
        Sim["simulation_engine.py"]
        Anom["anomaly_engine.py (IsolationForest + Hash Cache)"]
        Adv["ai_advisor.py (Deterministic Role-Scoped Rules)"]
        Swarm["swarm_engine.py (4 Agents + PhysicalConstraintEngine)"]
        RL --> Routes
        JWT --> Routes
        Routes --> Sim
        Routes --> Anom
        Routes --> Adv
        Routes --> Swarm
    end

    subgraph Storage["Persistence Layer"]
        SQLite["Isolated Local SQLite (dairyguard.db)"]
        Supa["Supabase PostgreSQL + 001_auth_rbac_rls.sql (22 Tables RLS)"]
    end

    Api -->|"HTTP + Bearer JWT"| RL
    Routes -->|"DAIRYGUARD_USE_LOCAL_DB=1"| SQLite
    Routes -->|"DATABASE_URL (Staging / Prod)"| Supa
```

---

## 2. Frontend Architecture
- **Entry Shell & Code Splitting (`frontend/src/App.tsx`, `frontend/vite.config.ts`)**:
  - React `lazy` + `Suspense` splits `LandingPage`, `Dashboard`, `AuthPages`, `AIAssistantDrawer`, `OnboardingTour`, and all 12 domain modules into separate chunks.
  - `manualChunks` separates `vendor-react` (`207.21 kB`), `vendor-supabase` (`219.03 kB`), and `vendor-charts` (`401.12 kB`), keeping initial `index` runtime at `51.53 kB` (`14.38 kB` gzip).
- **Offline-Resilient Industrial Design System (`frontend/src/index.css`)**:
  - Uses local-first font stacks (`Manrope`, `Source Sans 3`, `IBM Plex Mono` with geometric/humanist/monospace fallbacks) so zero external DNS calls block rendering offline.
  - Warm light palette: `#F5F5F0` canvas, `#FAFAF7` cards, `#ECEEE9` muted containers, `#176B50` primary accent, `#17231F` text.
- **Authorization & Polling Safety**:
  - `refreshAllData()` checks `canRoleAccessTab(role, ...)` before polling staff endpoints, preventing unauthorized `403` bursts from non-manager roles.
  - `authFetch()` injects `Authorization: Bearer <token>` and invokes `notifySessionExpired()` cleanly on HTTP `401`.

---

## 3. Authentication & Authorization Request Flow
```mermaid
sequenceDiagram
    participant U as Browser Client
    participant F as FastAPI Auth Dependency
    participant R as Rate Limiter / Revocation DB
    participant D as Domain Route Handler

    U->>F: HTTP Request + Authorization Bearer JWT
    F->>F: verify_jwt_token (alg != none, sig, exp, iss, aud)
    alt Missing / Expired / Bad Claim / Revoked jti
        F-->>U: HTTP 401 Unauthorized (triggers frontend logout redirect)
    else Local Dev JWT outside SQLite dev
        F-->>U: HTTP 503 Service Unavailable
    else Valid Token
        F->>R: Check revoked_tokens (jti) & rate limit
        F->>F: Lookup active user_profiles by sub
        F->>D: require_roles(...) + resolve_user_plant_id(user, ?plant_id)
        alt Unauthorized Role or Cross-Plant/Cross-Owner Access
            D-->>U: HTTP 403 Forbidden
        else Authorized
            D-->>U: HTTP 200 Scoped JSON Response
        end
    end
```

---

## 4. SwarmTwin AI & Digital Twin Data Flow
```mermaid
flowchart TD
    Snap["SwarmOrchestrator.get_telemetry_snapshot(plant_id)"] -->|"Classify age vs threshold"| Fresh{"FRESH / STALE / MISSING / SIMULATED"}
    Fresh -->|"LLM key set & healthy"| LLM["SwarmLLMGateway (HYBRID_LLM)"]
    Fresh -->|"No key / timeout / malformed"| Det["Deterministic 4-Agent Rule Proposals (FALLBACK_MODE)"]
    LLM -->|"Strict schema & finite numeric check"| Val
    Det --> Val["PhysicalConstraintEngine.evaluate_proposal()"]
    Val -->|"Milk > 4.0°C OR Past < 72.0°C OR active CIP pump stop"| Veto["constraint_status = VETOED, utility_score = 0.0"]
    Val -->|"All bounds satisfied"| Pass["Weighted Utility Score = Sum(w_i * s_i)"]
    Veto --> Persist["Persist SwarmSimulation + 4 SwarmAgentLog rows (plant_id scoped)"]
    Pass --> Persist
```

---

## 5. Core Database Entity Relationship Diagram
```mermaid
erDiagram
    PLANTS ||--o{ USER_PROFILES : assigns
    PLANTS ||--o{ MACHINES : operates
    PLANTS ||--o{ ENERGY_READINGS : logs
    PLANTS ||--o{ HYGIENE_INSPECTIONS : audits
    PLANTS ||--o{ ALERTS : raises
    PLANTS ||--o{ COLLECTION_CENTERS : manages
    PLANTS ||--o{ CONSUMER_RETURNS : receives
    PLANTS ||--o{ SWARM_SIMULATIONS : simulates
    USER_PROFILES ||--o{ CONSUMER_RETURNS : owns
    USER_PROFILES ||--o{ REVOKED_TOKENS : revokes
    USER_PROFILES ||--o{ PASSWORD_RESET_TOKENS : resets
    SWARM_SIMULATIONS ||--|{ SWARM_AGENT_LOGS : records
```

- **PostgreSQL Migration (`backend/migrations/001_auth_rbac_rls.sql`)**: Enables Row-Level Security across all **22 public tables**, attaches `plant_id` foreign keys (`DEFAULT 1`), adds `consumer_user_id` ownership on `consumer_returns`, and protects `user_profiles` with `trg_prevent_role_escalation`.
