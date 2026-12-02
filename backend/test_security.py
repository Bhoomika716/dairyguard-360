import os
import sys
import json
import base64
from typing import Optional
from datetime import datetime, timedelta, timezone

os.environ["DAIRYGUARD_USE_LOCAL_DB"] = "1"
os.environ["ENABLE_DEMO_CONTROLS"] = "true"
os.environ["ENVIRONMENT"] = "development"
os.environ["DAIRYGUARD_LOCAL_RESET_PREVIEW"] = "true"
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import jwt
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from database import Base, get_db
from main import app
import models
import seed as seed_module
from auth import _get_local_jwt_secret, get_expected_issuer, get_expected_audience
from rate_limit import rate_limiter

test_engine = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


def override_get_db():
    db = TestSessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_isolated_security_db():
    rate_limiter.reset()
    seed_module.engine = test_engine
    seed_module.SessionLocal = TestSessionLocal
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    seed_module.seed_database()


app.dependency_overrides[get_db] = override_get_db
client = TestClient(app)


def setup_module(module=None):
    init_isolated_security_db()


def _login(email: str, password: Optional[str] = None) -> dict:
    rate_limiter.reset()
    pw = password or os.getenv("LOCAL_DEV_TEST_PASSWORD", "DairyGuard#Local2026")
    r = client.post("/api/auth/login", json={"email": email, "password": pw})
    assert r.status_code == 200, f"Login failed for {email}: {r.text}"
    return r.json()


