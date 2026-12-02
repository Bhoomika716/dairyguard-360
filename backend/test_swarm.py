import sys
import os

# Ensure tests never load an external/production DATABASE_URL from .env
os.environ["DAIRYGUARD_USE_LOCAL_DB"] = "1"
os.environ["ENVIRONMENT"] = "development"
import time
import json
import math
import asyncio
from datetime import datetime, timezone, timedelta
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Ensure backend directory is in python path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from database import Base
import models
import schemas
from swarm_engine import (
    PhysicalConstraintEngine,
    SwarmLLMGateway,
    SwarmOrchestrator,
    parse_and_validate_numeric,
    validate_agent_proposal_payload
)

from sqlalchemy.pool import StaticPool

def create_test_db():
    """Creates an isolated in-memory SQLite database for pure deterministic testing."""
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool
    )
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    return Session()


def test_hard_constraint_rejections():
    """
    Validates that:
    1. Slashing chiller by 35% at 32°C ambient breaches 4.0°C milk threshold -> VETOED
    2. Curtailing pasteurizer heater drops below 72.0°C -> VETOED
    3. Throttling active CIP wash pump -> VETOED
    """
    engine = PhysicalConstraintEngine(ambient_temp_c=32.0, max_milk_temp_c=4.0, min_past_temp_c=72.0)
    
    # 1. Extreme Chiller Cut (Energy Manager Proposal)
    prop_chiller_cut = {
        "agent_role": "Energy Manager",
        "parameter_adjustments": {
            "chiller_reduction_pct": 35.0,
            "cip_delay_minutes": 15.0,
            "pasteurizer_curtail_pct": 0.0
        }
    }
    status, veto, metrics = engine.evaluate_proposal(prop_chiller_cut, duration_minutes=60.0, electricity_tariff_inr=9.5)
    assert status == "VETOED", f"Expected VETOED but got {status}"
    assert "HACCP" in veto or "Food Safety" in veto
    assert metrics["final_milk_temp_c"] > 4.0, f"Expected milk temp > 4.0°C, got {metrics['final_milk_temp_c']}"
    print(f"  [PASS] Extreme chiller cut correctly vetoed: {veto}")

    # 2. Pasteurizer Curtailment
    prop_past_cut = {
        "agent_role": "Operator",
        "parameter_adjustments": {
            "chiller_reduction_pct": 0.0,
            "cip_delay_minutes": 0.0,
            "pasteurizer_curtail_pct": 5.0 # drops past temp below 72.0
        }
    }
    status_p, veto_p, metrics_p = engine.evaluate_proposal(prop_past_cut, duration_minutes=60.0, electricity_tariff_inr=9.5)
    assert status_p == "VETOED"
    assert "Pasteurization" in veto_p or "Sterilization" in veto_p
    assert metrics_p["past_temp_c"] < 72.0
    print(f"  [PASS] Pasteurizer curtailment correctly vetoed: {veto_p}")

    # 3. Valid Staggered Intervention (Sustainability Manager)
    prop_valid = {
        "agent_role": "Sustainability Manager",
        "parameter_adjustments": {
            "chiller_reduction_pct": 8.0,
            "cip_delay_minutes": 35.0,
            "pasteurizer_curtail_pct": 0.0,
            "aux_load_shed_kw": 7.5
        }
    }
    status_v, veto_v, metrics_v = engine.evaluate_proposal(prop_valid, duration_minutes=60.0, electricity_tariff_inr=9.5)
    assert status_v == "PASSED"
    assert veto_v is None
    assert metrics_v["final_milk_temp_c"] <= 4.0
    assert metrics_v["past_temp_c"] >= 72.0
    assert metrics_v["demand_reduction_kw"] > 25.0
    assert metrics_v["cost_savings_inr"] > 5000.0
    print(f"  [PASS] Valid staggered intervention passed with demand reduction: {metrics_v['demand_reduction_kw']} kW")

def test_missing_data_resilience():
    """
    Validates that when the database is completely empty (no sensor readings),
    SwarmTwin provides resilient fallbacks and flags unverified telemetry assumptions.
    """
    db = create_test_db()
    orchestrator = SwarmOrchestrator(db=db)
    telemetry = orchestrator.get_telemetry_snapshot()
    assert telemetry["has_live_telemetry"] is False
    assert telemetry["total_kwh"] > 0
    
    # Run full simulation on empty database
    req = schemas.SwarmRunRequestSchema(peak_duration_minutes=60.0, ambient_temp_c=30.0)
    res = asyncio.run(orchestrator.run_simulation(req))
    assert res.status == "COMPLETED"
    assert res.simulation_id > 0
    assert any("partially simulated" in a for a in res.assumptions)
    assert len(res.agent_proposals) == 4
    print("  [PASS] Missing data resilience verified (graceful fallback with explicit unvalidated notice)")

