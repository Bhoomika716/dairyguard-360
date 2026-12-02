import hashlib
import os
import random
import secrets
import uuid
from datetime import datetime, timedelta
from typing import List, Optional
from fastapi import FastAPI, Depends, HTTPException, Query, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from database import engine, SessionLocal, Base, get_db
import models
import schemas
from simulation_engine import simulation_engine
from anomaly_engine import anomaly_engine
from ai_advisor import ai_advisor
from seed import seed_database
from swarm_engine import SwarmOrchestrator
from auth import (
    VALID_ROLES,
    ROLE_LABELS,
    bearer_scheme,
    get_auth_provider_mode,
    is_local_dev_auth_enabled,
    validate_auth_runtime_configuration,
    hash_password,
    verify_password,
    create_access_token,
    verify_jwt_token,
    get_current_user,
    require_roles,
    resolve_user_plant_id,
    plant_scoped_id_param,
)
from rate_limit import check_auth_rate_limit, check_ai_rate_limit

from contextlib import asynccontextmanager


def _serialize_user(user: models.UserProfile) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "role_label": ROLE_LABELS.get(user.role, user.role.replace("_", " ").title()),
        "plant_id": user.plant_id,
        "is_active": bool(user.is_active),
        "assigned_by": user.assigned_by,
        "provider_mode": get_auth_provider_mode(),
    }


def _anonymize_display_name(full_name: str, is_self: bool) -> str:
    cleaned = (full_name or "Participant").strip()
    if is_self:
        return cleaned
    parts = cleaned.split()
    if len(parts) >= 2:
        return f"{parts[0]} {parts[-1][0].upper()}."
    return f"{cleaned[:3]}***" if len(cleaned) > 3 else cleaned


@asynccontextmanager
async def lifespan(app: FastAPI):
    validate_auth_runtime_configuration(strict=True)
    try:
        Base.metadata.create_all(bind=engine)
        if engine.dialect.name == "sqlite":
            db = SessionLocal()
            try:
                if db.query(models.Machine).count() == 0 or db.query(models.UserProfile).count() == 0:
                    seed_database()
            finally:
                db.close()
    except Exception as e:
        print(f"Warning: Database initialization error on startup: {e}")
    yield

app = FastAPI(
    title="DairyGuard 360 API",
    description="Backend API for AI-Powered Dairy Plant Energy, Hygiene & Circular Packaging Intelligence Platform",
    version="1.1.0",
    lifespan=lifespan
)

frontend_url = os.getenv("FRONTEND_URL")
allowed_origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://dairyguard-360.vercel.app",
]
if frontend_url:
    cleaned_frontend = frontend_url.strip().rstrip("/")
    if cleaned_frontend and cleaned_frontend not in allowed_origins:
        allowed_origins.append(cleaned_frontend)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"^https://([a-zA-Z0-9_-]+\.)*vercel\.app$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def read_root():
    return {
        "platform": "DairyGuard 360",
        "status": "OPERATIONAL",
        "system": "Smart Dairy Command Center",
        "auth_mode": get_auth_provider_mode(),
        "timestamp": datetime.utcnow().isoformat()
    }


@app.get("/api/health")
def health_check(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {
        "status": "HEALTHY",
        "environment": os.getenv("ENVIRONMENT", "development").strip().lower(),
        "database_dialect": engine.dialect.name,
        "auth_mode": get_auth_provider_mode(),
        "local_dev_auth_enabled": is_local_dev_auth_enabled(db),
        "demo_controls_enabled": is_demo_controls_enabled(),
        "timestamp": datetime.utcnow().isoformat(),
    }


# -------------------------------------------------------------------
# 0. AUTHENTICATION, USER PROFILE & PUBLIC PLATFORM OVERVIEW
# -------------------------------------------------------------------
@app.get("/api/auth/config")
def get_auth_config(db: Session = Depends(get_db)):
    provider_mode = get_auth_provider_mode()
    return {
        "provider_mode": provider_mode,
        "supabase_configured": provider_mode == "SUPABASE_AUTH",
        "local_dev_jwt_enabled": is_local_dev_auth_enabled(db),
        "valid_roles": sorted(VALID_ROLES),
        "environment": os.getenv("ENVIRONMENT", "development").strip().lower(),
    }


@app.post("/api/auth/register", dependencies=[Depends(check_auth_rate_limit)])
def register_consumer(payload: schemas.UserRegisterSchema, db: Session = Depends(get_db)):
    if get_auth_provider_mode() == "SUPABASE_AUTH":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Use Supabase Auth client signUp when SUPABASE_AUTH mode is active.",
        )
    if not is_local_dev_auth_enabled(db):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Local development registration is disabled outside isolated local development environments.",
        )

    if payload.role is not None and payload.role.strip().lower() != "consumer":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Self-registration is restricted to Consumer accounts. Staff roles must be assigned by an administrator.",
        )
    if payload.plant_id is not None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Self-registration cannot assign internal plant scope.",
        )

    email_norm = payload.email.strip().lower()
    existing = db.query(models.UserProfile).filter(func.lower(models.UserProfile.email) == email_norm).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = models.UserProfile(
        id=str(uuid.uuid4()),
        email=email_norm,
        full_name=payload.full_name.strip(),
        role="consumer",
        plant_id=None,
        password_hash=hash_password(payload.password),
        is_active=True,
        assigned_by="self_register",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token, _jti, expires_at = create_access_token(user)
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_at": expires_at.isoformat() + "Z",
        "provider_mode": get_auth_provider_mode(),
        "user": _serialize_user(user),
    }


@app.post("/api/auth/login", dependencies=[Depends(check_auth_rate_limit)])
def login_user(payload: schemas.UserLoginSchema, db: Session = Depends(get_db)):
    if get_auth_provider_mode() == "SUPABASE_AUTH":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Use Supabase Auth client signInWithPassword when SUPABASE_AUTH mode is active.",
        )
    if not is_local_dev_auth_enabled(db):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Local development login is disabled outside isolated local development environments.",
        )

    email_norm = payload.email.strip().lower()
    user = db.query(models.UserProfile).filter(func.lower(models.UserProfile.email) == email_norm).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is deactivated. Contact your plant administrator.",
        )

    token, _jti, expires_at = create_access_token(user)
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_at": expires_at.isoformat() + "Z",
        "provider_mode": get_auth_provider_mode(),
        "user": _serialize_user(user),
    }


@app.post("/api/auth/logout")
def logout_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    current_user: models.UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if credentials and credentials.credentials:
        payload = verify_jwt_token(credentials.credentials)
        jti = payload.get("jti")
        exp_ts = payload.get("exp")
        if jti:
            existing = db.query(models.RevokedToken).filter(models.RevokedToken.jti == jti).first()
            if not existing:
                exp_dt = datetime.utcfromtimestamp(exp_ts) if isinstance(exp_ts, (int, float)) else (datetime.utcnow() + timedelta(hours=2))
                db.add(
                    models.RevokedToken(
                        jti=str(jti),
                        user_id=current_user.id,
                        expires_at=exp_dt,
                    )
                )
                db.commit()
    return {"status": "SUCCESS", "message": "Signed out and session token revoked."}


@app.get("/api/auth/me")
def get_authenticated_me(current_user: models.UserProfile = Depends(get_current_user)):
    return _serialize_user(current_user)


@app.patch("/api/auth/profile")
def update_own_profile(
    payload: schemas.UserProfileUpdateSchema,
    current_user: models.UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.role is not None or payload.plant_id is not None or payload.is_active is not None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Role, plant scope, and activation status cannot be modified through profile self-service.",
        )

    if payload.full_name is not None:
        cleaned_name = payload.full_name.strip()
        if len(cleaned_name) < 2:
            raise HTTPException(status_code=422, detail="Full name must be at least 2 characters.")
        current_user.full_name = cleaned_name
        current_user.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(current_user)

    return _serialize_user(current_user)


@app.post("/api/auth/forgot-password", dependencies=[Depends(check_auth_rate_limit)])
def forgot_password(payload: schemas.ForgotPasswordSchema, db: Session = Depends(get_db)):
    if not is_local_dev_auth_enabled(db):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Local password recovery is disabled outside isolated local development environments.",
        )
    email_norm = payload.email.strip().lower()
    user = (
        db.query(models.UserProfile)
        .filter(func.lower(models.UserProfile.email) == email_norm, models.UserProfile.is_active.is_(True))
        .first()
    )
    response = {
        "status": "SUCCESS",
        "message": "If an active account exists for that email address, password reset instructions have been issued.",
    }
    if user:
        raw_token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        db.add(
            models.PasswordResetToken(
                user_id=user.id,
                token_hash=token_hash,
                expires_at=datetime.utcnow() + timedelta(minutes=30),
                used=False,
            )
        )
        db.commit()
        env = os.getenv("ENVIRONMENT", "development").strip().lower()
        preview_flag = os.getenv("DAIRYGUARD_LOCAL_RESET_PREVIEW", "false").strip().lower() in {"1", "true", "yes"}
        if engine.dialect.name == "sqlite" and env != "production" and preview_flag:
            response["local_reset_token_preview"] = raw_token
    return response


@app.post("/api/auth/reset-password", dependencies=[Depends(check_auth_rate_limit)])
def reset_password(payload: schemas.ResetPasswordSchema, db: Session = Depends(get_db)):
    if not is_local_dev_auth_enabled(db):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Local password reset is disabled outside isolated local development environments.",
        )
    token_hash = hashlib.sha256(payload.token.strip().encode("utf-8")).hexdigest()
    reset_row = (
        db.query(models.PasswordResetToken)
        .filter(
            models.PasswordResetToken.token_hash == token_hash,
            models.PasswordResetToken.used.is_(False),
            models.PasswordResetToken.expires_at >= datetime.utcnow(),
        )
        .first()
    )
    if not reset_row:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired password reset token.",
        )

    user = db.query(models.UserProfile).filter(models.UserProfile.id == reset_row.user_id).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Target account is unavailable.")

    user.password_hash = hash_password(payload.new_password)
    user.updated_at = datetime.utcnow()
    reset_row.used = True
    db.commit()
    return {"status": "SUCCESS", "message": "Password updated successfully. You may now log in."}


