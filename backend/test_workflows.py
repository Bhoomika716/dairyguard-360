import atexit
import os
import sys
import tempfile

# Ensure tests never touch an external/production DATABASE_URL
os.environ["DAIRYGUARD_USE_LOCAL_DB"] = "1"
os.environ["ENABLE_DEMO_CONTROLS"] = "true"
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

try:
    import pytest
except ImportError:
    pytest = None

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from database import Base, get_db
from main import app
import models
import seed as seed_module
from rate_limit import rate_limiter

# Thread-safe isolated temporary file SQLite DB for workflow & concurrency tests
_tmp_db = tempfile.NamedTemporaryFile(prefix="dg_wf_", suffix=".db", delete=False)
_tmp_db.close()
test_engine = create_engine(
    f"sqlite:///{_tmp_db.name}",
    connect_args={"check_same_thread": False},
)
TestSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


def _cleanup_tmp_db():
    try:
        test_engine.dispose()
        if os.path.exists(_tmp_db.name):
            os.remove(_tmp_db.name)
    except OSError:
        pass


atexit.register(_cleanup_tmp_db)


def override_get_db():
    db = TestSessionLocal()
    try:
        yield db
    finally:
        db.close()


AUTH_HEADERS = {}
CONSUMER_HEADERS = {}


def _login_headers(email: str, password: Optional[str] = None) -> dict:
    pw = password or os.getenv("LOCAL_DEV_TEST_PASSWORD", "DairyGuard#Local2026")
    resp = client.post("/api/auth/login", json={"email": email, "password": pw})
    assert resp.status_code == 200, f"Login failed for {email}: {resp.text}"
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def init_isolated_db():
    rate_limiter.reset()
    seed_module.engine = test_engine
    seed_module.SessionLocal = TestSessionLocal
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    seed_module.seed_database()
    AUTH_HEADERS.clear()
    AUTH_HEADERS.update(_login_headers("manager@dairyguard.local"))
    CONSUMER_HEADERS.clear()
    CONSUMER_HEADERS.update(_login_headers("ananya@dairyguard.local"))


app.dependency_overrides[get_db] = override_get_db
client = TestClient(app)


def setup_module(module=None):
    init_isolated_db()


def test_root_endpoint():
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["platform"] == "DairyGuard 360"
    assert data["status"] == "OPERATIONAL"


def test_dashboard_overview():
    response = client.get("/api/dashboard", headers=AUTH_HEADERS)
    assert response.status_code == 200
    data = response.json()
    assert "kpis" in data
    assert "ai_summary" in data
    assert "plant_health" in data
    assert "total_production_litres" in data
    assert "open_alerts_count" in data


def test_risks_and_opportunities():
    response = client.get("/api/risks-and-opportunities", headers=AUTH_HEADERS)
    assert response.status_code == 200
    data = response.json()
    assert "top_risks" in data
    assert "top_opportunities" in data


def test_energy_timeframes_and_anomalies():
    for tf in ("hourly", "daily", "weekly"):
        response = client.get(f"/api/energy?timeframe={tf}", headers=AUTH_HEADERS)
        assert response.status_code == 200
        data = response.json()
        assert data["timeframe"] == tf
        assert "readings" in data
        assert "machine_breakdown" in data
        assert "peak_energy_kw" in data
        assert "refrigeration_share_pct" in data
        assert "anomaly_logs" in data
        if data["machine_breakdown"]:
            assert "power_kw" in data["machine_breakdown"][0]
            assert "current_kw" in data["machine_breakdown"][0]


def test_consumer_return_and_leaderboard_workflow():
    payload = {
        "consumer_name": "Ananya Roy",
        "packaging_id": "PKG-TEST-001",
        "packaging_type": "LDPE Pouch 500ml",
        "quantity": 5,
        "collection_center": "Yelahanka Hub"
    }
    response = client.post("/api/consumer/returns", json=payload, headers=CONSUMER_HEADERS)
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "SUCCESS"
    assert data["points_earned"] == 25

    lb_resp = client.get("/api/consumer/leaderboard", headers=CONSUMER_HEADERS)
    assert lb_resp.status_code == 200
    lb = lb_resp.json()
    assert isinstance(lb, list)
    assert any(entry["name"] == "Ananya Roy" and entry["is_current_user"] is True and entry["points"] >= 25 for entry in lb)