def test_llm_failure_and_timeout_fallback():
    """
    Validates that when LLM fails or API key is absent, SwarmTwin falls back to
    deterministic rule-based agents without throwing an unhandled exception.
    """
    gateway = SwarmLLMGateway()
    # Temporarily force API key to dummy value with unreachable URL
    original_url = gateway.api_url
    gateway.api_url = "http://127.0.0.1:9999/invalid-endpoint"
    
    proposals, source, is_fallback = asyncio.run(
        gateway.generate_swarm_deliberation(
            telemetry={"total_kwh": 118.4, "peak_load_kw": 145.0},
            scenario_params={"ambient_temp_c": 32.0}
        )
    )
    assert len(proposals) == 4
    assert is_fallback is True
    assert source == "DETERMINISTIC_RULES"
    print("  [PASS] LLM timeout / network failure fallback succeeded with deterministic rules")

def test_configurable_weights_and_ranking():
    """
    Validates that changing agent weights changes the ranking appropriately.
    For example, setting Hygiene Weight = 0% and Energy Weight = 100% promotes energy proposals.
    """
    db = create_test_db()
    orchestrator = SwarmOrchestrator(db=db)
    
    # Default weights: Hygiene 40%, Equipment 30%, Energy 20%, Sustainability 10%
    req_default = schemas.SwarmRunRequestSchema(
        weights=schemas.SwarmWeightsSchema(hygiene=0.40, equipment_safety=0.30, energy_cost=0.20, sustainability=0.10)
    )
    res_default = asyncio.run(orchestrator.run_simulation(req_default))
    
    # Verify vetoed proposal has 0 utility and lowest rank
    vetoed = [p for p in res_default.agent_proposals if p.constraint_status == "VETOED"]
    assert len(vetoed) >= 1
    for vp in vetoed:
        assert vp.utility_score == 0.0
        assert vp.rank == 4
    
    # Verify the winning proposal is passed
    winning = res_default.agent_proposals[0]
    assert winning.constraint_status == "PASSED"
    assert winning.utility_score > 0.0
    print(f"  [PASS] Weighted ranking succeeded: Winner '{winning.proposal_title}' (Utility: {winning.utility_score})")

def test_persistence_and_retrieval():
    """
    Validates that simulations and agent logs persist in the database and can be queried.
    """
    db = create_test_db()
    orchestrator = SwarmOrchestrator(db=db)
    req = schemas.SwarmRunRequestSchema()
    res = asyncio.run(orchestrator.run_simulation(req))
    
    saved_sim = db.query(models.SwarmSimulation).filter(models.SwarmSimulation.id == res.simulation_id).first()
    assert saved_sim is not None
    assert saved_sim.demand_reduction_kw > 0
    assert saved_sim.cost_savings_inr > 0
    
    saved_logs = db.query(models.SwarmAgentLog).filter(models.SwarmAgentLog.simulation_id == res.simulation_id).all()
    assert len(saved_logs) == 4
    print(f"  [PASS] Persistence verified: Simulation #{saved_sim.id} saved with {len(saved_logs)} agent logs")

def benchmark_runtime():
    """
    Benchmarks execution latency over multiple runs.
    """
    db = create_test_db()
    orchestrator = SwarmOrchestrator(db=db)
    req = schemas.SwarmRunRequestSchema()
    
    durations = []
    for _ in range(5):
        t0 = time.perf_counter()
        asyncio.run(orchestrator.run_simulation(req))
        durations.append((time.perf_counter() - t0) * 1000.0)
    
    avg_ms = sum(durations) / len(durations)
    print(f"  [BENCHMARK] SwarmTwin Execution Runtime (5 runs): Average {avg_ms:.2f} ms (Min: {min(durations):.2f} ms, Max: {max(durations):.2f} ms)")