def _auth_header(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_01_valid_auth_and_profile_across_all_5_roles():
    role_accounts = [
        ("manager@dairyguard.local", "plant_manager", 1),
        ("quality@dairyguard.local", "quality_manager", 1),
        ("maintenance@dairyguard.local", "maintenance_manager", 1),
        ("sustainability@dairyguard.local", "sustainability_manager", 1),
        ("ananya@dairyguard.local", "consumer", None),
        ("plant2.manager@dairyguard.local", "plant_manager", 2),
    ]
    for email, expected_role, expected_plant in role_accounts:
        sess = _login(email)
        assert sess["user"]["role"] == expected_role
        assert sess["user"]["plant_id"] == expected_plant
        me = client.get("/api/auth/me", headers=_auth_header(sess["access_token"]))
        assert me.status_code == 200
        assert me.json()["email"] == email
        assert me.json()["role"] == expected_role


def test_02_public_routes_accessible_and_leak_no_pii():
    r_root = client.get("/")
    assert r_root.status_code == 200
    r_cfg = client.get("/api/auth/config")
    assert r_cfg.status_code == 200
    assert "local_dev_jwt_enabled" in r_cfg.json()
    r_pub = client.get("/api/public/overview")
    assert r_pub.status_code == 200
    body = r_pub.json()
    assert "metrics" in body
    assert "ananya" not in json.dumps(body).lower()
    assert "password" not in json.dumps(body).lower()


def test_03_missing_token_rejected_401():
    protected_gets = [
        "/api/auth/me",
        "/api/dashboard",
        "/api/risks-and-opportunities",
        "/api/equipment",
        "/api/energy",
        "/api/hygiene",
        "/api/waste",
        "/api/digital-twin",
        "/api/insights",
        "/api/alerts",
        "/api/reports?report_type=daily",
        "/api/consumer/my-returns",
        "/api/consumer/leaderboard",
        "/api/swarm/simulations/latest",
        "/api/demo/status",
    ]
    for path in protected_gets:
        r = client.get(path)
        assert r.status_code == 401, f"Expected 401 on GET {path}, got {r.status_code}"

    protected_posts = [
        ("/api/ai/ask", {"question": "What is plant health?"}),
        ("/api/simulations", {"production_volume_change_pct": 10.0}),
        ("/api/swarm/simulations/run", {}),
        ("/api/consumer/returns", {"consumer_name": "X", "packaging_id": "P1", "packaging_type": "LDPE Pouch 500ml", "quantity": 1, "collection_center": "Yelahanka Hub"}),
    ]
    for path, body in protected_posts:
        r = client.post(path, json=body)
        assert r.status_code == 401, f"Expected 401 on POST {path}, got {r.status_code}"


def test_04_invalid_tampered_unsigned_jwt_rejected_401():
    sess = _login("manager@dairyguard.local")
    valid_token = sess["access_token"]
    parts = valid_token.split(".")
    tampered = f"{parts[0]}.{parts[1]}.tamperedsignature"
    assert client.get("/api/dashboard", headers=_auth_header(tampered)).status_code == 401

    header_b64 = base64.urlsafe_b64encode(json.dumps({"alg": "none", "typ": "JWT"}).encode()).decode().rstrip("=")
    payload_b64 = base64.urlsafe_b64encode(json.dumps({
        "sub": "00000000-0000-4000-8000-000000000101",
        "role": "plant_manager",
        "iss": get_expected_issuer(),
        "aud": get_expected_audience(),
        "exp": int((datetime.now(timezone.utc) + timedelta(hours=1)).timestamp()),
    }).encode()).decode().rstrip("=")
    unsigned_jwt = f"{header_b64}.{payload_b64}."
    assert client.get("/api/dashboard", headers=_auth_header(unsigned_jwt)).status_code == 401
    assert client.get("/api/dashboard", headers=_auth_header("not.a.jwt")).status_code == 401


def test_05_expired_and_wrong_claim_jwt_rejected_401():
    now = datetime.now(timezone.utc)
    expired_token = jwt.encode(
        {
            "sub": "00000000-0000-4000-8000-000000000101",
            "jti": "expired-jti",
            "iss": get_expected_issuer(),
            "aud": get_expected_audience(),
            "iat": int((now - timedelta(hours=3)).timestamp()),
            "exp": int((now - timedelta(minutes=5)).timestamp()),
        },
        _get_local_jwt_secret(),
        algorithm="HS256",
    )
    assert client.get("/api/dashboard", headers=_auth_header(expired_token)).status_code == 401

    wrong_iss_token = jwt.encode(
        {
            "sub": "00000000-0000-4000-8000-000000000101",
            "jti": "wrong-iss",
            "iss": "evil-issuer",
            "aud": get_expected_audience(),
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(hours=1)).timestamp()),
        },
        _get_local_jwt_secret(),
        algorithm="HS256",
    )
    assert client.get("/api/dashboard", headers=_auth_header(wrong_iss_token)).status_code == 401

    wrong_aud_token = jwt.encode(
        {
            "sub": "00000000-0000-4000-8000-000000000101",
            "jti": "wrong-aud",
            "iss": get_expected_issuer(),
            "aud": "other-app",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(hours=1)).timestamp()),
        },
        _get_local_jwt_secret(),
        algorithm="HS256",
    )
    assert client.get("/api/dashboard", headers=_auth_header(wrong_aud_token)).status_code == 401


def test_06_consumer_blocked_from_all_plant_endpoints_403():
    tok = _login("ananya@dairyguard.local")["access_token"]
    h = _auth_header(tok)
    forbidden_gets = [
        "/api/dashboard",
        "/api/risks-and-opportunities",
        "/api/equipment",
        "/api/energy",
        "/api/hygiene",
        "/api/waste",
        "/api/waste/collection-centers",
        "/api/digital-twin",
        "/api/insights",
        "/api/alerts",
        "/api/reports?report_type=daily",
        "/api/swarm/simulations/latest",
        "/api/demo/status",
    ]
    for path in forbidden_gets:
        r = client.get(path, headers=h)
        assert r.status_code == 403, f"Consumer must get 403 on GET {path}, got {r.status_code}"

    assert client.post("/api/ai/ask", headers=h, json={"question": "What is plant health?"}).status_code == 403
    assert client.post("/api/swarm/simulations/run", headers=h, json={}).status_code == 403
    assert client.post("/api/demo/trigger-incident?scenario=general", headers=h).status_code == 403