@app.get("/api/public/overview")
def get_public_platform_overview(db: Session = Depends(get_db)):
    """Public landing summary: aggregated non-sensitive telemetry and circular economy metrics only."""
    plant = db.query(models.Plant).filter(models.Plant.id == 1).first()
    latest_energy = db.query(models.EnergyReading).filter(models.EnergyReading.plant_id == 1).order_by(models.EnergyReading.timestamp.desc()).first()
    latest_hygiene = db.query(models.HygieneInspection).filter(models.HygieneInspection.plant_id == 1).order_by(models.HygieneInspection.timestamp.desc()).first()
    latest_score = db.query(models.SustainabilityScore).filter(models.SustainabilityScore.plant_id == 1).order_by(models.SustainabilityScore.timestamp.desc()).first()
    latest_health = db.query(models.PlantHealthScore).filter(models.PlantHealthScore.plant_id == 1).order_by(models.PlantHealthScore.timestamp.desc()).first()
    centers = db.query(models.CollectionCenter).filter(models.CollectionCenter.plant_id == 1).all()

    if centers:
        tot_col = sum(c.collected_today_qty for c in centers)
        tot_tgt = sum(c.daily_target_qty for c in centers)
        pkg_recovery = round((tot_col / max(1, tot_tgt)) * 100.0, 1)
    else:
        pkg_recovery = 0.0

    return {
        "platform": "DairyGuard 360",
        "plant_name": plant.name if plant else "Alpha Dairy Plant - Sector 4",
        "plant_status": "SYSTEM OPERATIONAL" if not simulation_engine.incident_active else "INCIDENT ATTENTION REQUIRED",
        "is_simulated": True,
        "auth_mode": get_auth_provider_mode(),
        "last_updated": datetime.utcnow().strftime("%H:%M:%S UTC"),
        "metrics": {
            "plant_health": round(latest_health.overall_health, 1) if latest_health else 89.0,
            "energy_intensity_kwh_l": round(latest_energy.energy_per_litre, 4) if latest_energy else 0.0021,
            "energy_kwh": round(latest_energy.total_kwh, 1) if latest_energy else 82.4,
            "hygiene_compliance_pct": round(latest_hygiene.overall_score, 1) if latest_hygiene else 94.8,
            "packaging_recovery_pct": pkg_recovery,
            "sustainability_score": int(round(latest_score.overall_score)) if latest_score else 87,
            "active_collection_hubs": len(centers),
        },
    }