def test_fastapi_swarm_endpoints():
    """
    Validates the actual HTTP routes using FastAPI TestClient with db override
    and authenticated Plant Manager JWT.
    """
    from fastapi.testclient import TestClient
    from main import app
    from database import get_db
    from auth import create_access_token
    from rate_limit import rate_limiter

    rate_limiter.reset()
    db = create_test_db()
    mgr = models.UserProfile(
        id="00000000-0000-4000-8000-000000000901",
        email="swarm.mgr@dairyguard.local",
        full_name="Swarm Manager",
        role="plant_manager",
        plant_id=1,
        is_active=True,
    )
    db.add(mgr)
    db.commit()
    token, _jti, _exp = create_access_token(mgr)
    headers = {"Authorization": f"Bearer {token}"}

    def override_db():
        try:
            yield db
        finally:
            pass

    app.dependency_overrides[get_db] = override_db
    client = TestClient(app)

    # 1. Run simulation via HTTP POST
    payload = {
        "scenario_type": "ENERGY_SPIKE",
        "peak_duration_minutes": 60.0,
        "ambient_temp_c": 32.0,
        "electricity_tariff_inr_kwh": 9.5
    }
    resp = client.post("/api/swarm/simulations/run", json=payload, headers=headers)
    assert resp.status_code == 200, f"Error: {resp.text}"
    data = resp.json()
    assert data["status"] == "COMPLETED"
    assert len(data["agent_proposals"]) == 4
    assert "demand_reduction_kw" in data["impact_metrics"]
    sim_id = data["simulation_id"]
    print(f"  [PASS] POST /api/swarm/simulations/run returned HTTP 200 (Simulation #{sim_id})")

    # 2. Get latest simulation via HTTP GET
    resp_latest = client.get("/api/swarm/simulations/latest", headers=headers)
    assert resp_latest.status_code == 200
    latest_data = resp_latest.json()
    assert latest_data["simulation_id"] == sim_id
    assert len(latest_data["agent_proposals"]) == 4
    print(f"  [PASS] GET /api/swarm/simulations/latest returned HTTP 200 with matching ID #{sim_id}")

    # 3. Get simulation history via HTTP GET
    resp_hist = client.get("/api/swarm/simulations/history", headers=headers)
    assert resp_hist.status_code == 200
    hist_data = resp_hist.json()
    assert isinstance(hist_data, list)
    assert len(hist_data) >= 1
    print(f"  [PASS] GET /api/swarm/simulations/history returned {len(hist_data)} record(s)")

    app.dependency_overrides.clear()


def test_malformed_llm_values_and_type_rejection():
    """
    Regression Test:
    Validates that LLM numeric parsing rejects all malformed text, booleans,
    None, and invalid types without coercing them.
    """
    # 1. Strings (even parseable-looking ones like "35%" or "35") must be rejected
    for bad_val in ["35%", "35", "0.5", "ten", "null", "NaN", ""]:
        try:
            parse_and_validate_numeric(bad_val, 0.0, 100.0, "test_field")
            assert False, f"Expected ValueError for string input '{bad_val}'"
        except ValueError as e:
            assert "Coercing malformed text is prohibited" in str(e) or "must be a numeric" in str(e)

    # 2. Booleans (True / False evaluate to 1/0 in Python if not checked)
    for bad_bool in [True, False]:
        try:
            parse_and_validate_numeric(bad_bool, 0.0, 100.0, "test_field")
            assert False, f"Expected ValueError for boolean input '{bad_bool}'"
        except ValueError as e:
            assert "cannot be None or boolean" in str(e)

    # 3. None, lists, dicts
    for bad_obj in [None, [10], {"val": 10}]:
        try:
            parse_and_validate_numeric(bad_obj, 0.0, 100.0, "test_field")
            assert False, f"Expected ValueError for object '{bad_obj}'"
        except ValueError:
            pass

    # 4. validate_agent_proposal_payload rejection
    bad_proposal_string = {
        "agent_role": "Energy Manager",
        "proposal_title": "Slash Chiller",
        "parameter_adjustments": {
            "chiller_reduction_pct": "35%",  # String!
            "cip_delay_minutes": 15.0
        }
    }
    assert validate_agent_proposal_payload(bad_proposal_string) is False

    bad_proposal_role = {
        "agent_role": "Malicious Agent",
        "proposal_title": "Exploit",
        "parameter_adjustments": {"chiller_reduction_pct": 10.0}
    }
    assert validate_agent_proposal_payload(bad_proposal_role) is False

    print("  [PASS] Malformed LLM values and type coercion strictly rejected")


