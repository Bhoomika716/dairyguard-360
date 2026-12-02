from datetime import datetime
from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, Boolean, Text
from sqlalchemy.orm import relationship
from database import Base


class Plant(Base):
    __tablename__ = "plants"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, default="Alpha Dairy Plant - Sector 4")
    code = Column(String, default="PLANT-IND-01")
    location = Column(String, default="Bengaluru Industrial Hub")
    daily_capacity_litres = Column(Float, default=50000.0)
    created_at = Column(DateTime, default=datetime.utcnow)


class UserProfile(Base):
    __tablename__ = "user_profiles"

    id = Column(String(64), primary_key=True, index=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    full_name = Column(String(120), nullable=False)
    # Canonical roles: plant_manager, quality_manager, maintenance_manager, sustainability_manager, consumer
    role = Column(String(32), nullable=False, default="consumer", index=True)
    plant_id = Column(Integer, ForeignKey("plants.id"), nullable=True, index=True)
    # NULL for Supabase Auth-managed users; PBKDF2-HMAC-SHA256 hash in LOCAL_DEV_JWT mode
    password_hash = Column(String(255), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    assigned_by = Column(String(64), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    plant = relationship("Plant")


class RevokedToken(Base):
    __tablename__ = "revoked_tokens"

    jti = Column(String(64), primary_key=True, index=True)
    user_id = Column(String(64), ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False, index=True)
    revoked_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(String(64), ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String(64), unique=True, nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False, index=True)
    used = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Machine(Base):
    __tablename__ = "machines"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("plants.id"), default=1, nullable=False, index=True)
    name = Column(String)
    code = Column(String, nullable=True)
    zone = Column(String)
    status = Column(String, default="NORMAL")
    power_rating_kw = Column(Float, default=45.0)
    current_kw = Column(Float, default=45.0)
    normal_kw = Column(Float, default=45.0)
    health_score = Column(Float, default=95.0)
    operating_state = Column(String, default="RUNNING")
    anomaly_status = Column(String, default="NORMAL")
    temperature_c = Column(Float, nullable=True)
    last_maintenance = Column(String, default="2026-09-15")
    recommended_action = Column(Text, nullable=True)


class ProductionRecord(Base):
    __tablename__ = "production_records"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("plants.id"), default=1, nullable=False, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)
    line_name = Column(String, default="Production Line A")
    volume_litres = Column(Float)
    batch_number = Column(String)
    status = Column(String, default="NORMAL")


class EnergyReading(Base):
    __tablename__ = "energy_readings"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("plants.id"), default=1, nullable=False, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)
    machine_id = Column(Integer, ForeignKey("machines.id"), nullable=True)
    total_kwh = Column(Float)
    power_factor = Column(Float, default=0.95)
    peak_load_kw = Column(Float)
    refrigeration_load_kwh = Column(Float)
    cleaning_load_kwh = Column(Float)
    processing_load_kwh = Column(Float)
    energy_per_litre = Column(Float)
    is_anomaly = Column(Boolean, default=False)

    machine = relationship("Machine")


class HygieneInspection(Base):
    __tablename__ = "hygiene_inspections"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("plants.id"), default=1, nullable=False, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)
    zone = Column(String)
    inspector_name = Column(String)
    overall_score = Column(Float)
    risk_level = Column(String, default="LOW")
    status = Column(String, default="PASSED")
    missed_checks = Column(Integer, default=0)
    last_check_time = Column(String, nullable=True)


class HygieneChecklist(Base):
    __tablename__ = "hygiene_checklists"

    id = Column(Integer, primary_key=True, index=True)
    inspection_id = Column(Integer, ForeignKey("hygiene_inspections.id"))
    item_name = Column(String)
    status = Column(String)
    notes = Column(Text, nullable=True)

    inspection = relationship("HygieneInspection")


class HygieneViolation(Base):
    __tablename__ = "hygiene_violations"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("plants.id"), default=1, nullable=False, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)
    zone = Column(String)
    title = Column(String)
    description = Column(Text)
    severity = Column(String, default="MEDIUM")
    status = Column(String, default="OPEN")


class CorrectiveAction(Base):
    __tablename__ = "corrective_actions"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("plants.id"), default=1, nullable=False, index=True)
    violation_id = Column(Integer, ForeignKey("hygiene_violations.id"), nullable=True)
    issue = Column(String)
    area = Column(String)
    severity = Column(String)
    assigned_to = Column(String)
    due_date = Column(DateTime)
    status = Column(String, default="OPEN")
    resolution = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class PackagingRecord(Base):
    __tablename__ = "packaging_records"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("plants.id"), default=1, nullable=False, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)
    packaging_produced_qty = Column(Integer)
    packaging_type = Column(String)
    weight_kg = Column(Float)
    recovered_qty = Column(Integer, default=0)


class WasteLog(Base):
    __tablename__ = "waste_logs"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("plants.id"), default=1, nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)
    type = Column(String)
    qty = Column(Float)
    unit = Column(String, default="kg")
    status = Column(String, default="Scheduled")
    collection_date = Column(String, nullable=True)
    processing_method = Column(String, default="Recycling Plant")
    recycling_rate_pct = Column(Float, default=85.0)


class ConsumerReturn(Base):
    __tablename__ = "consumer_returns"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("plants.id"), default=1, nullable=False, index=True)
    consumer_user_id = Column(String(64), ForeignKey("user_profiles.id"), nullable=True, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)
    consumer_name = Column(String, default="Eco Citizen")
    packaging_id = Column(String)
    packaging_type = Column(String)
    quantity = Column(Integer)
    weight_grams = Column(Float)
    collection_center = Column(String)
    reward_points_earned = Column(Integer)
    co2e_avoided_kg = Column(Float)