# -------------------------------------------------------------------
# 1. EXECUTIVE DASHBOARD OVERVIEW & PLANT HEALTH SCORE
# -------------------------------------------------------------------
@app.get("/api/dashboard")
def get_dashboard_overview(
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    plant = db.query(models.Plant).filter(models.Plant.id == pid).first()
    latest_energy = db.query(models.EnergyReading).filter(models.EnergyReading.plant_id == pid).order_by(models.EnergyReading.timestamp.desc()).first()
    latest_prod = db.query(models.ProductionRecord).filter(models.ProductionRecord.plant_id == pid).order_by(models.ProductionRecord.timestamp.desc()).first()
    latest_hygiene = db.query(models.HygieneInspection).filter(models.HygieneInspection.plant_id == pid).order_by(models.HygieneInspection.timestamp.desc()).first()
    latest_score = db.query(models.SustainabilityScore).filter(models.SustainabilityScore.plant_id == pid).order_by(models.SustainabilityScore.timestamp.desc()).first()
    latest_health = db.query(models.PlantHealthScore).filter(models.PlantHealthScore.plant_id == pid).order_by(models.PlantHealthScore.timestamp.desc()).first()
    open_alerts_count = db.query(models.Alert).filter(
        models.Alert.plant_id == pid,
        models.Alert.status.in_(["NEW", "OPEN", "ACKNOWLEDGED", "ASSIGNED"])
    ).count()

    energy_readings = db.query(models.EnergyReading).filter(models.EnergyReading.plant_id == pid).order_by(models.EnergyReading.timestamp.desc()).limit(7).all()
    ordered_energy = list(reversed(energy_readings))
    energy_trend = [r.total_kwh for r in ordered_energy] if ordered_energy else [82.4]
    eff_trend = [r.energy_per_litre for r in ordered_energy] if ordered_energy else [0.0021]

    hygiene_history = db.query(models.HygieneInspection).filter(models.HygieneInspection.plant_id == pid).order_by(models.HygieneInspection.timestamp.desc()).limit(7).all()
    hygiene_trend = [h.overall_score for h in reversed(hygiene_history)] if hygiene_history else [94.8]

    score_history = db.query(models.SustainabilityScore).filter(models.SustainabilityScore.plant_id == pid).order_by(models.SustainabilityScore.timestamp.desc()).limit(7).all()
    ordered_scores = list(reversed(score_history))
    sust_trend = [s.overall_score for s in ordered_scores] if ordered_scores else [87.0]
    carbon_trend = [s.carbon_co2e_tonnes for s in ordered_scores] if ordered_scores else [1.82]

    summary_text = ai_advisor.generate_dashboard_summary(db, plant_id=pid)

    centers = db.query(models.CollectionCenter).filter(models.CollectionCenter.plant_id == pid).all()
    if centers:
        tot_col = sum(c.collected_today_qty for c in centers)
        tot_tgt = sum(c.daily_target_qty for c in centers)
        pkg_recovery_val = round((tot_col / max(1, tot_tgt)) * 100.0, 1)
    else:
        pkg_recovery_val = 0.0

    machines = db.query(models.Machine).filter(models.Machine.plant_id == pid).all()
    chiller_b = next((m for m in machines if "Chiller Unit B" in m.name), None)
    chiller_high = (chiller_b and chiller_b.status == "HIGH LOAD") or (latest_energy and latest_energy.total_kwh > 95)

    line_statuses = [
        {"name": "Production Line A", "status": "NORMAL", "load": "78%", "zone": "Processing"},
        {"name": "Production Line B", "status": "ATTENTION" if simulation_engine.incident_active else "NORMAL", "load": "92%" if simulation_engine.incident_active else "80%", "zone": "Processing"},
        {"name": "Packaging Unit 1", "status": "NORMAL", "load": "81%", "zone": "Packaging"},
        {"name": "Chiller Array A", "status": "HIGH LOAD" if chiller_high else "NORMAL", "load": "94%" if chiller_high else "76%", "zone": "Refrigeration"},
        {"name": "CIP Cleaning Station", "status": "VIOLATION" if simulation_engine.incident_active else "NORMAL", "load": "65%", "zone": "Cleaning"},
        {"name": "Waste Collection Network", "status": "BELOW TARGET" if pkg_recovery_val < 85 else "NORMAL", "load": f"{pkg_recovery_val}%", "zone": "Waste"}
    ]

    prev_energy = ordered_energy[-2].total_kwh if len(ordered_energy) >= 2 else (latest_energy.total_kwh if latest_energy else 82.4)
    curr_energy = latest_energy.total_kwh if latest_energy else 82.4
    energy_change_pct = round(((curr_energy - prev_energy) / max(1e-5, prev_energy)) * 100.0, 1)

    prev_eff = ordered_energy[-2].energy_per_litre if len(ordered_energy) >= 2 else (latest_energy.energy_per_litre if latest_energy else 0.0021)
    curr_eff = latest_energy.energy_per_litre if latest_energy else 0.0021
    eff_change_pct = round(((curr_eff - prev_eff) / max(1e-5, prev_eff)) * 100.0, 1)

    prev_hyg = hygiene_trend[-2] if len(hygiene_trend) >= 2 else (latest_hygiene.overall_score if latest_hygiene else 94.8)
    curr_hyg = latest_hygiene.overall_score if latest_hygiene else 94.8
    hyg_change_pct = round(((curr_hyg - prev_hyg) / max(1e-5, prev_hyg)) * 100.0, 1)

    prev_sust = sust_trend[-2] if len(sust_trend) >= 2 else (latest_score.overall_score if latest_score else 87.0)
    curr_sust = latest_score.overall_score if latest_score else 87.0
    sust_change_pct = round(((curr_sust - prev_sust) / max(1e-5, prev_sust)) * 100.0, 1)

    prev_carb = carbon_trend[-2] if len(carbon_trend) >= 2 else (latest_score.carbon_co2e_tonnes if latest_score else 1.82)
    curr_carb = latest_score.carbon_co2e_tonnes if latest_score else 1.82
    carb_change_pct = round(((curr_carb - prev_carb) / max(1e-5, prev_carb)) * 100.0, 1)

    kpis = {
        "energy_consumption": {
            "title": "Energy Consumption",
            "value": f"{curr_energy:.1f} kWh",
            "numeric_value": curr_energy,
            "unit": "kWh",
            "previous_value": f"{prev_energy:.1f} kWh",
            "change_pct": energy_change_pct,
            "status": "ATTENTION" if latest_energy and latest_energy.is_anomaly else "NORMAL",
            "trend": energy_trend
        },
        "energy_efficiency": {
            "title": "Energy Efficiency",
            "value": f"{curr_eff:.4f} kWh/L",
            "numeric_value": curr_eff,
            "unit": "kWh/L",
            "previous_value": f"{prev_eff:.4f} kWh/L",
            "change_pct": eff_change_pct,
            "status": "CRITICAL" if curr_eff > 0.0025 else ("ATTENTION" if curr_eff > 0.0020 else "NORMAL"),
            "trend": eff_trend
        },
        "hygiene_compliance": {
            "title": "Hygiene Compliance",
            "value": f"{curr_hyg:.1f}%",
            "numeric_value": curr_hyg,
            "unit": "%",
            "previous_value": f"{prev_hyg:.1f}%",
            "change_pct": hyg_change_pct,
            "status": "EXCELLENT" if curr_hyg >= 90 else "ATTENTION",
            "trend": hygiene_trend
        },
        "packaging_recovery": {
            "title": "Packaging Recovery",
            "value": f"{pkg_recovery_val:.1f}%",
            "numeric_value": pkg_recovery_val,
            "unit": "%",
            "previous_value": "72.1%",
            "change_pct": round(pkg_recovery_val - 72.1, 1),
            "status": "ATTENTION" if pkg_recovery_val < 85.0 else "EXCELLENT",
            "trend": [72.1, pkg_recovery_val]
        },
        "sustainability_score": {
            "title": "Sustainability Score",
            "value": f"{int(round(curr_sust))}/100",
            "numeric_value": curr_sust,
            "unit": "/100",
            "previous_value": f"{int(round(prev_sust))}/100",
            "change_pct": sust_change_pct,
            "status": "EXCELLENT" if curr_sust > 80 else "ATTENTION",
            "trend": sust_trend
        },
        "carbon_impact": {
            "title": "Carbon Impact (Simulated Estimate)",
            "value": f"{curr_carb:.2f} t",
            "numeric_value": curr_carb,
            "unit": "tonnes CO2e",
            "previous_value": f"{prev_carb:.2f} t",
            "change_pct": carb_change_pct,
            "status": "EXCELLENT" if curr_carb <= 2.0 else "ATTENTION",
            "trend": carbon_trend
        }
    }

    plant_health = {
        "overall_health": latest_health.overall_health if latest_health else 89.0,
        "energy_health": latest_health.energy_health if latest_health else 82.0,
        "hygiene_health": latest_health.hygiene_health if latest_health else curr_hyg,
        "production_health": latest_health.production_health if latest_health else 88.0,
        "waste_health": pkg_recovery_val,
        "alert_health": getattr(latest_health, "alert_health", 85.0) if latest_health else 85.0
    }

    return {
        "plant_status": "SYSTEM OPERATIONAL" if not simulation_engine.incident_active else "INCIDENT ATTENTION REQUIRED",
        "last_updated": datetime.utcnow().strftime("%H:%M:%S UTC"),
        "ai_summary": summary_text,
        "kpis": kpis,
        "plant_health": plant_health,
        "line_statuses": line_statuses,
        "demo_mode": simulation_engine.is_demo_mode,
        "demo_controls_enabled": is_demo_controls_enabled(),
        "total_production_litres": round(latest_prod.volume_litres, 1) if latest_prod else 42500.0,
        "open_alerts_count": open_alerts_count,
        "plant_info": {
            "name": plant.name if plant else "Alpha Dairy Plant - Sector 4",
            "code": plant.code if plant else "PLANT-IND-01",
            "location": plant.location if plant else "Bengaluru Industrial Hub",
            "daily_capacity_litres": plant.daily_capacity_litres if plant else 50000.0
        }
    }

# -------------------------------------------------------------------
# 2. TOP 3 RISKS & OPPORTUNITIES
# -------------------------------------------------------------------
@app.get("/api/risks-and-opportunities")
def get_risks_and_opportunities(
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    risks = []

    latest_energy = db.query(models.EnergyReading).filter(models.EnergyReading.plant_id == pid).order_by(models.EnergyReading.timestamp.desc()).first()
    open_violations = db.query(models.HygieneViolation).filter(models.HygieneViolation.plant_id == pid, models.HygieneViolation.status == "OPEN").all()
    centers = db.query(models.CollectionCenter).filter(models.CollectionCenter.plant_id == pid).all()

    # Risk 1: Energy
    if latest_energy and (latest_energy.is_anomaly or latest_energy.energy_per_litre > 0.0024):
        dev = round(((latest_energy.energy_per_litre - 0.0017) / 0.0017) * 100.0, 1)
        risks.append({
            "id": 1,
            "title": "Refrigeration Array Thermal Overload Spike",
            "severity": "CRITICAL" if latest_energy.energy_per_litre > 0.0027 else "HIGH",
            "domain": "Energy",
            "impact": f"+{dev}% kWh intensity deviation on Chiller Array A.",
            "recommended_action": "Stagger Pasteurizer Line B output by 15 mins to shed peak thermal load."
        })
    else:
        risks.append({
            "id": 1,
            "title": "Chiller Array Peak Thermal Vulnerability",
            "severity": "MEDIUM",
            "domain": "Energy",
            "impact": "Refrigeration represents 45% of daily plant energy draw.",
            "recommended_action": "Schedule CIP thermal cycles outside peak electrical tariff window."
        })

    # Risk 2: Waste / Packaging Collection
    underperforming = [c for c in centers if c.recovery_percentage < 80.0]
    if underperforming:
        worst = min(underperforming, key=lambda c: c.recovery_percentage)
        gap = round(85.0 - worst.recovery_percentage, 1)
        risks.append({
            "id": 2,
            "title": f"Packaging Recovery Below Target at {worst.name}",
            "severity": "HIGH" if worst.recovery_percentage < 65 else "MEDIUM",
            "domain": "Waste",
            "impact": f"Recovery rate sits at {worst.recovery_percentage}% vs target 85.0% (-{gap}% gap).",
            "recommended_action": f"Deploy logistics pickup to clear consumer drop box bottleneck at {worst.name}."
        })
    else:
        risks.append({
            "id": 2,
            "title": "Packaging Recovery Logistics Bottleneck",
            "severity": "LOW",
            "domain": "Waste",
            "impact": "Weekend consumer return spikes risk kiosk overflow.",
            "recommended_action": "Increase collection center pickup frequency on Saturdays."
        })

    # Risk 3: Hygiene
    if open_violations:
        v = open_violations[0]
        risks.append({
            "id": 3,
            "title": f"{v.zone} Hygiene Breach: {v.title}",
            "severity": v.severity,
            "domain": "Hygiene",
            "impact": v.description,
            "recommended_action": "Perform steam sterilization flush and complete corrective action."
        })
    else:
        risks.append({
            "id": 3,
            "title": "Filler Nozzle 3 Sanitation ATP Warning",
            "severity": "LOW",
            "domain": "Hygiene",
            "impact": "Swab ATP count reached 12 RLU (Approaching 15 RLU limit).",
            "recommended_action": "Perform preventative steam flush and inspect nozzle gasket seal."
        })

    opportunities = [
        {
            "id": 1,
            "title": "Optimize Chiller Array Thermal Schedule",
            "domain": "Energy",
            "potential_saving": "8.4% kWh Reduction",
            "description": "Shift CIP wash cycles away from 14:00-16:00 peak electrical tariff window."
        },
        {
            "id": 2,
            "title": "Expand Consumer Eco Reward Partner Outlets",
            "domain": "Waste",
            "potential_saving": "+11.0% Recovery Rate",
            "description": "Add 20 supermarket drop-off kiosks in high-density residential hubs."
        },
        {
            "id": 3,
            "title": "Stagger Pasteurization Batch Runs",
            "domain": "Operations",
            "potential_saving": "4.7% Energy intensity reduction",
            "description": "Smooth out thermal spikes between Line A and Line B."
        }
    ]

    return {"top_risks": risks, "top_opportunities": opportunities}

# -------------------------------------------------------------------
# 2.5 EQUIPMENT HEALTH CENTER
# -------------------------------------------------------------------
@app.get("/api/equipment")
def get_equipment_intelligence(
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "maintenance_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    machines = db.query(models.Machine).filter(models.Machine.plant_id == pid).all()
    recent_energy = db.query(models.EnergyReading).filter(models.EnergyReading.plant_id == pid).order_by(models.EnergyReading.timestamp.desc()).limit(7).all()
    energy_factors = [
        round((r.total_kwh / 82.4), 3) if r.total_kwh else 1.0
        for r in reversed(recent_energy)
    ]

    result = []
    for m in machines:
        c_kw = m.current_kw or m.power_rating_kw or 45.0
        n_kw = m.normal_kw or m.power_rating_kw or 45.0
        dev_pct = round(((c_kw - n_kw) / max(1.0, n_kw)) * 100.0, 1)

        health = m.health_score if m.health_score is not None else 92.0
        if dev_pct > 20:
            health = max(40.0, health - dev_pct * 0.5)

        if len(energy_factors) >= 2:
            trend = [round(n_kw * min(1.35, max(0.85, f)), 1) for f in energy_factors[:-1]] + [round(c_kw, 1)]
        else:
            trend = [round(n_kw, 1)] * 6 + [round(c_kw, 1)]

        result.append({
            "id": m.id,
            "name": m.name,
            "code": m.code or f"EQ-{m.id:02d}",
            "zone": m.zone,
            "current_kw": c_kw,
            "normal_kw": n_kw,
            "deviation_pct": dev_pct,
            "health_score": round(health, 1),
            "operating_state": m.operating_state or "RUNNING",
            "anomaly_status": m.anomaly_status or "NORMAL",
            "status": m.status or "NORMAL",
            "temperature_c": m.temperature_c,
            "last_maintenance": m.last_maintenance or "2026-09-15",
            "recommended_action": m.recommended_action or "Routine operational check",
            "trend": trend
        })
    return result

# -------------------------------------------------------------------
# 3. ENERGY INTELLIGENCE & ANOMALIES
# -------------------------------------------------------------------
@app.get("/api/energy")
def get_energy_intelligence(
    timeframe: str = Query("daily", pattern="^(hourly|daily|weekly)$"),
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "maintenance_manager", "sustainability_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    all_readings = db.query(models.EnergyReading).filter(models.EnergyReading.plant_id == pid).order_by(models.EnergyReading.timestamp.desc()).limit(120).all()
    ordered = list(reversed(all_readings))

    if timeframe == "hourly":
        selected = ordered[-24:]
        readings_data = [
            {
                "id": r.id,
                "timestamp": r.timestamp.strftime("%b %d, %H:%M"),
                "total_kwh": r.total_kwh,
                "power_factor": r.power_factor,
                "peak_load_kw": r.peak_load_kw,
                "refrigeration_load_kwh": r.refrigeration_load_kwh,
                "cleaning_load_kwh": r.cleaning_load_kwh,
                "processing_load_kwh": r.processing_load_kwh,
                "energy_per_litre": r.energy_per_litre,
                "is_anomaly": r.is_anomaly
            }
            for r in selected
        ]
        timeframe_note = f"Showing latest {len(readings_data)} telemetry intervals."
    elif timeframe == "weekly":
        buckets = {}
        for idx, r in enumerate(ordered):
            iso_year, iso_week, _ = r.timestamp.isocalendar()
            key = f"{iso_year}-W{iso_week:02d}"
            if key not in buckets:
                buckets[key] = []
            buckets[key].append(r)
        readings_data = []
        for idx, (wk, items) in enumerate(buckets.items(), start=1):
            n = len(items)
            readings_data.append({
                "id": idx,
                "timestamp": wk,
                "total_kwh": round(sum(i.total_kwh for i in items) / n, 2),
                "power_factor": round(sum(i.power_factor for i in items) / n, 2),
                "peak_load_kw": round(max(i.peak_load_kw for i in items), 1),
                "refrigeration_load_kwh": round(sum(i.refrigeration_load_kwh for i in items) / n, 2),
                "cleaning_load_kwh": round(sum(i.cleaning_load_kwh for i in items) / n, 2),
                "processing_load_kwh": round(sum(i.processing_load_kwh for i in items) / n, 2),
                "energy_per_litre": round(sum(i.energy_per_litre for i in items) / n, 4),
                "is_anomaly": any(i.is_anomaly for i in items)
            })
        timeframe_note = f"Aggregated across {len(readings_data)} ISO week(s) from {len(ordered)} readings."
    else:
        selected = ordered[-30:]
        readings_data = [
            {
                "id": r.id,
                "timestamp": r.timestamp.strftime("%b %d, %H:%M"),
                "total_kwh": r.total_kwh,
                "power_factor": r.power_factor,
                "peak_load_kw": r.peak_load_kw,
                "refrigeration_load_kwh": r.refrigeration_load_kwh,
                "cleaning_load_kwh": r.cleaning_load_kwh,
                "processing_load_kwh": r.processing_load_kwh,
                "energy_per_litre": r.energy_per_litre,
                "is_anomaly": r.is_anomaly
            }
            for r in selected
        ]
        timeframe_note = f"Showing {len(readings_data)} daily/recent intervals."

    machines = db.query(models.Machine).filter(models.Machine.plant_id == pid).all()
    total_current_kw = sum((m.current_kw or m.power_rating_kw or 0.0) for m in machines)
    total_normal_kw = sum((m.normal_kw or m.power_rating_kw or 0.0) for m in machines)
    machine_breakdown = [
        {
            "id": m.id,
            "name": m.name,
            "code": m.code or f"EQ-{m.id:02d}",
            "zone": m.zone,
            "status": m.status,
            "power_kw": round(m.current_kw or m.power_rating_kw or 0.0, 1),
            "current_kw": round(m.current_kw or m.power_rating_kw or 0.0, 1),
            "normal_kw": round(m.normal_kw or m.power_rating_kw or 0.0, 1),
            "deviation_pct": round((((m.current_kw or m.power_rating_kw) - (m.normal_kw or m.power_rating_kw)) / max(1.0, m.normal_kw or m.power_rating_kw)) * 100, 1),
            "share_pct": round(((m.current_kw or m.power_rating_kw) / max(1.0, total_current_kw)) * 100, 1)
        }
        for m in machines
    ]

    latest = all_readings[0] if all_readings else None
    total_kwh_sum = sum(r.total_kwh for r in all_readings)
    refrig_kwh_sum = sum(r.refrigeration_load_kwh for r in all_readings)
    refrig_share_pct = round((refrig_kwh_sum / max(1e-5, total_kwh_sum)) * 100.0, 1) if all_readings else 45.0
    avg_pf = round(sum(r.power_factor for r in all_readings) / max(1, len(all_readings)), 2) if all_readings else 0.95
    peak_kw = round(max((r.peak_load_kw for r in all_readings), default=0.0), 1)
    avg_kwh = round(total_kwh_sum / max(1, len(all_readings)), 1) if all_readings else 0.0

    # Anomaly detection logs from persisted EnergyReading rows (dataset hash cached & locked)
    if len(ordered) >= 10:
        history_pairs = [(round(r.total_kwh / max(1e-5, r.energy_per_litre), 1), r.total_kwh) for r in ordered]
        anomaly_engine.ensure_baseline_trained(history_pairs)

    anomaly_rows = [r for r in all_readings if r.is_anomaly or r.energy_per_litre > 0.0023][:5]
    anomaly_logs = []
    for r in anomaly_rows:
        est_litres = r.total_kwh / max(1e-5, r.energy_per_litre) if r.energy_per_litre else 42500.0
        det = anomaly_engine.detect_energy_anomaly(est_litres, r.total_kwh)
        anomaly_logs.append({
            "id": r.id,
            "timestamp": r.timestamp.strftime("%b %d, %H:%M"),
            "observed_kwh": det["observed_kwh"],
            "expected_kwh": det["expected_kwh"],
            "deviation_pct": det["deviation_pct"],
            "severity": det["severity"],
            "confidence_score": det["confidence_score"],
            "possible_factors": det["possible_factors"]
        })

    curr_eff = latest.energy_per_litre if latest else 0.0
    eff_dev = round(((curr_eff - 0.0017) / 0.0017) * 100, 1) if curr_eff else 0.0

    return {
        "timeframe": timeframe,
        "timeframe_note": timeframe_note,
        "current_plant_kw": round(total_current_kw, 1),
        "normal_plant_kw": round(total_normal_kw, 1),
        "peak_energy_kw": peak_kw,
        "avg_power_factor": avg_pf,
        "refrigeration_share_pct": refrig_share_pct,
        "average_energy_kwh": avg_kwh,
        "energy_efficiency_score": 88.5 if not (latest and latest.is_anomaly) else 64.0,
        "current_efficiency_kwh_l": curr_eff,
        "target_efficiency_kwh_l": 0.0017,
        "efficiency_deviation_pct": eff_dev,
        "efficiency_status": "ATTENTION" if (latest and latest.energy_per_litre > 0.0020) else "NORMAL",
        "readings": readings_data,
        "machine_breakdown": machine_breakdown,
        "anomaly_logs": anomaly_logs
    }

# -------------------------------------------------------------------
# 4. HYGIENE & COMPLIANCE (5 Core Areas)
# -------------------------------------------------------------------
@app.get("/api/hygiene")
def get_hygiene_module(
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "quality_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    inspections = db.query(models.HygieneInspection).filter(models.HygieneInspection.plant_id == pid).order_by(models.HygieneInspection.timestamp.desc()).limit(25).all()
    checklists = db.query(models.HygieneChecklist).all()
    open_violations = db.query(models.HygieneViolation).filter(models.HygieneViolation.plant_id == pid, models.HygieneViolation.status != "RESOLVED").all()
    corrective_actions = db.query(models.CorrectiveAction).filter(models.CorrectiveAction.plant_id == pid).order_by(models.CorrectiveAction.created_at.desc()).all()

    area_defs = [
        ("receiving", "Receiving Dock", 98.0),
        ("pasteurization", "Pasteurization Hall", 96.0),
        ("packaging", "Packaging Floor", 88.0),
        ("cold_storage", "Cold Storage", 97.0),
        ("dispatch", "Dispatch Bay", 94.0),
    ]

    five_areas = []
    for area_id, area_name, default_score in area_defs:
        zone_insp = next((i for i in inspections if i.zone == area_name), None)
        zone_viols = [v for v in open_violations if v.zone == area_name]
        zone_actions = [a for a in corrective_actions if a.area == area_name and a.status != "RESOLVED"]

        score = zone_insp.overall_score if zone_insp else default_score
        if area_id == "packaging" and simulation_engine.incident_active:
            score = min(score, 78.5)
        elif zone_viols:
            score = min(score, 84.0)

        missed = zone_insp.missed_checks if zone_insp else 0
        if area_id == "packaging" and simulation_engine.incident_active:
            missed = max(missed, 1)
        failed = missed + len(zone_viols)

        if score < 80.0 or (area_id == "packaging" and simulation_engine.incident_active):
            status = "RED"
            compliance = "Non-compliant"
            risk = "HIGH"
        elif score < 90.0 or len(zone_viols) > 0:
            status = "YELLOW"
            compliance = "Needs attention"
            risk = "MEDIUM"
        else:
            status = "GREEN"
            compliance = "Compliant"
            risk = "LOW"

        action_note = (
            zone_actions[0].issue
            if zone_actions
            else ("Initiate emergency steam sanitation flush" if status == "RED" else ("Review open sanitation checklist" if status == "YELLOW" else "None required"))
        )
        last_insp_str = zone_insp.timestamp.strftime("%b %d, %H:%M UTC") if zone_insp else "Recent shift"

        five_areas.append({
            "id": area_id,
            "name": area_name,
            "score": round(score, 1),
            "missed_checks": missed,
            "failed_checks": failed,
            "status": status,
            "compliance": compliance,
            "risk": risk,
            "corrective_action": action_note,
            "last_inspection": last_insp_str,
            "inspector_name": zone_insp.inspector_name if zone_insp else "Lead Auditor M. Rao"
        })

    avg_score = round(sum(a["score"] for a in five_areas) / len(five_areas), 1)
    missed_count = sum(a["missed_checks"] for a in five_areas)

    return {
        "hygiene_compliance_score": avg_score,
        "overall_hygiene_score": avg_score,
        "missed_checks_count": missed_count,
        "risk_level": "LOW" if avg_score >= 90 else ("MEDIUM" if avg_score >= 80 else "HIGH"),
        "heatmap_areas": five_areas,
        "open_violations": [
            {
                "id": v.id,
                "zone": v.zone,
                "title": v.title,
                "description": v.description,
                "severity": v.severity,
                "status": v.status,
                "timestamp": v.timestamp.strftime("%b %d, %H:%M")
            }
            for v in open_violations
        ],
        "checklists": [
            {"id": c.id, "item_name": c.item_name, "status": c.status, "notes": c.notes}
            for c in checklists
        ],
        "corrective_actions": [
            {
                "id": a.id,
                "violation_id": a.violation_id,
                "issue": a.issue,
                "area": a.area,
                "severity": a.severity,
                "assigned_to": a.assigned_to,
                "due_date": a.due_date.strftime("%b %d, %H:%M") if a.due_date else "N/A",
                "status": a.status,
                "resolution": a.resolution,
                "created_at": a.created_at.strftime("%b %d, %H:%M") if a.created_at else ""
            }
            for a in corrective_actions
        ],
        "inspection_history": [
            {
                "id": i.id,
                "zone": i.zone,
                "inspector_name": i.inspector_name,
                "overall_score": i.overall_score,
                "risk_level": i.risk_level,
                "status": i.status,
                "timestamp": i.timestamp.strftime("%b %d, %H:%M")
            }
            for i in inspections[:10]
        ]
    }

@app.get("/api/hygiene/corrective-actions")
def list_corrective_actions(
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "quality_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    actions = db.query(models.CorrectiveAction).filter(models.CorrectiveAction.plant_id == pid).order_by(models.CorrectiveAction.created_at.desc()).all()
    return [
        {
            "id": a.id,
            "violation_id": a.violation_id,
            "issue": a.issue,
            "area": a.area,
            "severity": a.severity,
            "assigned_to": a.assigned_to,
            "due_date": a.due_date.isoformat() if a.due_date else None,
            "status": a.status,
            "resolution": a.resolution,
            "created_at": a.created_at.isoformat() if a.created_at else None
        }
        for a in actions
    ]

@app.post("/api/hygiene/corrective-actions")
def create_corrective_action(
    payload: schemas.CorrectiveActionCreateSchema,
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "quality_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    parsed_due = datetime.utcnow() + timedelta(hours=4)
    if payload.due_date:
        try:
            parsed_due = datetime.fromisoformat(payload.due_date.replace("Z", "+00:00")).replace(tzinfo=None)
        except ValueError:
            parsed_due = datetime.utcnow() + timedelta(hours=4)

    action = models.CorrectiveAction(
        plant_id=pid,
        issue=payload.issue.strip(),
        area=payload.area.strip(),
        severity=payload.severity.upper(),
        assigned_to=payload.assigned_to.strip(),
        due_date=parsed_due,
        status=payload.status.upper(),
        resolution=payload.resolution
    )
    db.add(action)
    db.commit()
    db.refresh(action)
    return {
        "status": "SUCCESS",
        "id": action.id,
        "issue": action.issue,
        "area": action.area,
        "severity": action.severity,
        "assigned_to": action.assigned_to,
        "action_status": action.status
    }

@app.patch("/api/hygiene/corrective-actions/{action_id}")
def update_corrective_action(
    action_id: int,
    payload: schemas.CorrectiveActionUpdateSchema,
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "quality_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user)
    action = db.query(models.CorrectiveAction).filter(models.CorrectiveAction.id == action_id).first()
    if not action:
        raise HTTPException(status_code=404, detail="Corrective action not found")
    if action.plant_id != pid:
        raise HTTPException(status_code=403, detail="Access denied: corrective action belongs to another plant.")
    action.status = payload.status.upper()
    if payload.resolution is not None:
        action.resolution = payload.resolution
    db.commit()
    db.refresh(action)
    return {"status": "SUCCESS", "id": action.id, "new_status": action.status}

# -------------------------------------------------------------------
# 5. PACKAGING WASTE & COLLECTION CENTER EXPLANATIONS
# -------------------------------------------------------------------
@app.get("/api/waste")
def get_packaging_waste(
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "sustainability_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    returns = db.query(models.ConsumerReturn).filter(models.ConsumerReturn.plant_id == pid).order_by(models.ConsumerReturn.timestamp.desc()).limit(10).all()
    centers = db.query(models.CollectionCenter).filter(models.CollectionCenter.plant_id == pid).all()

    if centers:
        tot_col = sum(c.collected_today_qty for c in centers)
        tot_tgt = sum(c.daily_target_qty for c in centers)
        recovery_rate = (tot_col / max(1, tot_tgt)) * 100.0
    else:
        tot_col = 35190
        tot_tgt = 45000
        recovery_rate = 78.2

    pkg_records = db.query(models.PackagingRecord).filter(models.PackagingRecord.plant_id == pid).all()
    total_produced = sum(p.packaging_produced_qty for p in pkg_records) if pkg_records else 450000
    total_recovered = int(total_produced * (recovery_rate / 100.0))
    total_co2e_kg = sum(r.co2e_avoided_kg for r in db.query(models.ConsumerReturn).filter(models.ConsumerReturn.plant_id == pid).all())
    co2e_avoided_tonnes = round(total_co2e_kg / 1000.0, 3)

    return {
        "recovery_rate_pct": round(recovery_rate, 1),
        "target_rate_pct": 85.0,
        "gap_pct": round(85.0 - recovery_rate, 1),
        "packaging_produced_units": total_produced,
        "packaging_sold_units": 442000,
        "packaging_returned_units": total_recovered,
        "co2e_avoided_tonnes": co2e_avoided_tonnes,
        "recent_consumer_returns": [
            {
                "id": r.id,
                "consumer": r.consumer_name,
                "packaging_id": r.packaging_id,
                "type": r.packaging_type,
                "quantity": r.quantity,
                "center": r.collection_center,
                "points": r.reward_points_earned,
                "co2e_avoided_kg": r.co2e_avoided_kg,
                "timestamp": r.timestamp.strftime("%b %d, %H:%M")
            }
            for r in returns
        ]
    }

@app.get("/api/waste/collection-centers")
def get_collection_centers(
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "sustainability_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    centers = db.query(models.CollectionCenter).filter(models.CollectionCenter.plant_id == pid).all()
    return [
        {
            "id": c.id,
            "name": c.name,
            "code": c.code,
            "daily_target": c.daily_target_qty,
            "collected_today": c.collected_today_qty,
            "recovery_pct": c.recovery_percentage,
            "consumer_participants": c.consumer_participation_count,
            "status": c.status
        }
        for c in centers
    ]

@app.get("/api/waste/collection-centers/{center_id}/explanation")
def get_center_explanation(
    center_id: int,
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "sustainability_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user)
    center = db.query(models.CollectionCenter).filter(models.CollectionCenter.id == center_id).first()
    if not center:
        raise HTTPException(status_code=404, detail="Center not found")
    if center.plant_id != pid:
        raise HTTPException(status_code=403, detail="Access denied: collection center belongs to another plant.")

    return {
        "center_name": center.name,
        "recovery_percentage": center.recovery_percentage,
        "target_percentage": 85.0,
        "status": center.status,
        "ai_explanation": f"{center.name} is currently performing at {center.recovery_percentage}% against the 85% target. Primary bottleneck: Pickup transport frequency lag during peak weekend consumer return hours.",
        "recommended_actions": [
            "1. Deploy double pickup frequency on Saturdays between 16:00 and 19:00.",
            "2. Add smart bin fill-level sensors to alert logistics before overflow occurs.",
            "3. Partner with local retail supermarkets for additional return kiosks."
        ]
    }


@app.get("/api/consumer/centers")
def get_consumer_collection_centers(
    current_user: models.UserProfile = Depends(require_roles("consumer", "sustainability_manager", "plant_manager")),
    db: Session = Depends(get_db),
):
    centers = db.query(models.CollectionCenter).filter(models.CollectionCenter.plant_id == 1).all()
    return [
        {
            "id": c.id,
            "name": c.name,
            "code": c.code,
            "recovery_pct": c.recovery_percentage,
            "status": c.status,
        }
        for c in centers
    ]


@app.post("/api/consumer/returns")
def submit_consumer_return(
    payload: schemas.ConsumerReturnCreateSchema,
    current_user: models.UserProfile = Depends(require_roles("consumer", "sustainability_manager", "plant_manager")),
    db: Session = Depends(get_db),
):
    weight_grams = payload.quantity * (12.0 if "Pouch" in payload.packaging_type else (42.0 if "Bottle" in payload.packaging_type else 300.0))
    points = payload.quantity * 5
    co2e_kg = round((weight_grams / 1000.0) * 1.5, 2)

    pid = current_user.plant_id if current_user.plant_id is not None else 1
    owner_user_id = current_user.id if current_user.role == "consumer" else None
    consumer_label = current_user.full_name if current_user.role == "consumer" else (payload.consumer_name or current_user.full_name)

    ret = models.ConsumerReturn(
        plant_id=pid,
        consumer_user_id=owner_user_id,
        consumer_name=consumer_label,
        packaging_id=payload.packaging_id,
        packaging_type=payload.packaging_type,
        quantity=payload.quantity,
        weight_grams=weight_grams,
        collection_center=payload.collection_center,
        reward_points_earned=points,
        co2e_avoided_kg=co2e_kg
    )
    db.add(ret)

    center = (
        db.query(models.CollectionCenter)
        .filter(
            models.CollectionCenter.plant_id == pid,
            models.CollectionCenter.name.like(f"%{payload.collection_center}%"),
        )
        .first()
    )
    if center:
        center.collected_today_qty += payload.quantity
        center.consumer_participation_count += 1
        center.recovery_percentage = min(100.0, round((center.collected_today_qty / center.daily_target_qty) * 100, 1))

    db.commit()
    db.refresh(ret)

    return {
        "status": "SUCCESS",
        "message": f"{payload.quantity} packaging units successfully registered.",
        "return_id": ret.id,
        "consumer_user_id": ret.consumer_user_id,
        "weight_diverted_grams": weight_grams,
        "points_earned": points,
        "co2e_avoided_kg": co2e_kg
    }


@app.get("/api/consumer/my-returns")
def get_my_consumer_returns(
    user_id: Optional[str] = Query(None),
    current_user: models.UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user_id is not None and user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: cannot view another consumer's return history.",
        )

    rows = (
        db.query(models.ConsumerReturn)
        .filter(models.ConsumerReturn.consumer_user_id == current_user.id)
        .order_by(models.ConsumerReturn.timestamp.desc())
        .all()
    )
    total_points = sum(r.reward_points_earned for r in rows)
    total_units = sum(r.quantity for r in rows)
    total_weight = round(sum(r.weight_grams for r in rows), 1)
    total_co2e = round(sum(r.co2e_avoided_kg for r in rows), 2)

    return {
        "consumer_user_id": current_user.id,
        "consumer_name": current_user.full_name,
        "total_returns_count": len(rows),
        "total_units": total_units,
        "total_points": total_points,
        "total_weight_grams": total_weight,
        "total_co2e_kg": total_co2e,
        "returns": [
            {
                "id": r.id,
                "packaging_id": r.packaging_id,
                "packaging_type": r.packaging_type,
                "quantity": r.quantity,
                "weight_grams": r.weight_grams,
                "collection_center": r.collection_center,
                "points": r.reward_points_earned,
                "co2e_avoided_kg": r.co2e_avoided_kg,
                "timestamp": r.timestamp.strftime("%b %d, %H:%M"),
            }
            for r in rows
        ],
    }


@app.get("/api/consumer/returns/{return_id}")
def get_consumer_return_detail(
    return_id: int,
    current_user: models.UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ret = db.query(models.ConsumerReturn).filter(models.ConsumerReturn.id == return_id).first()
    if not ret:
        raise HTTPException(status_code=404, detail="Return record not found")

    if current_user.role == "consumer":
        if ret.consumer_user_id != current_user.id:
            raise HTTPException(status_code=403, detail="Access denied: return record belongs to another consumer.")
    elif current_user.role in {"plant_manager", "sustainability_manager"}:
        if ret.plant_id != current_user.plant_id:
            raise HTTPException(status_code=403, detail="Access denied: return record belongs to another plant.")
    else:
        raise HTTPException(status_code=403, detail="Role does not have permission to inspect consumer return records.")

    return {
        "id": ret.id,
        "consumer_user_id": ret.consumer_user_id,
        "consumer_name": ret.consumer_name,
        "packaging_id": ret.packaging_id,
        "packaging_type": ret.packaging_type,
        "quantity": ret.quantity,
        "weight_grams": ret.weight_grams,
        "collection_center": ret.collection_center,
        "points": ret.reward_points_earned,
        "co2e_avoided_kg": ret.co2e_avoided_kg,
        "timestamp": ret.timestamp.isoformat(),
    }


@app.get("/api/consumer/leaderboard")
def get_consumer_leaderboard(
    current_user: models.UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(
            models.ConsumerReturn.consumer_user_id.label("user_id"),
            models.ConsumerReturn.consumer_name.label("name"),
            func.sum(models.ConsumerReturn.reward_points_earned).label("points"),
            func.sum(models.ConsumerReturn.quantity).label("returns"),
            func.sum(models.ConsumerReturn.co2e_avoided_kg).label("co2e_kg"),
            func.sum(models.ConsumerReturn.weight_grams).label("weight_grams"),
        )
        .filter(models.ConsumerReturn.plant_id == (current_user.plant_id or 1))
        .group_by(models.ConsumerReturn.consumer_user_id, models.ConsumerReturn.consumer_name)
        .order_by(func.sum(models.ConsumerReturn.reward_points_earned).desc())
        .limit(20)
        .all()
    )
    return [
        {
            "rank": idx,
            "name": _anonymize_display_name(
                r.name,
                is_self=(r.user_id is not None and r.user_id == current_user.id),
            ),
            "is_current_user": bool(r.user_id is not None and r.user_id == current_user.id),
            "points": int(r.points or 0),
            "returns": int(r.returns or 0),
            "co2e_kg": round(float(r.co2e_kg or 0.0), 2),
            "weight_grams": round(float(r.weight_grams or 0.0), 1),
        }
        for idx, r in enumerate(rows, start=1)
    ]

# -------------------------------------------------------------------
# 6. DIGITAL TWIN PIPELINE TELEMETRY
# -------------------------------------------------------------------
@app.get("/api/digital-twin")
def get_digital_twin_telemetry(
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "maintenance_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    plant = db.query(models.Plant).filter(models.Plant.id == pid).first()
    latest_energy = db.query(models.EnergyReading).filter(models.EnergyReading.plant_id == pid).order_by(models.EnergyReading.timestamp.desc()).first()
    latest_prod = db.query(models.ProductionRecord).filter(models.ProductionRecord.plant_id == pid).order_by(models.ProductionRecord.timestamp.desc()).first()
    machines = db.query(models.Machine).filter(models.Machine.plant_id == pid).all()
    centers = db.query(models.CollectionCenter).filter(models.CollectionCenter.plant_id == pid).all()
    returns_count = db.query(func.sum(models.ConsumerReturn.quantity)).filter(models.ConsumerReturn.plant_id == pid).scalar() or 0
    waste_logs_total = db.query(func.sum(models.WasteLog.qty)).filter(models.WasteLog.plant_id == pid).scalar() or 0.0

    chiller_b = next((m for m in machines if "Chiller Unit B" in m.name), None)
    past_1 = next((m for m in machines if "Pasteurizer 1" in m.name), None)
    pkg_1 = next((m for m in machines if "Packaging Line 1" in m.name), None)

    prod_vol = round(latest_prod.volume_litres, 0) if latest_prod else 42500
    past_temp = past_1.temperature_c if (past_1 and past_1.temperature_c) else 72.5
    refrig_kwh = latest_energy.refrigeration_load_kwh if latest_energy else 62.0
    clean_kwh = latest_energy.cleaning_load_kwh if latest_energy else 24.0
    proc_kwh = latest_energy.processing_load_kwh if latest_energy else 25.0
    chiller_temp = chiller_b.temperature_c if (chiller_b and chiller_b.temperature_c) else 3.6
    chiller_high = (chiller_b and chiller_b.status == "HIGH LOAD") or (latest_energy and latest_energy.total_kwh > 95)

    if centers:
        tot_col = sum(c.collected_today_qty for c in centers)
        tot_tgt = sum(c.daily_target_qty for c in centers)
        rec_rate = round((tot_col / max(1, tot_tgt)) * 100.0, 1)
        gap_rate = round(rec_rate - 85.0, 1)
    else:
        rec_rate = 0.0
        gap_rate = -85.0

    nodes = [
        {
            "id": "production",
            "title": "Raw Intake & Pasteurization",
            "status": "NORMAL",
            "telemetry": {
                "Volume": f"{int(prod_vol):,} L/day",
                "Hold Temp": f"{past_temp:.1f} C",
                "Flow Rate": f"{int(prod_vol / 22):,} L/h",
                "Status": "Normal"
            }
        },
        {
            "id": "processing",
            "title": "Processing & Homogenization",
            "status": "NORMAL",
            "telemetry": {
                "Pressure": "180 Bar",
                "Energy": f"{proc_kwh:.1f} kWh",
                "Efficiency": "98%",
                "Status": "Normal"
            }
        },
        {
            "id": "cleaning",
            "title": "CIP Cleaning Station",
            "status": "VIOLATION" if simulation_engine.incident_active else "NORMAL",
            "telemetry": {
                "CIP Load": f"{clean_kwh:.1f} kWh",
                "Wash Temp": "14.2 C" if simulation_engine.incident_active else "82.0 C",
                "Sanitation": "FAIL" if simulation_engine.incident_active else "PASS"
            }
        },
        {
            "id": "packaging",
            "title": "Packaging Rigs",
            "status": pkg_1.status if pkg_1 and pkg_1.status != "NORMAL" else "NORMAL",
            "telemetry": {
                "Line 1 Power": f"{pkg_1.current_kw if pkg_1 else 28.0:.1f} kW",
                "Zone Temp": f"{pkg_1.temperature_c if (pkg_1 and pkg_1.temperature_c) else 21.0:.1f} C",
                "Defect Rate": "0.04%",
                "Status": pkg_1.operating_state if pkg_1 else "RUNNING"
            }
        },
        {
            "id": "refrigeration",
            "title": "Cold Storage & Refrigeration Array",
            "status": "HIGH LOAD" if chiller_high else "NORMAL",
            "telemetry": {
                "Energy": f"{refrig_kwh:.1f} kWh",
                "Chiller B Load": f"{chiller_b.current_kw if chiller_b else 42.0:.1f} kW",
                "Cold Vault Temp": f"{chiller_temp:.1f} C",
                "Status": "High Thermal Load" if chiller_high else "Normal"
            }
        },
        {
            "id": "distribution",
            "title": "Fleet Distribution",
            "status": "NORMAL",
            "telemetry": {"Active Trucks": "14 Units", "Cold Chain Compliance": "99.2%", "Status": "Normal"}
        },
        {
            "id": "consumer",
            "title": "Consumer Retail & Return Touchpoints",
            "status": "NORMAL",
            "telemetry": {
                "Logged Returns": f"{int(returns_count):,} Units",
                "Active Hubs": f"{len(centers)} Centers",
                "Status": "Active"
            }
        },
        {
            "id": "collection",
            "title": "Collection Center Network",
            "status": "BELOW TARGET" if rec_rate < 85.0 else "NORMAL",
            "telemetry": {
                "Active Hubs": f"{len(centers)} Centers",
                "Recovery Rate": f"{rec_rate:.1f}%",
                "Target Gap": f"{gap_rate:+.1f}%",
                "Status": "Below Target" if rec_rate < 85.0 else "On Target"
            }
        },
        {
            "id": "recycling",
            "title": "Circular Polymer Recycling Facility",
            "status": "NORMAL",
            "telemetry": {
                "Logged Material": f"{round(float(waste_logs_total), 1)} kg",
                "Material Grade": "rHDPE / LDPE",
                "Status": "Circular Processed"
            }
        }
    ]

    return {
        "plant_name": plant.name if plant else "Alpha Dairy Plant, Sector 4",
        "digital_twin_status": "SYNCHRONIZED",
        "is_simulated": True,
        "last_updated": datetime.utcnow().strftime("%H:%M:%S UTC"),
        "incident_active": simulation_engine.incident_active,
        "nodes": nodes
    }

# -------------------------------------------------------------------
# 7. WHAT-IF SUSTAINABILITY SIMULATOR & SAVED SCENARIOS
# -------------------------------------------------------------------
def _compute_whatif_simulation(params: schemas.SimulationRequestSchema, pid: int, db: Session) -> dict:
    prod_pct = params.production_volume_change_pct
    clean_pct = params.cleaning_frequency_change
    eff_pct = params.energy_efficiency_change_pct
    rec_pct = params.packaging_recovery_change_pct
    recy_pct = params.recycling_rate_change_pct

    pred_energy_pct = (prod_pct * 0.75) + (clean_pct * 4.0) - (eff_pct * 0.9)
    pred_waste_pct = prod_pct * 0.95
    pred_recovery_rate_pct = rec_pct * 1.1
    pred_hygiene_risk_pct = -(clean_pct * 8.0) + (prod_pct * 0.15)
    pred_carbon_pct = (pred_energy_pct * 0.4) - (rec_pct * 0.6) - (recy_pct * 0.3)
    pred_score_change = (-pred_energy_pct * 0.15) + (rec_pct * 0.25) + (clean_pct * 1.5)

    explanation = (
        f"Increasing production by {prod_pct:+.1f}% raises baseline energy demand by {pred_energy_pct:+.1f}% and packaging volume by {pred_waste_pct:+.1f}%. "
        f"However, boosting packaging recovery by {rec_pct:+.1f}% and adding {clean_pct:.0f} cleaning cycle/day offsets environmental impact, resulting in a net carbon change of {pred_carbon_pct:+.1f}% and a Sustainability Score change of {pred_score_change:+.1f} points."
    )

    latest_energy = db.query(models.EnergyReading).filter(models.EnergyReading.plant_id == pid).order_by(models.EnergyReading.timestamp.desc()).first()
    latest_score = db.query(models.SustainabilityScore).filter(models.SustainabilityScore.plant_id == pid).order_by(models.SustainabilityScore.timestamp.desc()).first()
    latest_hygiene = db.query(models.HygieneInspection).filter(models.HygieneInspection.plant_id == pid).order_by(models.HygieneInspection.timestamp.desc()).first()
    centers = db.query(models.CollectionCenter).filter(models.CollectionCenter.plant_id == pid).all()
    waste_logs = db.query(models.WasteLog).filter(models.WasteLog.plant_id == pid).all()

    base_energy = round(latest_energy.total_kwh, 1) if latest_energy else 82.4
    base_waste = round(sum(w.qty for w in waste_logs), 1) if waste_logs else 540.0
    if centers:
        base_recovery = round(
            (sum(c.collected_today_qty for c in centers) / max(1, sum(c.daily_target_qty for c in centers))) * 100.0,
            1,
        )
    else:
        base_recovery = 78.2
    base_hygiene_risk = round(max(0.0, 100.0 - (latest_hygiene.overall_score if latest_hygiene else 82.0)), 1)
    base_carbon = round(latest_score.carbon_co2e_tonnes, 2) if latest_score else 1.82
    base_sust = round(latest_score.overall_score, 1) if latest_score else 87.0

    current_metrics = {
        "energy_kwh": base_energy,
        "packaging_waste_kg": base_waste,
        "recovery_rate_pct": base_recovery,
        "hygiene_risk_score": base_hygiene_risk,
        "carbon_co2e_tonnes": base_carbon,
        "sustainability_score": base_sust
    }

    simulated_metrics = {
        "energy_kwh": round(base_energy * (1 + pred_energy_pct/100.0), 1),
        "packaging_waste_kg": round(base_waste * (1 + pred_waste_pct/100.0), 1),
        "recovery_rate_pct": round(max(0.0, min(100.0, base_recovery + pred_recovery_rate_pct)), 1),
        "hygiene_risk_score": round(max(0.0, min(100.0, base_hygiene_risk + pred_hygiene_risk_pct)), 1),
        "carbon_co2e_tonnes": round(max(0.0, base_carbon * (1 + pred_carbon_pct/100.0)), 2),
        "sustainability_score": round(min(100.0, max(0.0, base_sust + pred_score_change)), 1)
    }

    return {
        "predicted_energy_kwh_pct": round(pred_energy_pct, 1),
        "predicted_waste_qty_pct": round(pred_waste_pct, 1),
        "predicted_recovery_rate_pct": round(pred_recovery_rate_pct, 1),
        "predicted_hygiene_risk_pct": round(pred_hygiene_risk_pct, 1),
        "predicted_carbon_impact_pct": round(pred_carbon_pct, 1),
        "predicted_sustainability_score_change": round(pred_score_change, 1),
        "ai_explanation": explanation,
        "current_metrics": current_metrics,
        "simulated_metrics": simulated_metrics
    }


@app.post("/api/simulations")
def run_whatif_simulation(
    params: schemas.SimulationRequestSchema,
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "sustainability_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    return _compute_whatif_simulation(params, pid, db)

@app.post("/api/simulations/save")
def save_simulation_scenario(
    params: schemas.SimulationRequestSchema,
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "sustainability_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    res = _compute_whatif_simulation(params, pid, db)
    scenario = models.SimulationScenario(
        plant_id=pid,
        name=f"Scenario (Prod {params.production_volume_change_pct:+}%, Rec {params.packaging_recovery_change_pct:+}%)",
        production_volume_change_pct=params.production_volume_change_pct,
        cleaning_frequency_change=params.cleaning_frequency_change,
        energy_efficiency_change_pct=params.energy_efficiency_change_pct,
        packaging_recovery_change_pct=params.packaging_recovery_change_pct,
        recycling_rate_change_pct=params.recycling_rate_change_pct,
        predicted_energy_kwh_pct=res["predicted_energy_kwh_pct"],
        predicted_waste_qty_pct=res["predicted_waste_qty_pct"],
        predicted_recovery_rate_pct=res["predicted_recovery_rate_pct"],
        predicted_hygiene_risk_pct=res["predicted_hygiene_risk_pct"],
        predicted_carbon_impact_pct=res["predicted_carbon_impact_pct"],
        predicted_sustainability_score_change=res["predicted_sustainability_score_change"],
        ai_explanation=res["ai_explanation"]
    )
    db.add(scenario)
    db.commit()
    db.refresh(scenario)
    return {"status": "SUCCESS", "scenario_id": scenario.id, "name": scenario.name}

@app.get("/api/simulations/saved")
def get_saved_scenarios(
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "sustainability_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    scenarios = db.query(models.SimulationScenario).filter(models.SimulationScenario.plant_id == pid).order_by(models.SimulationScenario.created_at.desc()).all()
    return [
        {
            "id": s.id,
            "name": s.name,
            "created_at": s.created_at.strftime("%b %d, %H:%M"),
            "prod_change": s.production_volume_change_pct,
            "recovery_change": s.packaging_recovery_change_pct,
            "score_change": s.predicted_sustainability_score_change,
            "ai_explanation": s.ai_explanation
        }
        for s in scenarios
    ]

# -------------------------------------------------------------------
# 8. INCIDENT TIMELINE & ROOT CAUSE ANALYSIS
# -------------------------------------------------------------------
@app.get("/api/incident/timeline")
def get_incident_timeline(
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "maintenance_manager")),
):
    resolve_user_plant_id(current_user, plant_id)
    return simulation_engine.get_incident_timeline()

@app.get("/api/incident/root-cause")
def get_root_cause_analysis(
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "maintenance_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    return ai_advisor.generate_root_cause_analysis(db, plant_id=pid)

# -------------------------------------------------------------------
# 9. AI PLANT ADVISOR ASSISTANT & STATUS
# -------------------------------------------------------------------
@app.get("/api/ai/status")
def get_ai_status(
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "quality_manager", "maintenance_manager", "sustainability_manager")),
):
    has_nemotron = bool((os.getenv("NEMOTRON_API_KEY") or "").strip())
    has_openai = bool((os.getenv("OPENAI_API_KEY") or "").strip())
    llm_configured = has_nemotron or has_openai
    return {
        "llm_configured": llm_configured,
        "provider": "NVIDIA Nemotron" if has_nemotron else ("OpenAI-Compatible" if has_openai else "Deterministic Local Engine"),
        "model_name": os.getenv("LLM_MODEL_NAME", "nvidia/nemotron-4-340b-instruct") if llm_configured else "DETERMINISTIC_RULES",
        "advisor_mode": "DETERMINISTIC_DB_RULES",
        "swarm_mode": "HYBRID_LLM" if llm_configured else "DETERMINISTIC_RULES",
        "fallback_supported": True,
        "demo_controls_enabled": is_demo_controls_enabled() and current_user.role == "plant_manager",
        "key_storage": "Server-side environment variables only",
        "role_scope": current_user.role,
    }

@app.post("/api/ai/ask", dependencies=[Depends(check_ai_rate_limit)])
def ask_ai_advisor(
    payload: schemas.AIQuestionSchema,
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "quality_manager", "maintenance_manager", "sustainability_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    return ai_advisor.answer_question(payload.question, db, plant_id=pid, role=current_user.role)

# -------------------------------------------------------------------
# 10. ALERTS & INSIGHTS
# -------------------------------------------------------------------
@app.get("/api/insights")
def get_ai_insights(
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "maintenance_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    query = db.query(models.AIInsight).filter(models.AIInsight.plant_id == pid)
    if current_user.role == "maintenance_manager":
        query = query.filter(models.AIInsight.category.in_(["Equipment", "Energy"]))
    insights = query.order_by(models.AIInsight.timestamp.desc()).all()
    return [
        {
            "id": i.id,
            "category": i.category,
            "severity": i.severity,
            "title": i.title,
            "evidence": i.evidence,
            "possible_cause": i.possible_cause,
            "recommended_action": i.recommended_action,
            "confidence_score": i.confidence_score,
            "reasoning_source": "DETERMINISTIC_DB_RULES",
            "is_llm_generated": False,
            "timestamp": i.timestamp.strftime("%b %d, %H:%M")
        }
        for i in insights
    ]

@app.get("/api/alerts")
def get_alerts(
    severity: Optional[str] = None,
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "quality_manager", "maintenance_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    query = db.query(models.Alert).filter(models.Alert.plant_id == pid).order_by(models.Alert.timestamp.desc())
    if current_user.role == "quality_manager":
        query = query.filter(models.Alert.category == "Hygiene")
    elif current_user.role == "maintenance_manager":
        query = query.filter(models.Alert.category.in_(["Equipment", "Energy"]))
    if severity and severity != 'ALL':
        query = query.filter(models.Alert.severity == severity.upper())
    alerts = query.all()
    return [
        {
            "id": a.id,
            "category": a.category,
            "severity": a.severity,
            "title": a.title,
            "message": a.message,
            "observed_value": a.observed_value,
            "expected_value": a.expected_value,
            "deviation": a.deviation,
            "status": a.status,
            "assigned_to": a.assigned_to,
            "timestamp": a.timestamp.strftime("%b %d, %H:%M")
        }
        for a in alerts
    ]


def _check_alert_access(alert: models.Alert, current_user: models.UserProfile):
    pid = resolve_user_plant_id(current_user)
    if alert.plant_id != pid:
        raise HTTPException(status_code=403, detail="Access denied: alert belongs to another plant.")
    if current_user.role == "quality_manager" and alert.category != "Hygiene":
        raise HTTPException(status_code=403, detail="Quality Manager may only act on Hygiene alerts.")
    if current_user.role == "maintenance_manager" and alert.category not in {"Equipment", "Energy"}:
        raise HTTPException(status_code=403, detail="Maintenance Manager may only act on Equipment or Energy alerts.")


@app.post("/api/alerts/action")
def take_alert_action(
    payload: schemas.AlertActionSchema,
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "quality_manager", "maintenance_manager")),
    db: Session = Depends(get_db),
):
    alert = db.query(models.Alert).filter(models.Alert.id == payload.alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    _check_alert_access(alert, current_user)

    if payload.action == "ACKNOWLEDGE":
        alert.status = "ACKNOWLEDGED"
    elif payload.action == "ASSIGN":
        alert.status = "ASSIGNED"
        if payload.assigned_to:
            alert.assigned_to = payload.assigned_to
    elif payload.action == "RESOLVE":
        alert.status = "RESOLVED"
    db.commit()
    return {"status": "SUCCESS", "alert_id": alert.id, "new_status": alert.status}

@app.post("/api/waste")
def create_waste_log(
    payload: schemas.WasteLogCreateSchema,
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "sustainability_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    wlog = models.WasteLog(
        plant_id=pid,
        type=payload.type,
        qty=payload.qty,
        unit=payload.unit,
        status="Scheduled",
        collection_date=datetime.utcnow().strftime("%Y-%m-%d"),
        processing_method=payload.processing_method or "Recycling Plant",
        recycling_rate_pct=88.0
    )
    db.add(wlog)
    db.commit()
    db.refresh(wlog)
    return {"status": "SUCCESS", "id": wlog.id, "message": f"{payload.qty} {payload.unit} of {payload.type} logged for recycling."}

@app.get("/api/waste/logs")
def get_waste_logs(
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "sustainability_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    logs = db.query(models.WasteLog).filter(models.WasteLog.plant_id == pid).order_by(models.WasteLog.created_at.desc()).limit(30).all()
    return [
        {
            "id": w.id,
            "type": w.type,
            "qty": w.qty,
            "unit": w.unit,
            "status": w.status,
            "collection_date": w.collection_date or w.created_at.strftime("%Y-%m-%d"),
            "processing_method": w.processing_method,
            "recycling_rate_pct": w.recycling_rate_pct,
            "created_at": w.created_at.strftime("%b %d, %H:%M")
        }
        for w in logs
    ]

@app.post("/api/alerts/{alert_id}/acknowledge")
def acknowledge_alert(
    alert_id: int,
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "quality_manager", "maintenance_manager")),
    db: Session = Depends(get_db),
):
    alert = db.query(models.Alert).filter(models.Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    _check_alert_access(alert, current_user)
    alert.status = "ACKNOWLEDGED"
    db.commit()
    return {"status": "SUCCESS", "alert_id": alert.id, "new_status": "ACKNOWLEDGED"}

@app.post("/api/alerts/{alert_id}/resolve")
def resolve_alert(
    alert_id: int,
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "quality_manager", "maintenance_manager")),
    db: Session = Depends(get_db),
):
    alert = db.query(models.Alert).filter(models.Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    _check_alert_access(alert, current_user)
    alert.status = "RESOLVED"
    db.commit()
    return {"status": "SUCCESS", "alert_id": alert.id, "new_status": "RESOLVED"}

def is_demo_controls_enabled() -> bool:
    """Fail-closed demo control flag: disabled unless explicitly enabled via env and non-production."""
    if os.getenv("ENVIRONMENT", "development").strip().lower() == "production":
        return False
    return os.getenv("ENABLE_DEMO_CONTROLS", "false").strip().lower() in {"1", "true", "yes", "on"}


def require_demo_controls_enabled():
    if not is_demo_controls_enabled():
        raise HTTPException(
            status_code=403,
            detail="Demonstration controls are disabled (requires non-production ENVIRONMENT and ENABLE_DEMO_CONTROLS=true)."
        )


# -------------------------------------------------------------------
# 11. DEMO MODE & SIMULATION TICKS (Plant Manager Only)
# -------------------------------------------------------------------
@app.get("/api/demo/status")
def get_demo_status(current_user: models.UserProfile = Depends(require_roles("plant_manager"))):
    return {
        "demo_controls_enabled": is_demo_controls_enabled(),
        "demo_mode": simulation_engine.is_demo_mode,
        "incident_active": simulation_engine.incident_active,
        "database_dialect": engine.dialect.name,
        "plant_id": current_user.plant_id,
    }


@app.post("/api/demo/mode", dependencies=[Depends(require_demo_controls_enabled)])
def toggle_demo_mode(
    enabled: bool = Query(...),
    current_user: models.UserProfile = Depends(require_roles("plant_manager")),
):
    res = simulation_engine.toggle_demo_mode(enabled)
    return {"demo_mode": res, "message": f"Demo mode {'enabled' if res else 'disabled'}"}

@app.post("/api/demo/trigger-incident", dependencies=[Depends(require_demo_controls_enabled)])
def trigger_plant_incident(
    scenario: str = Query("general"),
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    return simulation_engine.trigger_incident(db, scenario=scenario, plant_id=pid)

@app.post("/api/demo/reset", dependencies=[Depends(require_demo_controls_enabled)])
def reset_plant_demo(
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    env = os.getenv("ENVIRONMENT", "development").strip().lower()
    if env == "production":
        raise HTTPException(status_code=403, detail="Destructive demo reset is forbidden in production.")
    bind = db.get_bind()
    dialect_name = bind.dialect.name if bind is not None else engine.dialect.name
    if dialect_name != "sqlite" and os.getenv("DAIRYGUARD_ALLOW_REMOTE_DEMO_RESET") != "1":
        raise HTTPException(
            status_code=403,
            detail="Refusing destructive demo reset against non-SQLite database without DAIRYGUARD_ALLOW_REMOTE_DEMO_RESET=1."
        )
    return simulation_engine.reset_plant(db, plant_id=pid)

@app.post("/api/simulation/tick", dependencies=[Depends(require_demo_controls_enabled)])
def trigger_simulated_tick(
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    return simulation_engine.generate_tick_data(db, plant_id=pid)

@app.get("/api/reports")
def generate_report(
    report_type: str = Query("daily", pattern="^(daily|weekly|monthly|waste|energy)$"),
    days: Optional[int] = Query(None, ge=1, le=365),
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager", "quality_manager", "sustainability_manager")),
    db: Session = Depends(get_db),
):
    if current_user.role == "quality_manager" and report_type not in {"daily", "monthly"}:
        raise HTTPException(status_code=403, detail="Quality Manager reports are scoped to 'daily' or 'monthly' hygiene compliance.")
    if current_user.role == "sustainability_manager" and report_type not in {"weekly", "waste", "energy"}:
        raise HTTPException(status_code=403, detail="Sustainability Manager reports are scoped to 'weekly', 'waste', or 'energy'.")

    pid = resolve_user_plant_id(current_user, plant_id)
    plant = db.query(models.Plant).filter(models.Plant.id == pid).first()

    default_days = {"daily": 1, "weekly": 7, "monthly": 30, "waste": 30, "energy": 30}
    period_days = days if days is not None else default_days.get(report_type, 7)
    cutoff = datetime.utcnow() - timedelta(days=period_days)

    machines = db.query(models.Machine).filter(models.Machine.plant_id == pid).all()
    eq_summary = [
        {
            "equipment": m.name,
            "code": m.code or f"EQ-{m.id:02d}",
            "zone": m.zone,
            "power_kw": round(m.current_kw or m.power_rating_kw or 0.0, 1),
            "normal_kw": round(m.normal_kw or m.power_rating_kw or 0.0, 1),
            "health": round(m.health_score or 92.0, 1),
            "status": m.status
        }
        for m in machines
    ]

    prod_rows = db.query(models.ProductionRecord).filter(models.ProductionRecord.plant_id == pid, models.ProductionRecord.timestamp >= cutoff).all()
    if not prod_rows:
        prod_rows = db.query(models.ProductionRecord).filter(models.ProductionRecord.plant_id == pid).order_by(models.ProductionRecord.timestamp.desc()).limit(max(1, period_days)).all()

    energy_rows = db.query(models.EnergyReading).filter(models.EnergyReading.plant_id == pid, models.EnergyReading.timestamp >= cutoff).all()
    if not energy_rows:
        energy_rows = db.query(models.EnergyReading).filter(models.EnergyReading.plant_id == pid).order_by(models.EnergyReading.timestamp.desc()).limit(max(1, period_days)).all()

    hygiene_rows = db.query(models.HygieneInspection).filter(models.HygieneInspection.plant_id == pid, models.HygieneInspection.timestamp >= cutoff).all()
    if not hygiene_rows:
        hygiene_rows = db.query(models.HygieneInspection).filter(models.HygieneInspection.plant_id == pid).order_by(models.HygieneInspection.timestamp.desc()).limit(max(1, period_days)).all()

    score_rows = db.query(models.SustainabilityScore).filter(models.SustainabilityScore.plant_id == pid, models.SustainabilityScore.timestamp >= cutoff).all()
    if not score_rows:
        score_rows = db.query(models.SustainabilityScore).filter(models.SustainabilityScore.plant_id == pid).order_by(models.SustainabilityScore.timestamp.desc()).limit(max(1, period_days)).all()

    centers = db.query(models.CollectionCenter).filter(models.CollectionCenter.plant_id == pid).all()
    consumer_returns = db.query(models.ConsumerReturn).filter(models.ConsumerReturn.plant_id == pid).all()
    waste_logs = db.query(models.WasteLog).filter(models.WasteLog.plant_id == pid).all()

    total_prod = round(sum(p.volume_litres for p in prod_rows), 1) if prod_rows else 0.0
    avg_daily_prod = round(total_prod / max(1, len(prod_rows)), 1) if prod_rows else 0.0
    total_energy = round(sum(e.total_kwh for e in energy_rows), 2) if energy_rows else 0.0
    avg_energy = round(total_energy / max(1, len(energy_rows)), 2) if energy_rows else 0.0
    avg_hygiene = round(sum(h.overall_score for h in hygiene_rows) / max(1, len(hygiene_rows)), 1) if hygiene_rows else 0.0
    avg_sust = round(sum(s.overall_score for s in score_rows) / max(1, len(score_rows)), 1) if score_rows else 0.0
    avg_eq_health = round(sum(m.health_score or 92.0 for m in machines) / max(1, len(machines)), 1) if machines else 0.0

    if centers:
        tot_col = sum(c.collected_today_qty for c in centers)
        tot_tgt = sum(c.daily_target_qty for c in centers)
        pkg_recovery = round((tot_col / max(1, tot_tgt)) * 100.0, 1)
    else:
        pkg_recovery = 0.0

    total_co2e_kg = sum(r.co2e_avoided_kg for r in consumer_returns)
    carbon_avoided_tonnes = round(total_co2e_kg / 1000.0, 3)

    anomaly_count = sum(1 for e in energy_rows if e.is_anomaly)
    total_waste_logged = round(sum(w.qty for w in waste_logs), 1)
    worst_machine = min(machines, key=lambda m: m.health_score or 100.0) if machines else None
    worst_center = min(centers, key=lambda c: c.recovery_percentage) if centers else None

    if report_type == "energy":
        rec_text = (
            f"Recorded {anomaly_count} energy anomaly interval(s) across {len(energy_rows)} readings "
            f"(average {avg_energy:.1f} kWh/interval). Monitor {worst_machine.name if worst_machine else 'Chiller Unit B'} load."
        )
    elif report_type == "waste":
        rec_text = (
            f"Collection network recovery is {pkg_recovery:.1f}% with {total_waste_logged:.1f} kg logged for processing. "
            f"Focus logistics support on {worst_center.name if worst_center else 'underperforming hubs'}."
        )
    else:
        rec_text = (
            f"Across {period_days} day(s) ({len(energy_rows)} energy and {len(hygiene_rows)} hygiene records), "
            f"average hygiene compliance is {avg_hygiene:.1f}% and equipment health averages {avg_eq_health:.1f}/100."
        )

    return {
        "report_type": report_type,
        "period_days": period_days,
        "record_counts": {
            "production": len(prod_rows),
            "energy": len(energy_rows),
            "hygiene": len(hygiene_rows),
            "waste_logs": len(waste_logs),
            "consumer_returns": len(consumer_returns)
        },
        "report_title": f"{report_type.capitalize()} Plant Operations & Intelligence Report",
        "generated_at": datetime.utcnow().strftime("%Y-%m-%d %H:%M UTC"),
        "plant": f"{plant.name} ({plant.code})" if plant else "Alpha Dairy Plant, Sector 4 (PLANT-IND-01)",
        "is_simulated": True,
        "summary": {
            "total_production_litres": total_prod,
            "avg_daily_production_litres": avg_daily_prod,
            "total_energy_kwh": total_energy,
            "avg_energy_kwh": avg_energy,
            "total_energy_mwh": round(total_energy / 1000.0, 4),
            "avg_energy_mwh": round(avg_energy / 1000.0, 4),
            "hygiene_compliance_score": avg_hygiene,
            "equipment_health_average": avg_eq_health,
            "packaging_recovery_rate": pkg_recovery,
            "overall_sustainability_score": avg_sust,
            "carbon_avoided_tonnes": carbon_avoided_tonnes,
            "energy_anomalies_count": anomaly_count,
            "total_waste_logged_kg": total_waste_logged
        },
        "equipment_breakdown": eq_summary,
        "top_ai_recommendation": rec_text
    }

# -------------------------------------------------------------------
# 8. SWARMTWIN AI — MULTI-AGENT DAIRY DECISION SIMULATOR
# -------------------------------------------------------------------
@app.post("/api/swarm/simulations/run", response_model=schemas.SwarmSimulationResponseSchema, dependencies=[Depends(check_ai_rate_limit)])
async def run_swarm_simulation(
    request: schemas.SwarmRunRequestSchema,
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    orchestrator = SwarmOrchestrator(db=db, plant_id=pid)
    return await orchestrator.run_simulation(request)

@app.get("/api/swarm/simulations/latest")
def get_latest_swarm_simulation(
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    latest = db.query(models.SwarmSimulation).filter(models.SwarmSimulation.plant_id == pid).order_by(models.SwarmSimulation.created_at.desc()).first()
    if not latest:
        return {"status": "EMPTY", "message": "No SwarmTwin simulations have been executed yet."}
    
    agent_logs = db.query(models.SwarmAgentLog).filter(models.SwarmAgentLog.simulation_id == latest.id).order_by(models.SwarmAgentLog.rank.asc()).all()
    
    import json
    return {
        "simulation_id": latest.id,
        "created_at": latest.created_at.isoformat(),
        "scenario_type": latest.scenario_type,
        "status": latest.status,
        "runtime_ms": latest.runtime_ms,
        "reasoning_source": latest.reasoning_source,
        "is_fallback": latest.is_fallback,
        "telemetry_status": latest.telemetry_status or "FRESH",
        "demand_penalty_rate_used": latest.demand_penalty_inr_kw or 350.0,
        "selected_intervention": latest.selected_intervention,
        "executive_summary": latest.executive_summary,
        "is_validated": latest.is_validated,
        "uncertainty_level": latest.uncertainty_level,
        "assumptions": json.loads(latest.assumptions_json) if latest.assumptions_json else [],
        "impact_metrics": {
            "demand_reduction_kw": latest.demand_reduction_kw,
            "energy_reduction_pct": latest.energy_reduction_pct,
            "cost_savings_inr": latest.cost_savings_inr,
            "carbon_avoided_kg": latest.carbon_avoided_kg,
            "final_milk_temp_c": latest.final_milk_temp_c,
            "pasteurizer_temp_c": latest.pasteurizer_temp_c,
            "hygiene_score_final": latest.hygiene_score_final,
            "equipment_stress_delta": latest.equipment_stress_delta
        },
        "agent_proposals": [
            {
                "agent_role": log.agent_role,
                "proposal_title": log.proposal_title,
                "parameter_adjustments": json.loads(log.parameters_json) if log.parameters_json else {},
                "rationale": log.rationale,
                "risks": log.risks,
                "trade_offs": log.trade_offs,
                "constraint_status": log.constraint_status,
                "veto_reason": log.veto_reason,
                "calculated_milk_temp_c": log.calculated_milk_temp_c,
                "calculated_demand_reduction_kw": log.calculated_demand_reduction_kw,
                "utility_score": log.utility_score,
                "rank": log.rank
            }
            for log in agent_logs
        ],
        "weights_used": json.loads(latest.weights_json) if latest.weights_json else {}
    }

@app.get("/api/swarm/simulations/history")
def get_swarm_simulation_history(
    limit: int = Query(10, ge=1, le=100, description="Maximum number of historical simulations to return"),
    plant_id: Optional[int] = Depends(plant_scoped_id_param),
    current_user: models.UserProfile = Depends(require_roles("plant_manager")),
    db: Session = Depends(get_db),
):
    pid = resolve_user_plant_id(current_user, plant_id)
    records = db.query(models.SwarmSimulation).filter(models.SwarmSimulation.plant_id == pid).order_by(models.SwarmSimulation.created_at.desc()).limit(limit).all()
    return [
        {
            "id": r.id,
            "created_at": r.created_at.isoformat(),
            "scenario_type": r.scenario_type,
            "status": r.status,
            "runtime_ms": r.runtime_ms,
            "reasoning_source": r.reasoning_source,
            "is_fallback": r.is_fallback,
            "telemetry_status": r.telemetry_status or "FRESH",
            "demand_penalty_inr_kw": r.demand_penalty_inr_kw or 350.0,
            "selected_intervention": r.selected_intervention,
            "demand_reduction_kw": r.demand_reduction_kw,
            "cost_savings_inr": r.cost_savings_inr,
            "carbon_avoided_kg": r.carbon_avoided_kg
        }
        for r in records
    ]