def test_07_role_matrix_isolation_for_quality_maintenance_sustainability():
    qm = _auth_header(_login("quality@dairyguard.local")["access_token"])
    mm = _auth_header(_login("maintenance@dairyguard.local")["access_token"])
    sm = _auth_header(_login("sustainability@dairyguard.local")["access_token"])

    # Quality Manager allowed: hygiene, Hygiene alerts, daily/monthly reports
    assert client.get("/api/hygiene", headers=qm).status_code == 200
    assert client.get("/api/reports?report_type=daily", headers=qm).status_code == 200
    qm_alerts = client.get("/api/alerts", headers=qm)
    assert qm_alerts.status_code == 200
    assert all(a["category"] == "Hygiene" for a in qm_alerts.json())
    # Quality Manager denied on equipment, energy, waste, dashboard, swarm, waste report
    for path in ("/api/dashboard", "/api/equipment", "/api/energy", "/api/waste", "/api/digital-twin", "/api/reports?report_type=waste"):
        assert client.get(path, headers=qm).status_code == 403

    # Maintenance Manager allowed: equipment, energy, digital-twin, insights, Equipment/Energy alerts
    assert client.get("/api/equipment", headers=mm).status_code == 200
    assert client.get("/api/energy", headers=mm).status_code == 200
    assert client.get("/api/digital-twin", headers=mm).status_code == 200
    mm_alerts = client.get("/api/alerts", headers=mm)
    assert mm_alerts.status_code == 200
    assert all(a["category"] in {"Equipment", "Energy"} for a in mm_alerts.json())
    for path in ("/api/dashboard", "/api/hygiene", "/api/waste", "/api/reports?report_type=daily"):
        assert client.get(path, headers=mm).status_code == 403

    # Sustainability Manager allowed: energy, waste, simulations, weekly/waste/energy reports
    assert client.get("/api/energy", headers=sm).status_code == 200
    assert client.get("/api/waste", headers=sm).status_code == 200
    assert client.get("/api/reports?report_type=waste", headers=sm).status_code == 200
    for path in ("/api/dashboard", "/api/equipment", "/api/hygiene", "/api/alerts", "/api/reports?report_type=daily"):
        assert client.get(path, headers=sm).status_code == 403

    # Alert category action check: Quality Manager cannot acknowledge Energy alert
    db = TestSessionLocal()
    try:
        energy_alert = db.query(models.Alert).filter(models.Alert.plant_id == 1, models.Alert.category == "Energy").first()
        hygiene_alert = db.query(models.Alert).filter(models.Alert.plant_id == 1, models.Alert.category == "Hygiene").first()
    finally:
        db.close()
    assert client.post(f"/api/alerts/{energy_alert.id}/acknowledge", headers=qm).status_code == 403
    assert client.post(f"/api/alerts/{hygiene_alert.id}/acknowledge", headers=mm).status_code == 403


def test_08_privilege_escalation_rejected_403():
    rate_limiter.reset()
    # Self-register attempting privileged role or plant scope -> 403
    for bad_role in ("plant_manager", "quality_manager", "maintenance_manager", "sustainability_manager", "admin"):
        r = client.post(
            "/api/auth/register",
            json={
                "email": f"escalate.{bad_role}@example.com",
                "password": "StrongPassword#123",
                "full_name": "Escalation Tester",
                "role": bad_role,
            },
        )
        assert r.status_code == 403, f"Expected 403 for register role={bad_role}, got {r.status_code}"

    r_plant = client.post(
        "/api/auth/register",
        json={
            "email": "escalate.plant@example.com",
            "password": "StrongPassword#123",
            "full_name": "Plant Escalation",
            "plant_id": 1,
        },
    )
    assert r_plant.status_code == 403

    # Legitimate consumer register assigns strictly consumer + plant_id=None
    r_ok = client.post(
        "/api/auth/register",
        json={
            "email": "new.consumer@example.com",
            "password": "StrongPassword#123",
            "full_name": "New Consumer",
        },
    )
    assert r_ok.status_code == 200
    body = r_ok.json()
    assert body["user"]["role"] == "consumer"
    assert body["user"]["plant_id"] is None

    # Profile PATCH cannot modify role, plant_id, or is_active -> 403
    cons_headers = _auth_header(body["access_token"])
    assert client.patch("/api/auth/profile", headers=cons_headers, json={"role": "plant_manager"}).status_code == 403
    assert client.patch("/api/auth/profile", headers=cons_headers, json={"plant_id": 1}).status_code == 403
    assert client.patch("/api/auth/profile", headers=cons_headers, json={"is_active": False}).status_code == 403

    # Full name update works
    r_name = client.patch("/api/auth/profile", headers=cons_headers, json={"full_name": "Verified Consumer"})
    assert r_name.status_code == 200
    assert r_name.json()["full_name"] == "Verified Consumer"