def test_whatif_simulation_workflow():
    payload = {
        "production_volume_change_pct": 10.0,
        "cleaning_frequency_change": 0.0,
        "energy_efficiency_change_pct": -5.0,
        "packaging_recovery_change_pct": 15.0,
        "recycling_rate_change_pct": 10.0
    }
    response = client.post("/api/simulations", json=payload, headers=AUTH_HEADERS)
    assert response.status_code == 200
    data = response.json()
    assert "predicted_energy_kwh_pct" in data
    assert "ai_explanation" in data


def test_alerts_endpoint():
    response = client.get("/api/alerts", headers=AUTH_HEADERS)
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)


def test_equipment_intelligence():
    response = client.get("/api/equipment", headers=AUTH_HEADERS)
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    assert len(data) >= 6


def test_hygiene_5_areas_and_corrective_actions():
    response = client.get("/api/hygiene", headers=AUTH_HEADERS)
    assert response.status_code == 200
    data = response.json()
    assert "hygiene_compliance_score" in data
    assert "heatmap_areas" in data
    assert len(data["heatmap_areas"]) == 5
    for area in data["heatmap_areas"]:
        assert "missed_checks" in area
        assert "failed_checks" in area

    create_resp = client.post(
        "/api/hygiene/corrective-actions",
        headers=AUTH_HEADERS,
        json={
            "issue": "Verify CIP valve gasket seal",
            "area": "Packaging Floor",
            "severity": "MEDIUM",
            "assigned_to": "QA Lead",
            "status": "OPEN"
        }
    )
    assert create_resp.status_code == 200
    created = create_resp.json()
    assert created["status"] == "SUCCESS"
    action_id = created["id"]

    patch_resp = client.patch(
        f"/api/hygiene/corrective-actions/{action_id}",
        headers=AUTH_HEADERS,
        json={"status": "RESOLVED", "resolution": "Gasket replaced and verified."}
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["new_status"] == "RESOLVED"


def test_waste_logging_workflow():
    payload = {
        "type": "Plastic Packaging",
        "qty": 75.5,
        "unit": "kg",
        "processing_method": "Polymer Recovery Plant"
    }
    response = client.post("/api/waste", json=payload, headers=AUTH_HEADERS)
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "SUCCESS"

    logs_resp = client.get("/api/waste/logs", headers=AUTH_HEADERS)
    assert logs_resp.status_code == 200
    assert any(item["qty"] == 75.5 for item in logs_resp.json())


def test_digital_twin_reports_and_ai_status():
    dt_resp = client.get("/api/digital-twin", headers=AUTH_HEADERS)
    assert dt_resp.status_code == 200
    assert len(dt_resp.json()["nodes"]) == 9

    rep_resp = client.get("/api/reports?report_type=weekly&days=7", headers=AUTH_HEADERS)
    assert rep_resp.status_code == 200
    rep = rep_resp.json()
    assert rep["period_days"] == 7
    assert "summary" in rep

    ai_resp = client.get("/api/ai/status", headers=AUTH_HEADERS)
    assert ai_resp.status_code == 200
    assert "llm_configured" in ai_resp.json()


def test_alert_action_and_reset():
    resp_inc = client.post("/api/demo/trigger-incident?scenario=energy_spike", headers=AUTH_HEADERS)
    assert resp_inc.status_code == 200

    alerts = client.get("/api/alerts", headers=AUTH_HEADERS).json()
    if alerts:
        aid = alerts[0]["id"]
        ack = client.post(f"/api/alerts/{aid}/acknowledge", headers=AUTH_HEADERS)
        assert ack.status_code == 200
        res = client.post(f"/api/alerts/{aid}/resolve", headers=AUTH_HEADERS)
        assert res.status_code == 200

    rst = client.post("/api/demo/reset", headers=AUTH_HEADERS)
    assert rst.status_code == 200
    assert rst.json()["status"] == "PLANT_RESET"


def test_demo_controls_fail_closed_and_remote_guard():
    # 1. Fail-closed when ENABLE_DEMO_CONTROLS is unset or false
    prev_val = os.environ.get("ENABLE_DEMO_CONTROLS")
    try:
        os.environ["ENABLE_DEMO_CONTROLS"] = "false"
        for ep in (
            "/api/demo/mode?enabled=true",
            "/api/demo/trigger-incident?scenario=general",
            "/api/demo/reset",
            "/api/simulation/tick",
        ):
            r = client.post(ep, headers=AUTH_HEADERS)
            assert r.status_code == 403, f"Expected 403 on {ep} when disabled, got {r.status_code}"

        os.environ.pop("ENABLE_DEMO_CONTROLS", None)
        assert client.post("/api/demo/reset", headers=AUTH_HEADERS).status_code == 403

        # 2. Non-SQLite database refuses destructive demo reset even if enabled
        os.environ["ENABLE_DEMO_CONTROLS"] = "true"

        class _FakeBind:
            class dialect:
                name = "postgresql"

        class _FakeSession:
            def get_bind(self):
                return _FakeBind()
            def query(self, model):
                class _Q:
                    def filter(self, *args, **kwargs):
                        return self
                    def first(self):
                        if model is models.RevokedToken:
                            return None
                        return models.UserProfile(
                            id="00000000-0000-4000-8000-000000000101",
                            email="manager@dairyguard.local",
                            full_name="Rajesh Verma",
                            role="plant_manager",
                            plant_id=1,
                            is_active=True,
                        )
                return _Q()

        def _fake_remote_db():
            yield _FakeSession()

        app.dependency_overrides[get_db] = _fake_remote_db
        try:
            # 2a. Local Dev JWT is disabled against non-SQLite DB (503)
            r_local_remote = client.post("/api/demo/reset", headers=AUTH_HEADERS)
            assert r_local_remote.status_code == 503

            # 2b. Even with a valid Supabase Auth HS256 JWT, destructive demo reset refuses non-SQLite (403)
            import jwt as pyjwt
            from datetime import datetime, timedelta, timezone
            prev_supa_url = os.environ.get("SUPABASE_URL")
            prev_supa_secret = os.environ.get("SUPABASE_JWT_SECRET")
            os.environ["SUPABASE_URL"] = "https://mock-test.supabase.co"
            os.environ["SUPABASE_JWT_SECRET"] = "mock-supabase-hs256-signing-secret-at-least-32-bytes"
            try:
                now = datetime.now(timezone.utc)
                supa_token = pyjwt.encode(
                    {
                        "sub": "00000000-0000-4000-8000-000000000101",
                        "email": "manager@dairyguard.local",
                        "aud": "authenticated",
                        "iss": "https://mock-test.supabase.co/auth/v1",
                        "iat": int(now.timestamp()),
                        "exp": int((now + timedelta(minutes=10)).timestamp()),
                    },
                    os.environ["SUPABASE_JWT_SECRET"],
                    algorithm="HS256",
                )
                r_remote = client.post(
                    "/api/demo/reset",
                    headers={"Authorization": f"Bearer {supa_token}"},
                )
                assert r_remote.status_code == 403, f"Expected 403, got {r_remote.status_code}: {r_remote.text}"
                assert "non-SQLite" in r_remote.json()["detail"]
            finally:
                if prev_supa_url is None:
                    os.environ.pop("SUPABASE_URL", None)
                else:
                    os.environ["SUPABASE_URL"] = prev_supa_url
                if prev_supa_secret is None:
                    os.environ.pop("SUPABASE_JWT_SECRET", None)
                else:
                    os.environ["SUPABASE_JWT_SECRET"] = prev_supa_secret
        finally:
            app.dependency_overrides[get_db] = override_get_db
    finally:
        if prev_val is not None:
            os.environ["ENABLE_DEMO_CONTROLS"] = prev_val
        else:
            os.environ["ENABLE_DEMO_CONTROLS"] = "true"


def test_invalid_payload_validation_and_units():
    # Negative consumer quantity rejected (422)
    r_ret = client.post(
        "/api/consumer/returns",
        headers=CONSUMER_HEADERS,
        json={
            "consumer_name": "Bad Qty",
            "packaging_id": "PKG-1",
            "packaging_type": "LDPE Pouch 500ml",
            "quantity": -5,
            "collection_center": "Yelahanka Hub",
        },
    )
    assert r_ret.status_code == 422

    # Zero/negative waste quantity & bad unit rejected (422)
    r_waste = client.post("/api/waste", headers=AUTH_HEADERS, json={"type": "Plastic", "qty": 0, "unit": "kg"})
    assert r_waste.status_code == 422
    r_waste_u = client.post("/api/waste", headers=AUTH_HEADERS, json={"type": "Plastic", "qty": 10, "unit": "litres"})
    assert r_waste_u.status_code == 422

    # Invalid alert action rejected (422)
    r_alert = client.post("/api/alerts/action", headers=AUTH_HEADERS, json={"alert_id": 1, "action": "DELETE_ALL"})
    assert r_alert.status_code == 422

    # Empty AI question rejected (422)
    r_ai = client.post("/api/ai/ask", headers=AUTH_HEADERS, json={"question": ""})
    assert r_ai.status_code == 422

    # Consistent kWh units on dashboard KPI & report summary
    dash = client.get("/api/dashboard", headers=AUTH_HEADERS).json()
    assert dash["kpis"]["energy_consumption"]["unit"] == "kWh"
    assert "kWh" in dash["kpis"]["energy_consumption"]["value"]

    rep = client.get("/api/reports?report_type=energy&days=7", headers=AUTH_HEADERS).json()
    assert "total_energy_kwh" in rep["summary"]
    assert "avg_energy_kwh" in rep["summary"]

    # AI Advisor domain coverage (all 10 topics)
    topics = [
        "What is the current plant health?",
        "Why did energy consumption spike?",
        "Are there any equipment anomalies on chillers?",
        "How is hygiene compliance across zones?",
        "How much factory waste is logged?",
        "Which packaging collection center is underperforming?",
        "What is our sustainability and carbon estimate?",
        "Are there critical active alerts?",
        "What is the root cause?",
        "What corrective actions should the manager take first?",
    ]
    for q in topics:
        ans = client.post("/api/ai/ask", headers=AUTH_HEADERS, json={"question": q})
        assert ans.status_code == 200
        body = ans.json()
        assert body["reasoning_source"] == "DETERMINISTIC_DB_RULES"
        assert body["is_llm_generated"] is False
        assert len(body["answer"]) > 20


def test_isolation_forest_cache_invalidation_and_concurrency():
    from anomaly_engine import anomaly_engine
    from concurrent.futures import ThreadPoolExecutor
    import models

    anomaly_engine.reset_cache()
    hits_before = anomaly_engine.cache_hits
    misses_before = anomaly_engine.cache_misses

    # Call 1: cache miss (trains)
    r1 = client.get("/api/energy?timeframe=daily", headers=AUTH_HEADERS)
    assert r1.status_code == 200
    assert anomaly_engine.cache_misses == misses_before + 1

    # Call 2: identical dataset -> cache hit (no retrain)
    r2 = client.get("/api/energy?timeframe=daily", headers=AUTH_HEADERS)
    assert r2.status_code == 200
    assert anomaly_engine.cache_hits == hits_before + 1

    # Mutate an existing row WITHOUT changing row count -> must invalidate cache!
    db = TestSessionLocal()
    try:
        row = db.query(models.EnergyReading).order_by(models.EnergyReading.id.desc()).first()
        row.total_kwh = round(row.total_kwh + 14.25, 2)
        db.commit()
    finally:
        db.close()

    r3 = client.get("/api/energy?timeframe=daily", headers=AUTH_HEADERS)
    assert r3.status_code == 200
    assert anomaly_engine.cache_misses == misses_before + 2

    # Concurrent calls must not raise or corrupt state
    def _hit():
        return client.get("/api/energy?timeframe=daily", headers=AUTH_HEADERS).status_code

    with ThreadPoolExecutor(max_workers=6) as pool:
        codes = list(pool.map(lambda _: _hit(), range(6)))
    assert all(c == 200 for c in codes)


if __name__ == "__main__":
    init_isolated_db()
    test_root_endpoint()
    test_dashboard_overview()
    test_risks_and_opportunities()
    test_energy_timeframes_and_anomalies()
    test_consumer_return_and_leaderboard_workflow()
    test_whatif_simulation_workflow()
    test_alerts_endpoint()
    test_equipment_intelligence()
    test_hygiene_5_areas_and_corrective_actions()
    test_waste_logging_workflow()
    test_digital_twin_reports_and_ai_status()
    test_alert_action_and_reset()
    test_demo_controls_fail_closed_and_remote_guard()
    test_invalid_payload_validation_and_units()
    test_isolation_forest_cache_invalidation_and_concurrency()
    print("ALL WORKFLOW TESTS PASSED 100%!")