class CollectionCenter(Base):
    __tablename__ = "collection_centers"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("plants.id"), default=1, nullable=False, index=True)
    name = Column(String)
    code = Column(String)
    daily_target_qty = Column(Integer)
    collected_today_qty = Column(Integer)
    recovery_percentage = Column(Float)
    consumer_participation_count = Column(Integer)
    status = Column(String, default="ACTIVE")


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("plants.id"), default=1, nullable=False, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)
    category = Column(String)
    severity = Column(String)
    title = Column(String)
    message = Column(Text)
    affected_target = Column(String, nullable=True)
    observed_value = Column(String, nullable=True)
    expected_value = Column(String, nullable=True)
    deviation = Column(String, nullable=True)
    recommended_action = Column(Text, nullable=True)
    status = Column(String, default="NEW")
    assigned_to = Column(String, nullable=True)


class AIInsight(Base):
    __tablename__ = "ai_insights"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("plants.id"), default=1, nullable=False, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)
    category = Column(String)
    severity = Column(String)
    title = Column(String)
    evidence = Column(Text)
    possible_cause = Column(Text)
    recommended_action = Column(Text)
    confidence_score = Column(Float, default=0.92)


class SustainabilityScore(Base):
    __tablename__ = "sustainability_scores"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("plants.id"), default=1, nullable=False, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)
    overall_score = Column(Float)
    energy_score = Column(Float)
    hygiene_score = Column(Float)
    waste_score = Column(Float)
    operations_score = Column(Float)
    carbon_co2e_tonnes = Column(Float)


class PlantHealthScore(Base):
    __tablename__ = "plant_health_scores"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("plants.id"), default=1, nullable=False, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)
    overall_health = Column(Float)
    energy_health = Column(Float)
    hygiene_health = Column(Float)
    production_health = Column(Float)
    waste_health = Column(Float)
    alert_health = Column(Float)


class SimulationScenario(Base):
    __tablename__ = "simulation_scenarios"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("plants.id"), default=1, nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    name = Column(String, default="Custom Scenario")
    production_volume_change_pct = Column(Float)
    cleaning_frequency_change = Column(Float)
    energy_efficiency_change_pct = Column(Float)
    packaging_recovery_change_pct = Column(Float)
    recycling_rate_change_pct = Column(Float)

    predicted_energy_kwh_pct = Column(Float)
    predicted_waste_qty_pct = Column(Float)
    predicted_recovery_rate_pct = Column(Float)
    predicted_hygiene_risk_pct = Column(Float)
    predicted_carbon_impact_pct = Column(Float)
    predicted_sustainability_score_change = Column(Float)
    ai_explanation = Column(Text)


class SwarmSimulation(Base):
    __tablename__ = "swarm_simulations"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("plants.id"), default=1, nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)
    scenario_type = Column(String, default="ENERGY_SPIKE")
    status = Column(String, default="COMPLETED")
    runtime_ms = Column(Float, default=0.0)
    reasoning_source = Column(String, default="HYBRID_LLM")
    is_fallback = Column(Boolean, default=False)

    baseline_kwh = Column(Float, nullable=True)
    spike_kwh = Column(Float, nullable=True)
    peak_demand_kw = Column(Float, nullable=True)
    ambient_temp_c = Column(Float, default=32.0)
    electricity_tariff_inr = Column(Float, default=9.5)
    demand_penalty_inr_kw = Column(Float, default=350.0)
    telemetry_status = Column(String, default="FRESH")
    weights_json = Column(Text, nullable=True)

    selected_intervention = Column(String, nullable=True)
    executive_summary = Column(Text, nullable=True)
    is_validated = Column(Boolean, default=True)
    uncertainty_level = Column(String, default="LOW")
    assumptions_json = Column(Text, nullable=True)

    demand_reduction_kw = Column(Float, default=0.0)
    energy_reduction_pct = Column(Float, default=0.0)
    cost_savings_inr = Column(Float, default=0.0)
    carbon_avoided_kg = Column(Float, default=0.0)
    final_milk_temp_c = Column(Float, default=3.8)
    pasteurizer_temp_c = Column(Float, default=72.2)
    hygiene_score_final = Column(Float, default=98.0)
    equipment_stress_delta = Column(Float, default=-10.0)

    agent_logs = relationship("SwarmAgentLog", back_populates="simulation", cascade="all, delete-orphan")


class SwarmAgentLog(Base):
    __tablename__ = "swarm_agent_logs"

    id = Column(Integer, primary_key=True, index=True)
    simulation_id = Column(Integer, ForeignKey("swarm_simulations.id", ondelete="CASCADE"), index=True)
    agent_role = Column(String, index=True)
    proposal_title = Column(String)
    parameters_json = Column(Text, nullable=True)
    rationale = Column(Text)
    risks = Column(Text)
    trade_offs = Column(Text)

    constraint_status = Column(String, default="PASSED")
    veto_reason = Column(Text, nullable=True)
    calculated_milk_temp_c = Column(Float, nullable=True)
    calculated_demand_reduction_kw = Column(Float, nullable=True)
    utility_score = Column(Float, default=0.0)
    rank = Column(Integer, default=0)

    simulation = relationship("SwarmSimulation", back_populates="agent_logs")