def test_09_consumer_ownership_and_privacy_isolation():
    ananya = _login("ananya@dairyguard.local")
    vikram = _login("vikram@dairyguard.local")
    h_ananya = _auth_header(ananya["access_token"])
    h_vikram = _auth_header(vikram["access_token"])

    # Ananya submits a private return
    r_post = client.post(
        "/api/consumer/returns",
        headers=h_ananya,
        json={
            "consumer_name": "Spoofed Name Attempt",
            "packaging_id": "PKG-PRIV-900",
            "packaging_type": "HDPE Bottle 1L",
            "quantity": 4,
            "collection_center": "Malleswaram Station",
        },
    )
    assert r_post.status_code == 200
    created_id = r_post.json()["return_id"]

    # Ananya can view her own return, and server ignored spoofed consumer_name
    my_a = client.get("/api/consumer/my-returns", headers=h_ananya)
    assert my_a.status_code == 200
    assert any(row["id"] == created_id for row in my_a.json()["returns"])
    assert client.get(f"/api/consumer/returns/{created_id}", headers=h_ananya).json()["consumer_name"] == "Ananya Roy"

    # Vikram CANNOT spoof ?user_id=ananya.id and CANNOT fetch Ananya's return_id
    assert client.get(f"/api/consumer/my-returns?user_id={ananya['user']['id']}", headers=h_vikram).status_code == 403
    assert client.get(f"/api/consumer/returns/{created_id}", headers=h_vikram).status_code == 403

    # Vikram's my-returns contains zero of Ananya's rows
    my_v = client.get("/api/consumer/my-returns", headers=h_vikram).json()
    assert not any(row["id"] == created_id for row in my_v["returns"])

    # Leaderboard seen by Vikram masks Ananya's last name
    lb_v = client.get("/api/consumer/leaderboard", headers=h_vikram).json()
    assert any(row["name"] == "Ananya R." and row["is_current_user"] is False for row in lb_v)


def test_10_cross_plant_isolation():
    p1_mgr = _auth_header(_login("manager@dairyguard.local")["access_token"])
    p2_mgr = _auth_header(_login("plant2.manager@dairyguard.local")["access_token"])

    # Plant 1 manager querying Plant 2 -> 403
    assert client.get("/api/dashboard?plant_id=2", headers=p1_mgr).status_code == 403
    # Plant 2 manager querying Plant 1 -> 403
    assert client.get("/api/dashboard?plant_id=1", headers=p2_mgr).status_code == 403

    # Plant 2 equipment contains only Plant 2 machines (Plant 2 Isolated Chiller X)
    p2_eq = client.get("/api/equipment", headers=p2_mgr)
    assert p2_eq.status_code == 200
    eq_names = [m["name"] for m in p2_eq.json()]
    assert "Plant 2 Isolated Chiller X" in eq_names
    assert "Chiller Unit B" not in eq_names

    # Plant 2 manager acting on Plant 1 alert -> 403
    db = TestSessionLocal()
    try:
        p1_alert = db.query(models.Alert).filter(models.Alert.plant_id == 1).first()
    finally:
        db.close()
    assert client.post(f"/api/alerts/{p1_alert.id}/acknowledge", headers=p2_mgr).status_code == 403


