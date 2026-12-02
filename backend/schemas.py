from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime

class PlantSchema(BaseModel):
    id: int
    name: str
    code: str
    location: str
    daily_capacity_litres: float
    created_at: datetime

    class Config:
        from_attributes = True

class KPICardSchema(BaseModel):
    title: str
    value: str
    numeric_value: float
    unit: str
    previous_value: str
    change_pct: float
    status: str # EXCELLENT, NORMAL, ATTENTION, CRITICAL
    trend: List[float]

class DashboardOverviewSchema(BaseModel):
    plant_status: str
    last_updated: str
    ai_summary: str
    kpis: dict
    line_statuses: List[dict]

class MachineSchema(BaseModel):
    id: int
    name: str
    zone: str
    status: str
    power_rating_kw: float

    class Config:
        from_attributes = True

class EnergyReadingSchema(BaseModel):
    id: int
    timestamp: datetime
    machine_id: Optional[int]
    total_kwh: float
    power_factor: float
    peak_load_kw: float
    refrigeration_load_kwh: float
    cleaning_load_kwh: float
    processing_load_kwh: float
    energy_per_litre: float
    is_anomaly: bool

    class Config:
        from_attributes = True

class HygieneInspectionSchema(BaseModel):
    id: int
    timestamp: datetime
    zone: str
    inspector_name: str
    overall_score: float
    risk_level: str
    status: str

    class Config:
        from_attributes = True

class HygieneChecklistSchema(BaseModel):
    id: int
    inspection_id: int
    item_name: str
    status: str
    notes: Optional[str]

    class Config:
        from_attributes = True

class CorrectiveActionCreateSchema(BaseModel):
    issue: str = Field(..., min_length=2, max_length=300)
    area: str = Field(..., min_length=2, max_length=120)
    severity: str = Field("MEDIUM", pattern="^(LOW|MEDIUM|HIGH|CRITICAL|low|medium|high|critical)$")
    assigned_to: str = Field(..., min_length=2, max_length=120)
    due_date: Optional[str] = None
    status: str = Field("OPEN", pattern="^(OPEN|IN PROGRESS|RESOLVED|open|in progress|resolved)$")
    resolution: Optional[str] = Field(None, max_length=500)

class CorrectiveActionUpdateSchema(BaseModel):
    status: str = Field(..., pattern="^(OPEN|IN PROGRESS|RESOLVED|open|in progress|resolved)$")
    resolution: Optional[str] = Field(None, max_length=500)

class CorrectiveActionSchema(BaseModel):
    id: int
    violation_id: Optional[int]
    issue: str
    area: str
    severity: str
    assigned_to: str
    due_date: datetime
    status: str
    resolution: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True

class ConsumerReturnCreateSchema(BaseModel):
    consumer_name: str = Field("Eco Citizen", min_length=1, max_length=120)
    packaging_id: str = Field(..., min_length=2, max_length=80)
    packaging_type: str = Field(..., min_length=2, max_length=80)
    quantity: int = Field(..., ge=1, le=5000)
    collection_center: str = Field(..., min_length=2, max_length=120)

class ConsumerReturnResponseSchema(BaseModel):
    id: int
    consumer_name: str
    packaging_id: str
    packaging_type: str
    quantity: int
    weight_grams: float
    collection_center: str
    reward_points_earned: int
    co2e_avoided_kg: float
    timestamp: datetime

    class Config:
        from_attributes = True

class SimulationRequestSchema(BaseModel):
    production_volume_change_pct: float = Field(0.0, ge=-50.0, le=100.0)
    cleaning_frequency_change: float = Field(0.0, ge=-4.0, le=10.0)
    energy_efficiency_change_pct: float = Field(0.0, ge=-50.0, le=60.0)
    packaging_recovery_change_pct: float = Field(0.0, ge=-50.0, le=60.0)
    recycling_rate_change_pct: float = Field(0.0, ge=-20.0, le=80.0)

class SimulationResultSchema(BaseModel):
    predicted_energy_kwh_pct: float
    predicted_waste_qty_pct: float
    predicted_recovery_rate_pct: float
    predicted_hygiene_risk_pct: float
    predicted_carbon_impact_pct: float
    predicted_sustainability_score_change: float
    ai_explanation: str
    current_metrics: dict
    simulated_metrics: dict