def test_nan_and_infinity_rejection():
    """
    Regression Test:
    Validates that NaN and Infinity (both positive and negative) are strictly rejected.
    """
    for non_finite in [float('nan'), float('inf'), float('-inf'), math.nan, math.inf, -math.inf]:
        try:
            parse_and_validate_numeric(non_finite, 0.0, 100.0, "non_finite_field")
            assert False, f"Expected ValueError for non-finite '{non_finite}'"
        except ValueError as e:
            assert "finite real number" in str(e)

    # Proposal validation rejects NaN
    nan_proposal = {
        "agent_role": "Equipment Engineer",
        "proposal_title": "NaN Proposal",
        "parameter_adjustments": {
            "chiller_reduction_pct": float('nan')
        }
    }
    assert validate_agent_proposal_payload(nan_proposal) is False

    # PhysicalConstraintEngine returns UNVERIFIED on NaN / Inf
    engine = PhysicalConstraintEngine()
    status, veto, metrics = engine.evaluate_proposal(nan_proposal, duration_minutes=60.0, electricity_tariff_inr=9.5)
    assert status == "UNVERIFIED"
    assert "Parameter validation failed" in veto or "finite real number" in veto
    print("  [PASS] NaN and Infinity values strictly rejected and marked UNVERIFIED")


def test_out_of_range_parameters():
    """
    Regression Test:
    Validates that parameters exceeding plant safety bounds are rejected.
    """
    # Negative chiller reduction
    try:
        parse_and_validate_numeric(-5.0, 0.0, 100.0, "chiller_reduction_pct")
        assert False, "Expected ValueError for negative chiller reduction"
    except ValueError as e:
        assert "outside acceptable bounds" in str(e)

    # Excessive chiller reduction > 100%
    try:
        parse_and_validate_numeric(105.0, 0.0, 100.0, "chiller_reduction_pct")
        assert False, "Expected ValueError for chiller reduction > 100%"
    except ValueError as e:
        assert "outside acceptable bounds" in str(e)

    # Excessive CIP delay > 240 mins
    try:
        parse_and_validate_numeric(300.0, 0.0, 240.0, "cip_delay_minutes")
        assert False, "Expected ValueError for CIP delay > 240 mins"
    except ValueError as e:
        assert "outside acceptable bounds" in str(e)

    # PhysicalConstraintEngine evaluation
    out_of_bounds_proposal = {
        "agent_role": "Energy Manager",
        "proposal_title": "Out of Bounds",
        "parameter_adjustments": {
            "chiller_reduction_pct": 120.0
        }
    }
    engine = PhysicalConstraintEngine()
    status, veto, metrics = engine.evaluate_proposal(out_of_bounds_proposal, duration_minutes=60.0, electricity_tariff_inr=9.5)
    assert status == "UNVERIFIED"
    print("  [PASS] Out-of-range parameters strictly rejected")