def test_11_logout_token_revocation():
    sess = _login("manager@dairyguard.local")
    headers = _auth_header(sess["access_token"])
    assert client.get("/api/auth/me", headers=headers).status_code == 200

    out = client.post("/api/auth/logout", headers=headers)
    assert out.status_code == 200

    # Reusing revoked token must fail 401
    assert client.get("/api/auth/me", headers=headers).status_code == 401
    assert client.get("/api/dashboard", headers=headers).status_code == 401


def test_12_forgot_and_reset_password_single_use_and_validation():
    rate_limiter.reset()
    # Invalid short password rejected (422)
    r_bad = client.post(
        "/api/auth/register",
        json={"email": "shortpw@example.com", "password": "123", "full_name": "Short Pw"},
    )
    assert r_bad.status_code == 422

    # Register fresh user to test password reset cleanly
    r_reg = client.post(
        "/api/auth/register",
        json={"email": "reset.user@example.com", "password": "InitialPassword#1", "full_name": "Reset User"},
    )
    assert r_reg.status_code == 200

    r_forgot = client.post("/api/auth/forgot-password", json={"email": "reset.user@example.com"})
    assert r_forgot.status_code == 200
    preview_token = r_forgot.json().get("local_reset_token_preview")
    assert preview_token and len(preview_token) > 16

    # Invalid reset token rejected (400)
    assert client.post(
        "/api/auth/reset-password",
        json={"token": "completely-invalid-reset-token", "new_password": "UpdatedPassword#2"},
    ).status_code == 400

    # Valid reset updates password
    r_reset = client.post(
        "/api/auth/reset-password",
        json={"token": preview_token, "new_password": "UpdatedPassword#2"},
    )
    assert r_reset.status_code == 200

    # Single-use: reusing the same reset token must fail (400)
    assert client.post(
        "/api/auth/reset-password",
        json={"token": preview_token, "new_password": "AnotherPassword#3"},
    ).status_code == 400

    # Old password fails (401), new password succeeds (200)
    rate_limiter.reset()
    assert client.post("/api/auth/login", json={"email": "reset.user@example.com", "password": "InitialPassword#1"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "reset.user@example.com", "password": "UpdatedPassword#2"}).status_code == 200


def test_13_auth_and_ai_rate_limiting_429():
    rate_limiter.reset()
    # Auth limiter threshold is 20 per 60s
    for i in range(20):
        r = client.post("/api/auth/login", json={"email": "manager@dairyguard.local", "password": "wrong"})
        assert r.status_code == 401, f"Attempt {i+1} expected 401, got {r.status_code}"
    r_limited = client.post("/api/auth/login", json={"email": "manager@dairyguard.local", "password": "wrong"})
    assert r_limited.status_code == 429

    rate_limiter.reset()
    mgr_headers = _auth_header(_login("manager@dairyguard.local")["access_token"])
    for i in range(30):
        r = client.post("/api/ai/ask", headers=mgr_headers, json={"question": "What is plant health?"})
        assert r.status_code == 200, f"AI attempt {i+1} failed with {r.status_code}"
    r_ai_limited = client.post("/api/ai/ask", headers=mgr_headers, json={"question": "What is plant health?"})
    assert r_ai_limited.status_code == 429
    rate_limiter.reset()