class AlertActionSchema(BaseModel):
    alert_id: int = Field(..., ge=1)
    action: str = Field(..., pattern="^(ACKNOWLEDGE|ASSIGN|RESOLVE)$")
    assigned_to: Optional[str] = Field(None, min_length=1, max_length=120)

class AIQuestionSchema(BaseModel):
    question: str = Field(..., min_length=1, max_length=1000)

class WasteLogCreateSchema(BaseModel):
    type: str = Field(..., min_length=2, max_length=120)
    qty: float = Field(..., gt=0.0, le=100000.0)
    unit: str = Field("kg", pattern="^(kg|tonnes|units)$")
    processing_method: Optional[str] = Field("Recycling Plant", min_length=2, max_length=160)

# -------------------------------------------------------------------
# SWARMTWIN AI SCHEMAS
# -------------------------------------------------------------------
class SwarmWeightsSchema(BaseModel):
    hygiene: float = Field(0.40, ge=0.0, le=1.0)
    equipment_safety: float = Field(0.30, ge=0.0, le=1.0)
    energy_cost: float = Field(0.20, ge=0.0, le=1.0)
    sustainability: float = Field(0.10, ge=0.0, le=1.0)

class SwarmRunRequestSchema(BaseModel):
    scenario_type: str = "ENERGY_SPIKE"
    peak_duration_minutes: float = Field(60.0, ge=5.0, le=240.0)
    ambient_temp_c: float = Field(32.0, ge=10.0, le=55.0)
    electricity_tariff_inr_kwh: float = Field(9.5, ge=1.0, le=50.0)
    demand_penalty_inr_kw: float = Field(350.0, ge=0.0, le=5000.0, description="Illustrative monthly maximum demand penalty rate in INR/kW")
    telemetry_freshness_threshold_hours: float = Field(2.0, ge=0.1, le=72.0, description="Threshold in hours to classify telemetry as FRESH vs STALE")
    max_allowed_milk_temp_c: float = Field(4.0, ge=0.0, le=10.0)
    min_pasteurizer_temp_c: float = Field(72.0, ge=65.0, le=85.0)
    weights: Optional[SwarmWeightsSchema] = None

class SwarmAgentProposalSchema(BaseModel):
    agent_role: str
    proposal_title: str
    parameter_adjustments: dict
    rationale: str
    risks: str
    trade_offs: str
    constraint_status: str # PASSED, VETOED, or UNVERIFIED
    veto_reason: Optional[str] = None
    calculated_milk_temp_c: Optional[float] = None
    calculated_demand_reduction_kw: Optional[float] = None
    utility_score: float = 0.0
    rank: int = 0

class SwarmSimulationResponseSchema(BaseModel):
    simulation_id: int
    created_at: str
    scenario_type: str
    status: str
    runtime_ms: float
    reasoning_source: str
    is_fallback: bool
    telemetry_status: str # FRESH, STALE, MISSING, SIMULATED
    demand_penalty_rate_used: float
    selected_intervention: str
    executive_summary: str
    is_validated: bool
    uncertainty_level: str
    assumptions: List[str]
    impact_metrics: dict
    agent_proposals: List[SwarmAgentProposalSchema]
    weights_used: dict
    telemetry_snapshot: dict


# -------------------------------------------------------------------
# AUTHENTICATION & USER PROFILE SCHEMAS
# -------------------------------------------------------------------
class UserRegisterSchema(BaseModel):
    email: str = Field(..., min_length=5, max_length=255, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(..., min_length=8, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=120)
    # Optional fields detected strictly to reject self-escalation attempts (HTTP 403)
    role: Optional[str] = None
    plant_id: Optional[int] = None


class UserLoginSchema(BaseModel):
    email: str = Field(..., min_length=5, max_length=255, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(..., min_length=1, max_length=128)


class ForgotPasswordSchema(BaseModel):
    email: str = Field(..., min_length=5, max_length=255, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class ResetPasswordSchema(BaseModel):
    token: str = Field(..., min_length=10, max_length=256)
    new_password: str = Field(..., min_length=8, max_length=128)


class UserProfileUpdateSchema(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=120)
    # Optional fields detected strictly to reject privilege escalation attempts (HTTP 403)
    role: Optional[str] = None
    plant_id: Optional[int] = None
    is_active: Optional[bool] = None