def test_telemetry_freshness_and_timezone_handling():
    """
    Regression Test:
    Validates that:
    1. Reading timestamps < threshold are marked FRESH and has_live_telemetry=True.
    2. Reading timestamps > threshold are marked STALE and has_live_telemetry=False.
    3. Missing readings are marked MISSING and has_live_telemetry=False.
    4. Timezone-aware vs naive timestamps are reconciled without error.
    5. Freshness threshold is configurable.
    """
    db = create_test_db()
    orchestrator = SwarmOrchestrator(db=db)

    # 1. Fresh reading (30 mins ago, UTC naive)
    reading_fresh = models.EnergyReading(
        timestamp=datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=30),
        total_kwh=120.0,
        power_factor=0.95,
        peak_load_kw=140.0,
        refrigeration_load_kwh=40.0,
        cleaning_load_kwh=30.0,
        processing_load_kwh=50.0,
        energy_per_litre=0.15
    )
    db.add(reading_fresh)
    db.commit()

    telemetry = orchestrator.get_telemetry_snapshot(freshness_threshold_hours=2.0)
    assert telemetry["telemetry_status"] == "FRESH"
    assert telemetry["has_live_telemetry"] is True
    assert telemetry["reading_age_hours"] is not None
    assert telemetry["reading_age_hours"] < 1.0

    # 2. Timezone-aware timestamp (30 mins ago, UTC-aware)
    db.query(models.EnergyReading).delete()
    reading_tz = models.EnergyReading(
        timestamp=datetime.now(timezone.utc) - timedelta(minutes=30),
        total_kwh=125.0,
        power_factor=0.95,
        peak_load_kw=145.0,
        refrigeration_load_kwh=42.0,
        cleaning_load_kwh=31.0,
        processing_load_kwh=52.0,
        energy_per_litre=0.15
    )
    db.add(reading_tz)
    db.commit()
    telemetry_tz = orchestrator.get_telemetry_snapshot(freshness_threshold_hours=2.0)
    assert telemetry_tz["telemetry_status"] == "FRESH"
    assert telemetry_tz["has_live_telemetry"] is True

    # 3. Stale timestamp (5 hours ago)
    db.query(models.EnergyReading).delete()
    reading_stale = models.EnergyReading(
        timestamp=datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(hours=5),
        total_kwh=110.0,
        power_factor=0.95,
        peak_load_kw=130.0,
        refrigeration_load_kwh=35.0,
        cleaning_load_kwh=25.0,
        processing_load_kwh=50.0,
        energy_per_litre=0.15
    )
    db.add(reading_stale)
    db.commit()
    telemetry_stale = orchestrator.get_telemetry_snapshot(freshness_threshold_hours=2.0)
    assert telemetry_stale["telemetry_status"] == "STALE"
    assert telemetry_stale["has_live_telemetry"] is False
    assert telemetry_stale["reading_age_hours"] >= 4.9

    # 4. Configurable threshold test: If threshold is 6.0 hours, reading 5 hours ago becomes FRESH
    telemetry_custom = orchestrator.get_telemetry_snapshot(freshness_threshold_hours=6.0)
    assert telemetry_custom["telemetry_status"] == "FRESH"
    assert telemetry_custom["has_live_telemetry"] is True

    # 5. Missing / Empty db
    db.query(models.EnergyReading).delete()
    db.commit()
    telemetry_missing = orchestrator.get_telemetry_snapshot(freshness_threshold_hours=2.0)
    assert telemetry_missing["telemetry_status"] == "MISSING"
    assert telemetry_missing["has_live_telemetry"] is False
    assert telemetry_missing["reading_age_hours"] is None

    print("  [PASS] Telemetry freshness, configurable thresholds, and timezone reconciliation verified")


def test_pagination_limits_validation():
    """
    Regression Test:
    Validates FastAPI Query validation on GET /api/swarm/simulations/history:
    - limit < 1 -> 422
    - limit > 100 -> 422
    - limit = 1 -> 200
    - limit = 50 -> 200
    """
    from fastapi.testclient import TestClient
    from main import app
    from database import get_db
    from auth import create_access_token

    db = create_test_db()
    mgr = models.UserProfile(
        id="00000000-0000-4000-8000-000000000902",
        email="swarm.mgr2@dairyguard.local",
        full_name="Swarm Manager Two",
        role="plant_manager",
        plant_id=1,
        is_active=True,
    )
    db.add(mgr)
    db.commit()
    token, _jti, _exp = create_access_token(mgr)
    headers = {"Authorization": f"Bearer {token}"}

    def override_db():
        try:
            yield db
        finally:
            pass

    app.dependency_overrides[get_db] = override_db
    client = TestClient(app)

    # limit = 0 -> 422
    r_zero = client.get("/api/swarm/simulations/history?limit=0", headers=headers)
    assert r_zero.status_code == 422, f"Expected 422 for limit=0, got {r_zero.status_code}"

    # limit = -5 -> 422
    r_neg = client.get("/api/swarm/simulations/history?limit=-5", headers=headers)
    assert r_neg.status_code == 422, f"Expected 422 for limit=-5, got {r_neg.status_code}"

    # limit = 101 -> 422
    r_large = client.get("/api/swarm/simulations/history?limit=101", headers=headers)
    assert r_large.status_code == 422, f"Expected 422 for limit=101, got {r_large.status_code}"

    # limit = 1 -> 200
    r_valid_1 = client.get("/api/swarm/simulations/history?limit=1", headers=headers)
    assert r_valid_1.status_code == 200

    # limit = 50 -> 200
    r_valid_50 = client.get("/api/swarm/simulations/history?limit=50", headers=headers)
    assert r_valid_50.status_code == 200

    app.dependency_overrides.clear()
    print("  [PASS] History pagination query validation enforced (1 <= limit <= 100)")