def test_14_demo_controls_role_and_production_guards():
    mgr = _auth_header(_login("manager@dairyguard.local")["access_token"])
    qm = _auth_header(_login("quality@dairyguard.local")["access_token"])
    mm = _auth_header(_login("maintenance@dairyguard.local")["access_token"])
    sm = _auth_header(_login("sustainability@dairyguard.local")["access_token"])

    # Non-plant_manager roles denied on demo controls -> 403
    for h in (qm, mm, sm):
        assert client.post("/api/demo/mode?enabled=true", headers=h).status_code == 403
        assert client.post("/api/demo/trigger-incident?scenario=general", headers=h).status_code == 403
        assert client.post("/api/demo/reset", headers=h).status_code == 403

    # Production environment guard blocks /api/demo/reset even if ENABLE_DEMO_CONTROLS=true and plant_manager
    prev_env = os.environ.get("ENVIRONMENT")
    try:
        os.environ["ENVIRONMENT"] = "production"
        assert client.post("/api/demo/reset", headers=mgr).status_code == 403
        assert client.post("/api/demo/mode?enabled=true", headers=mgr).status_code == 403
    finally:
        if prev_env is not None:
            os.environ["ENVIRONMENT"] = prev_env
        else:
            os.environ["ENVIRONMENT"] = "development"


def test_15_local_dev_auth_disabled_outside_isolated_dev():
    """Verify LOCAL_DEV_JWT is disabled fail-closed outside isolated development environments."""
    sess = _login("manager@dairyguard.local")
    prev_env = os.environ.get("ENVIRONMENT")
    prev_disable = os.environ.get("DISABLE_LOCAL_DEV_AUTH")
    try:
        os.environ["ENVIRONMENT"] = "production"
        cfg = client.get("/api/auth/config").json()
        assert cfg["local_dev_jwt_enabled"] is False
        assert client.post("/api/auth/login", json={"email": "manager@dairyguard.local", "password": "any"}).status_code == 403
        assert client.post("/api/auth/register", json={"email": "blocked@example.com", "password": "StrongPassword#1", "full_name": "Blocked"}).status_code == 403
        assert client.post("/api/auth/forgot-password", json={"email": "manager@dairyguard.local"}).status_code == 403
        # Previously issued local dev token is ALSO refused when local dev auth is disabled (503)
        assert client.get("/api/dashboard", headers=_auth_header(sess["access_token"])).status_code == 503

        os.environ["ENVIRONMENT"] = "development"
        os.environ["DISABLE_LOCAL_DEV_AUTH"] = "true"
        assert client.get("/api/auth/config").json()["local_dev_jwt_enabled"] is False
        assert client.post("/api/auth/login", json={"email": "manager@dairyguard.local", "password": "any"}).status_code == 403
    finally:
        if prev_env is not None:
            os.environ["ENVIRONMENT"] = prev_env
        else:
            os.environ["ENVIRONMENT"] = "development"
        if prev_disable is not None:
            os.environ["DISABLE_LOCAL_DEV_AUTH"] = prev_disable
        else:
            os.environ.pop("DISABLE_LOCAL_DEV_AUTH", None)


def test_16_migration_and_rls_policy_verification():
    """Verify 001_auth_rbac_rls.sql enforces RLS on all 22 tables, no permissive USING(true), and trigger guard."""
    mig_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "migrations", "001_auth_rbac_rls.sql")
    with open(mig_path, "r", encoding="utf-8") as f:
        sql_text = f.read()

    expected_tables = [
        "plants", "user_profiles", "revoked_tokens", "password_reset_tokens",
        "machines", "production_records", "energy_readings", "hygiene_inspections",
        "hygiene_checklists", "hygiene_violations", "corrective_actions",
        "packaging_records", "collection_centers", "waste_logs", "consumer_returns",
        "alerts", "ai_insights", "sustainability_scores", "plant_health_scores",
        "simulation_scenarios", "swarm_simulations", "swarm_agent_logs",
    ]
    for tbl in expected_tables:
        assert f"ALTER TABLE public.{tbl} ENABLE ROW LEVEL SECURITY;" in sql_text, f"Missing RLS enable for {tbl}"

    assert "USING (true)" not in sql_text.lower()
    assert "WITH CHECK (true)" not in sql_text.lower()
    assert "trg_prevent_role_escalation" in sql_text
    assert "public.dg_current_role()" in sql_text
    assert "public.dg_current_plant_id()" in sql_text


