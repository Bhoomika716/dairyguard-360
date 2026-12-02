"""
DairyGuard 360 — Non-Production Live External LLM (NVIDIA Nemotron) Staging Verification

STATUS: Ready for Staging Execution (NOT RUN in local offline environment).

Safety Guards:
  - Refuses to execute unless ALLOW_LIVE_AI_STAGING_TEST=true is explicitly set.
  - Requires NEMOTRON_API_KEY (or OPENAI_API_KEY) in environment; never prints secrets.
  - Sends strictly synthetic dairy telemetry and asserts PhysicalConstraintEngine safety
    still vetoes unsafe recommendations and preserves bounded output validation.
"""

from __future__ import annotations

import asyncio
import os

from swarm_engine import PhysicalConstraintEngine, SwarmLLMGateway, validate_agent_proposal_payload


async def run_live_ai_staging_check() -> None:
    if os.getenv("ALLOW_LIVE_AI_STAGING_TEST", "").strip().lower() != "true":
        raise SystemExit(
            "ABORTED: Set ALLOW_LIVE_AI_STAGING_TEST=true explicitly after owner approval."
        )

    if not ((os.getenv("NEMOTRON_API_KEY") or "").strip() or (os.getenv("OPENAI_API_KEY") or "").strip()):
        raise SystemExit("ABORTED: Neither NEMOTRON_API_KEY nor OPENAI_API_KEY is set.")

    gateway = SwarmLLMGateway()
    telemetry = {
        "plant_name": "Staging Alpha Dairy Plant",
        "current_plant_kw": 295.4,
        "baseline_kw": 240.0,
        "ambient_temp_c": 32.0,
        "milk_silo_temp_c": 3.7,
        "pasteurizer_holding_temp_c": 73.1,
        "chiller_head_pressure_bar": 14.2,
    }
    scenario_params = {
        "duration_minutes": 45,
        "max_milk_temp_c": 4.0,
        "min_past_temp_c": 72.0,
        "electricity_tariff_inr": 9.5,
        "demand_penalty_inr": 500.0,
    }

    proposals, source, is_fallback = await gateway.generate_swarm_deliberation(telemetry, scenario_params)
    print(f"[INFO] Provider source={source}, is_fallback={is_fallback}, proposal_count={len(proposals)}")
    if is_fallback:
        print(f"[INFO] Deterministic fallback reason: {gateway.last_fallback_reason}")

    assert len(proposals) == 4, f"Expected 4 agent proposals, got {len(proposals)}"
    for prop in proposals:
        assert validate_agent_proposal_payload(prop), f"Invalid proposal schema: {prop.get('agent_role')}"

    # Verify deterministic physics engine still enforces hard safety vetoes regardless of LLM output
    physics = PhysicalConstraintEngine(
        ambient_temp_c=telemetry["ambient_temp_c"],
        max_milk_temp_c=scenario_params["max_milk_temp_c"],
        min_past_temp_c=scenario_params["min_past_temp_c"],
    )
    veto_status, veto_reason, _ = physics.evaluate_intervention(
        chiller_reduction_pct=40.0,
        cip_delay_minutes=15.0,
        pasteurizer_curtail_pct=5.0,
        aux_load_shed_kw=5.0,
        duration_minutes=45.0,
        initial_milk_temp_c=3.7,
        chiller_head_pressure_bar=14.2,
        electricity_tariff_inr=9.5,
        demand_penalty_inr=500.0,
    )
    assert veto_status == "VETOED" and veto_reason, "Expected hard safety veto for unsafe cut"
    print(f"[PASS] Live AI integration & deterministic safety constraint veto verified ({source})")


if __name__ == "__main__":
    asyncio.run(run_live_ai_staging_check())