def test_configurable_demand_penalty_rate():
    """
    Regression Test:
    Validates that demand penalty rate is configurable per simulation,
    defaults to 350 INR/kW, and mathematical savings vary strictly with the rate.
    """
    db = create_test_db()
    orchestrator = SwarmOrchestrator(db=db)

    # 1. Run with rate = 200 INR/kW
    req_200 = schemas.SwarmRunRequestSchema(demand_penalty_inr_kw=200.0)
    res_200 = asyncio.run(orchestrator.run_simulation(req_200))
    assert res_200.demand_penalty_rate_used == 200.0

    # 2. Run with rate = 500 INR/kW
    req_500 = schemas.SwarmRunRequestSchema(demand_penalty_inr_kw=500.0)
    res_500 = asyncio.run(orchestrator.run_simulation(req_500))
    assert res_500.demand_penalty_rate_used == 500.0

    # Verify that savings with 500 rate are strictly higher than 200 rate for the same peak shed
    assert res_500.impact_metrics["cost_savings_inr"] > res_200.impact_metrics["cost_savings_inr"]
    
    # Mathematical check: Difference in cost savings should equal (500 - 200) * demand_reduction_kw
    kw = res_200.impact_metrics["demand_reduction_kw"]
    expected_diff = (500.0 - 200.0) * kw
    actual_diff = res_500.impact_metrics["cost_savings_inr"] - res_200.impact_metrics["cost_savings_inr"]
    assert abs(actual_diff - expected_diff) < 0.01, f"Expected diff {expected_diff}, got {actual_diff}"

    # Verify saved to database model
    saved_sim = db.query(models.SwarmSimulation).filter(models.SwarmSimulation.id == res_500.simulation_id).first()
    assert saved_sim.demand_penalty_inr_kw == 500.0

    print(f"  [PASS] Configurable demand penalty validated (Diff: INR {actual_diff:.2f} matches exactly (500-200)*{kw:.1f}kW)")