def test_17_production_startup_fails_safely_without_auth_config():
    """Verify ENVIRONMENT=production fails closed at startup validation when SUPABASE_AUTH is unconfigured."""
    from auth import validate_auth_runtime_configuration

    saved = {k: os.environ.get(k) for k in ("ENVIRONMENT", "SUPABASE_URL", "SUPABASE_JWT_SECRET", "SUPABASE_JWKS_URL", "ENABLE_DEMO_CONTROLS")}
    try:
        os.environ["ENVIRONMENT"] = "production"
        for k in ("SUPABASE_URL", "SUPABASE_JWT_SECRET", "SUPABASE_JWKS_URL"):
            os.environ.pop(k, None)

        non_strict = validate_auth_runtime_configuration(strict=False)
        assert non_strict["environment"] == "production"
        assert non_strict["provider_mode"] == "LOCAL_DEV_JWT"
        assert non_strict["local_dev_auth_enabled"] is False
        assert non_strict["valid_for_environment"] is False
        assert len(non_strict["issues"]) >= 1

        failed_closed = False
        try:
            validate_auth_runtime_configuration(strict=True)
        except RuntimeError as exc:
            failed_closed = "ENVIRONMENT=production" in str(exc)
        assert failed_closed, "Expected RuntimeError when starting in production without SUPABASE_AUTH"

        # With SUPABASE_AUTH configured and demo controls off, production validation passes
        os.environ["SUPABASE_URL"] = "https://example-staging.supabase.co"
        os.environ["SUPABASE_JWT_SECRET"] = "test-placeholder-jwt-secret"
        os.environ["ENABLE_DEMO_CONTROLS"] = "false"
        ok_cfg = validate_auth_runtime_configuration(strict=True)
        assert ok_cfg["provider_mode"] == "SUPABASE_AUTH"
        assert ok_cfg["valid_for_environment"] is True
        assert ok_cfg["issues"] == []
    finally:
        for k, v in saved.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v


def test_18_health_endpoint_and_no_secret_exposure():
    """Verify public /api/health returns database status and exposes zero secret values."""
    res = client.get("/api/health")
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["status"] == "HEALTHY"
    assert data["environment"] in {"development", "production", "test", "staging"}
    assert data["database_dialect"] in {"sqlite", "postgresql"}
    assert data["auth_mode"] in {"LOCAL_DEV_JWT", "SUPABASE_AUTH"}
    assert "local_dev_auth_enabled" in data
    assert "demo_controls_enabled" in data
    serialized = str(data).lower()
    for forbidden in ("password", "jwt_secret", "database_url", "api_key", "service_role"):
        assert forbidden not in serialized


if __name__ == "__main__":
    init_isolated_security_db()
    tests = [
        test_01_valid_auth_and_profile_across_all_5_roles,
        test_02_public_routes_accessible_and_leak_no_pii,
        test_03_missing_token_rejected_401,
        test_04_invalid_tampered_unsigned_jwt_rejected_401,
        test_05_expired_and_wrong_claim_jwt_rejected_401,
        test_06_consumer_blocked_from_all_plant_endpoints_403,
        test_07_role_matrix_isolation_for_quality_maintenance_sustainability,
        test_08_privilege_escalation_rejected_403,
        test_09_consumer_ownership_and_privacy_isolation,
        test_10_cross_plant_isolation,
        test_11_logout_token_revocation,
        test_12_forgot_and_reset_password_single_use_and_validation,
        test_13_auth_and_ai_rate_limiting_429,
        test_14_demo_controls_role_and_production_guards,
        test_15_local_dev_auth_disabled_outside_isolated_dev,
        test_16_migration_and_rls_policy_verification,
        test_17_production_startup_fails_safely_without_auth_config,
        test_18_health_endpoint_and_no_secret_exposure,
    ]
    for fn in tests:
        fn()
        print(f"[PASS] {fn.__name__}")
    print(f"ALL {len(tests)} SECURITY TESTS PASSED 100%!")