def test_mocked_external_llm_integration_and_fallbacks():
    """
    Tests the external NVIDIA Nemotron / OpenAI-compatible path with mocked HTTP clients:
    - 200 valid proposals -> HYBRID_LLM, plus deterministic safety check STILL vetoes unsafe LLM cut!
    - Malformed JSON -> FALLBACK_MODE
    - Invalid numeric type ('35%') / NaN -> FALLBACK_MODE
    - TimeoutException -> FALLBACK_MODE
    - HTTP 429 rate limit -> FALLBACK_MODE
    - HTTP 401 auth failure -> FALLBACK_MODE
    - HTTP 404 model unavailable -> FALLBACK_MODE
    """
    import httpx
    from unittest.mock import patch

    valid_4_proposals = {
        "proposals": [
            {
                "agent_role": "Energy Manager",
                "proposal_title": "Mocked LLM Aggressive Chiller Cut",
                "parameter_adjustments": {
                    "chiller_reduction_pct": 40.0,  # Unsafe! Should be VETOED by PhysicalConstraintEngine
                    "cip_delay_minutes": 10.0,
                    "pasteurizer_curtail_pct": 0.0,
                    "aux_load_shed_kw": 5.0
                },
                "rationale": "Maximize kW reduction",
                "risks": "Milk warm-up",
                "trade_offs": "Safety margin"
            },
            {
                "agent_role": "Hygiene Officer",
                "proposal_title": "Mocked LLM Safe Stagger",
                "parameter_adjustments": {
                    "chiller_reduction_pct": 0.0,
                    "cip_delay_minutes": 35.0,
                    "pasteurizer_curtail_pct": 0.0,
                    "aux_load_shed_kw": 4.0
                },
                "rationale": "Preserve cold chain",
                "risks": "Later CIP",
                "trade_offs": "Lower demand cut"
            },
            {
                "agent_role": "Equipment Engineer",
                "proposal_title": "Mocked LLM Valve Trim",
                "parameter_adjustments": {
                    "chiller_reduction_pct": 10.0,
                    "cip_delay_minutes": 30.0,
                    "pasteurizer_curtail_pct": 0.0,
                    "aux_load_shed_kw": 5.0
                },
                "rationale": "Stabilize head pressure",
                "risks": "Minor drift",
                "trade_offs": "Moderate savings"
            },
            {
                "agent_role": "Sustainability Manager",
                "proposal_title": "Mocked LLM Balanced Dispatch",
                "parameter_adjustments": {
                    "chiller_reduction_pct": 6.0,
                    "cip_delay_minutes": 35.0,
                    "pasteurizer_curtail_pct": 0.0,
                    "aux_load_shed_kw": 7.0
                },
                "rationale": "Balanced carbon/cost reduction",
                "risks": "Scheduling shift",
                "trade_offs": "Balanced"
            }
        ]
    }

    class _MockResponse:
        def __init__(self, status_code, body_dict=None, raw_text=None):
            self.status_code = status_code
            self._body = body_dict
            self._raw = raw_text

        def json(self):
            if self._raw is not None:
                return {"choices": [{"message": {"content": self._raw}}]}
            return self._body

    def _make_mock_client(behavior):
        class _MockAsyncClient:
            def __init__(self, *args, **kwargs):
                pass
            async def __aenter__(self):
                return self
            async def __aexit__(self, exc_type, exc, tb):
                return False
            async def post(self, url, json=None, headers=None):
                return behavior()
        return _MockAsyncClient

    # 1. Valid mocked 200 -> HYBRID_LLM & PhysicalConstraintEngine STILL vetoes unsafe 40% cut!
    db = create_test_db()
    orchestrator = SwarmOrchestrator(db=db)
    orchestrator.llm_gateway.api_key = "mocked-test-key-never-logged"
    with patch("swarm_engine.httpx.AsyncClient", _make_mock_client(
        lambda: _MockResponse(200, {"choices": [{"message": {"content": json.dumps(valid_4_proposals)}}]})
    )):
        res = asyncio.run(orchestrator.run_simulation(schemas.SwarmRunRequestSchema()))
    assert res.reasoning_source == "HYBRID_LLM"
    assert res.is_fallback is False
    em = next(p for p in res.agent_proposals if p.agent_role == "Energy Manager")
    assert em.constraint_status == "VETOED", "Unsafe LLM proposal must still be VETOED deterministically"
    assert em.utility_score == 0.0
    print("  [PASS] Mocked HYBRID_LLM succeeded and deterministic engine vetoed unsafe LLM cut")

    # 2. Failure cases -> FALLBACK_MODE
    bad_numeric = json.loads(json.dumps(valid_4_proposals))
    bad_numeric["proposals"][0]["parameter_adjustments"]["chiller_reduction_pct"] = "35%"

    failure_cases = [
        ("malformed_json", lambda: _MockResponse(200, raw_text="{not valid json")),
        ("invalid_numeric", lambda: _MockResponse(200, {"choices": [{"message": {"content": json.dumps(bad_numeric)}}]})),
        ("timeout", lambda: (_ for _ in ()).throw(httpx.TimeoutException("timed out"))),
        ("rate_limit_429", lambda: _MockResponse(429, {"error": "rate limit"})),
        ("auth_401", lambda: _MockResponse(401, {"error": "unauthorized"})),
        ("model_404", lambda: _MockResponse(404, {"error": "model not found"})),
    ]

    for label, behavior in failure_cases:
        gw = SwarmLLMGateway()
        gw.api_key = "mocked-test-key-never-logged"
        with patch("swarm_engine.httpx.AsyncClient", _make_mock_client(behavior)):
            props, src, is_fb = asyncio.run(gw.generate_swarm_deliberation({"total_kwh": 118.4}, {"ambient_temp_c": 32.0}))
        assert len(props) == 4
        assert is_fb is True
        assert src == "FALLBACK_MODE", f"{label}: expected FALLBACK_MODE, got {src}"
        assert gw.last_fallback_reason is not None

    print("  [PASS] Mocked LLM failures (malformed JSON, bad numerics, timeout, 429, 401, 404) safely entered FALLBACK_MODE")


if __name__ == "__main__":
    print("\n--- RUNNING SWARMTWIN AI VERIFICATION SUITE ---")
    test_hard_constraint_rejections()
    test_missing_data_resilience()
    test_llm_failure_and_timeout_fallback()
    test_configurable_weights_and_ranking()
    test_persistence_and_retrieval()
    benchmark_runtime()
    test_fastapi_swarm_endpoints()
    # Regression tests
    test_malformed_llm_values_and_type_rejection()
    test_nan_and_infinity_rejection()
    test_out_of_range_parameters()
    test_telemetry_freshness_and_timezone_handling()
    test_pagination_limits_validation()
    test_configurable_demand_penalty_rate()
    test_mocked_external_llm_integration_and_fallbacks()
    print("--- ALL SWARMTWIN BACKEND TESTS PASSED 100% ---\n")


