import os
import random
from datetime import datetime, timedelta
from database import engine, SessionLocal, Base
from anomaly_engine import anomaly_engine
from auth import hash_password
import models


def seed_database():
    if engine.dialect.name != "sqlite" and os.getenv("DAIRYGUARD_ALLOW_REMOTE_SEED") != "1":
        raise RuntimeError(
            "Refusing to drop and re-seed a non-SQLite database without DAIRYGUARD_ALLOW_REMOTE_SEED=1."
        )
    if os.getenv("ENVIRONMENT", "development").strip().lower() == "production":
        raise RuntimeError(
            "Refusing to seed local development test accounts in a production ENVIRONMENT."
        )

    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        print("Seeding DairyGuard 360 Database...")

        # 1. Plants (Plant 1 primary demo + Plant 2 isolated plant fixture)
        plant1 = models.Plant(
            id=1,
            name="Alpha Dairy Plant - Sector 4",
            code="PLANT-IND-01",
            location="Bengaluru Industrial Hub",
            daily_capacity_litres=50000.0
        )
        plant2 = models.Plant(
            id=2,
            name="Beta Dairy Plant - Chakan",
            code="PLANT-IND-02",
            location="Pune Industrial Corridor",
            daily_capacity_litres=35000.0
        )
        db.add(plant1)
        db.add(plant2)
        db.flush()

        # 1b. Trusted Local Dev Test Accounts (SQLite local dev / automated testing only)
        local_test_pw = os.getenv("LOCAL_DEV_TEST_PASSWORD", "DairyGuard#Local2026")
        pw_hash = hash_password(local_test_pw)
        test_accounts = [
            ("usr-pm-001", "manager@dairyguard.local", "Arjun Nair", "plant_manager", 1),
            ("usr-qm-001", "quality@dairyguard.local", "Karan Verma", "quality_manager", 1),
            ("usr-mm-001", "maintenance@dairyguard.local", "Suresh Rao", "maintenance_manager", 1),
            ("usr-sm-001", "sustainability@dairyguard.local", "Meera Iyer", "sustainability_manager", 1),
            ("usr-co-001", "ananya@dairyguard.local", "Ananya Roy", "consumer", None),
            ("usr-co-002", "vikram@dairyguard.local", "Vikram Sethi", "consumer", None),
            ("usr-pm-002", "plant2.manager@dairyguard.local", "Priya Kulkarni", "plant_manager", 2),
        ]
        for uid, email, fname, role, pid in test_accounts:
            db.add(
                models.UserProfile(
                    id=uid,
                    email=email,
                    full_name=fname,
                    role=role,
                    plant_id=pid,
                    password_hash=pw_hash,
                    is_active=True,
                    assigned_by="system_seed",
                )
            )
        db.flush()

        # 2. Machines (6 Major Plant 1 Equipment + 1 isolated Plant 2 Machine)
        machines_data = [
            ("Chiller Unit A", "CHILL-A", "Refrigeration", "NORMAL", 38.0, 38.0, 38.0, 94.0, "RUNNING", "NORMAL", 3.2, "2026-09-12", "Normal operation; schedule oil filter check"),
            ("Chiller Unit B", "CHILL-B", "Refrigeration", "NORMAL", 42.0, 42.0, 42.0, 89.0, "RUNNING", "NORMAL", 3.6, "2026-09-10", "Monitor thermal expansion valve pressure"),
            ("Pasteurizer 1", "PAST-1", "Pasteurization Hall", "NORMAL", 45.0, 45.0, 45.0, 96.0, "RUNNING", "NORMAL", 72.5, "2026-09-15", "Optimal holding temp maintained"),
            ("Pasteurizer 2", "PAST-2", "Pasteurization Hall", "NORMAL", 40.0, 40.0, 40.0, 92.0, "RUNNING", "NORMAL", 72.1, "2026-09-14", "Clean holding tubes on next maintenance window"),
            ("Packaging Line 1", "PKG-1", "Packaging Floor", "NORMAL", 28.0, 28.0, 28.0, 95.0, "RUNNING", "NORMAL", 21.0, "2026-09-18", "Form-fill-seal sealer blades calibrated"),
            ("Packaging Line 2", "PKG-2", "Packaging Floor", "NORMAL", 32.0, 32.0, 32.0, 90.0, "RUNNING", "NORMAL", 21.5, "2026-09-16", "Inspect pouch alignment sensor")
        ]
        machines = []
        for name, code, zone, status, p_rating, c_kw, n_kw, health, op_st, anom_st, temp, maint, rec_act in machines_data:
            m = models.Machine(
                plant_id=1, name=name, code=code, zone=zone, status=status,
                power_rating_kw=p_rating, current_kw=c_kw, normal_kw=n_kw,
                health_score=health, operating_state=op_st, anomaly_status=anom_st,
                temperature_c=temp, last_maintenance=maint, recommended_action=rec_act
            )
            db.add(m)
            machines.append(m)

        # Plant 2 isolated machine fixture
        db.add(
            models.Machine(
                plant_id=2, name="Plant 2 Isolated Chiller X", code="P2-CHILL-X", zone="Refrigeration",
                status="NORMAL", power_rating_kw=30.0, current_kw=30.0, normal_kw=30.0,
                health_score=97.0, operating_state="RUNNING", anomaly_status="NORMAL",
                temperature_c=3.1, last_maintenance="2026-09-20", recommended_action="Plant 2 isolated asset"
            )
        )
        db.flush()

        # 3. 30 Days of Historical Correlated Data for Plant 1
        start_time = datetime.utcnow() - timedelta(days=30)

        for day in range(30):
            current_date = start_time + timedelta(days=day)
            daily_prod_volume = random.uniform(38000, 48000)

            base_kwh_l = 0.0021 + random.uniform(-0.0002, 0.0003)
            if day == 18:
                base_kwh_l = 0.0029

            total_daily_energy = daily_prod_volume * base_kwh_l

            db.add(models.EnergyReading(
                plant_id=1,
                timestamp=current_date,
                machine_id=machines[1].id,
                total_kwh=round(total_daily_energy, 2),
                power_factor=round(random.uniform(0.93, 0.97), 2),
                peak_load_kw=round(total_daily_energy * 1.25, 1),
                refrigeration_load_kwh=round(total_daily_energy * 0.45, 2),
                cleaning_load_kwh=round(total_daily_energy * 0.25, 2),
                processing_load_kwh=round(total_daily_energy * 0.30, 2),
                energy_per_litre=round(base_kwh_l, 4),
                is_anomaly=(day == 18)
            ))

            db.add(models.ProductionRecord(
                plant_id=1,
                timestamp=current_date,
                line_name="Production Line A",
                volume_litres=round(daily_prod_volume, 1),
                batch_number=f"BATCH-2026-D{day:02d}",
                status="NORMAL" if day != 18 else "ATTENTION"
            ))

            hygiene_score = 96.0 - random.uniform(0, 4.0) if day != 12 else 78.5
            db.add(models.HygieneInspection(
                plant_id=1,
                timestamp=current_date,
                zone=random.choice(["Receiving Dock", "Pasteurization Hall", "Packaging Floor", "Cold Storage", "Dispatch Bay"]),
                inspector_name="Officer V. Sharma",
                overall_score=round(hygiene_score, 1),
                risk_level="LOW" if hygiene_score > 90 else ("MEDIUM" if hygiene_score > 80 else "HIGH"),
                status="PASSED" if hygiene_score > 85 else "WARNING",
                missed_checks=0 if hygiene_score > 85 else 1,
                last_check_time=current_date.strftime("%Y-%m-%d %H:%M")
            ))

            pkg_qty = int(daily_prod_volume * 1.8)
            rec_qty = int(pkg_qty * (0.78 + random.uniform(-0.05, 0.05)))
            db.add(models.PackagingRecord(
                plant_id=1,
                timestamp=current_date,
                packaging_produced_qty=pkg_qty,
                packaging_type="LDPE Pouch 500ml",
                weight_kg=round(pkg_qty * 0.012, 1),
                recovered_qty=rec_qty
            ))

            sust_score_val = 88.0 + random.uniform(-4, 3) if day != 18 else 74.2
            db.add(models.SustainabilityScore(
                plant_id=1,
                timestamp=current_date,
                overall_score=round(sust_score_val, 1),
                energy_score=round(82.0 + random.uniform(-5, 5), 1),
                hygiene_score=round(hygiene_score, 1),
                waste_score=78.2,
                operations_score=91.0,
                carbon_co2e_tonnes=round(1.82 + random.uniform(-0.2, 0.3), 2)
            ))

        # Minimal Plant 2 baseline telemetry
        db.add(models.EnergyReading(
            plant_id=2, timestamp=datetime.utcnow(), total_kwh=64.0, power_factor=0.96,
            peak_load_kw=80.0, refrigeration_load_kwh=28.0, cleaning_load_kwh=16.0,
            processing_load_kwh=20.0, energy_per_litre=0.0018, is_anomaly=False
        ))
        db.add(models.PlantHealthScore(
            plant_id=2, timestamp=datetime.utcnow(), overall_health=93.0, energy_health=92.0,
            hygiene_health=95.0, production_health=91.0, waste_health=88.0, alert_health=96.0
        ))

        # 4. Collection Centers
        centers_data = [
            ("Yelahanka Hub", "CTR-YEL", 12000, 9840, 82.0, 420),
            ("Hebbal Center", "CTR-HEB", 10000, 7400, 74.0, 310),
            ("Whitefield Hub", "CTR-WHI", 15000, 9150, 61.0, 510),
            ("Malleswaram Station", "CTR-MAL", 8000, 7280, 91.0, 280)
        ]
        for name, code, target, coll, rate, part in centers_data:
            db.add(models.CollectionCenter(
                plant_id=1, name=name, code=code, daily_target_qty=target,
                collected_today_qty=coll, recovery_percentage=rate,
                consumer_participation_count=part,
                status="ACTIVE" if rate >= 75 else "BELOW_TARGET"
            ))

        # 5. Waste Logs
        waste_logs_data = [
            ("Plastic Packaging", 120.0, "kg", "Recycled", "2026-09-27", "Mechanical Recycling", 92.0),
            ("Cardboard", 250.0, "kg", "Recycled", "2026-09-27", "Pulp Processing", 98.0),
            ("Rejected Packaging", 45.0, "kg", "Scheduled", "2026-09-28", "Sorting & Reprocessing", 75.0),
            ("Organic Waste", 180.0, "kg", "Processed", "2026-09-27", "Anaerobic Digestion", 88.0),
            ("Recyclable Material", 310.0, "kg", "Recycled", "2026-09-26", "Polymer Recovery", 90.0)
        ]
        for wtype, wqty, wunit, wst, wdate, wmeth, wrate in waste_logs_data:
            db.add(models.WasteLog(
                plant_id=1, type=wtype, qty=wqty, unit=wunit, status=wst,
                collection_date=wdate, processing_method=wmeth, recycling_rate_pct=wrate
            ))

        # 6. Hygiene Checklists
        checklists_data = [
            ("Surface sanitation & ATP swab", "PASS", "ATP count < 15 RLU"),
            ("PPE compliance & hairnets", "PASS", "100% staff compliant"),
            ("Hand hygiene station refill", "PASS", "Sensors functional"),
            ("CIP wash temp log (>80°C)", "PASS", "Cycle completed"),
            ("Cold room temp log (<4°C)", "WARNING", "Temp registered 4.2°C at 14:00"),
            ("Equipment sanitation visual check", "PASS", "No bio-film detected")
        ]
        insp_ref = models.HygieneInspection(
            plant_id=1,
            timestamp=datetime.utcnow(),
            zone="Packaging Floor",
            inspector_name="Lead Auditor M. Rao",
            overall_score=94.8,
            risk_level="LOW",
            status="PASSED",
            missed_checks=0,
            last_check_time=datetime.utcnow().strftime("%Y-%m-%d %H:%M")
        )
        db.add(insp_ref)
        db.flush()

        for item, st, notes in checklists_data:
            db.add(models.HygieneChecklist(
                inspection_id=insp_ref.id,
                item_name=item,
                status=st,
                notes=notes
            ))

        # 7. Hygiene Violation & Corrective Action
        v1 = models.HygieneViolation(
            plant_id=1,
            timestamp=datetime.utcnow() - timedelta(hours=6),
            zone="Packaging Floor",
            title="Filler Nozzle Micro-Bacterial Film Warning",
            description="ATP swab test registered 45 RLU on Filler Nozzle 3 during shift change audit.",
            severity="MEDIUM",
            status="IN_PROGRESS"
        )
        db.add(v1)
        db.flush()

        db.add(models.CorrectiveAction(
            plant_id=1,
            violation_id=v1.id,
            issue="Filler Nozzle 3 Sanitization",
            area="Packaging Floor",
            severity="MEDIUM",
            assigned_to="Karan Verma (QA Lead)",
            due_date=datetime.utcnow() + timedelta(hours=2),
            status="IN PROGRESS",
            resolution="Steam flush initiated; replacement gasket ordered."
        ))

        # 8. Consumer Returns Seed Data (linked to user_profiles ownership)
        returns_seed = [
            ("usr-co-001", "Ananya Roy", "PKG-MILK-9041", "LDPE Pouch 500ml", 12, 144.0, "Malleswaram Station", 60, 0.22),
            ("usr-co-002", "Vikram Sethi", "PKG-BOT-1182", "HDPE Bottle 1L", 5, 210.0, "Yelahanka Hub", 50, 0.35),
            (None, "Deepa Patel", "PKG-MILK-3341", "LDPE Pouch 500ml", 20, 240.0, "Whitefield Hub", 100, 0.41),
            (None, "Rohan Gupta", "PKG-BOT-8821", "Glass Bottle 500ml", 8, 2400.0, "Hebbal Center", 80, 1.20)
        ]
        for uid, name, pid, ptype, qty, w_g, center, pts, co2e in returns_seed:
            db.add(models.ConsumerReturn(
                plant_id=1,
                consumer_user_id=uid,
                consumer_name=name, packaging_id=pid, packaging_type=ptype,
                quantity=qty, weight_grams=w_g, collection_center=center,
                reward_points_earned=pts, co2e_avoided_kg=co2e
            ))

        # 9. Alerts
        alerts_seed = [
            ("Energy", "CRITICAL", "Refrigeration Energy Spike - Chiller Unit B", "Chiller Unit B power draw increased 43% above normal operating baseline (62 kW vs 42 kW).", "Chiller Unit B", "62.0 kW", "42.0 kW", "+47.6%", "Inspect thermal expansion valve and stagger pasteurization load.", "NEW", "Plant Manager"),
            ("Hygiene", "WARNING", "Missed Sanitation Check — Packaging Floor", "Packaging Floor missed 1 mandatory CIP sanitation check during high volume batch.", "Packaging Floor", "0 Checks", "1 Check", "-100%", "Perform emergency steam sanitation flush.", "NEW", "Quality Manager"),
            ("Equipment", "WARNING", "Chiller Unit B High Thermal Load", "Refrigeration thermal load approaching max capacity rating.", "Chiller Unit B", "94% Load", "75% Load", "+19.0%", "Reduce Pasteurizer 2 throughput by 10%.", "ACKNOWLEDGED", "Maintenance Lead")
        ]
        for cat, sev, title, msg, aff, obs, exp, dev, rec, st, ass in alerts_seed:
            db.add(models.Alert(
                plant_id=1, category=cat, severity=sev, title=title, message=msg,
                affected_target=aff, observed_value=obs, expected_value=exp, deviation=dev,
                recommended_action=rec, status=st, assigned_to=ass
            ))

        # Plant 2 isolated alert fixture
        db.add(models.Alert(
            plant_id=2, category="Equipment", severity="LOW",
            title="Plant 2 Secret Inspection Alert",
            message="Restricted to Plant 2 personnel only.",
            affected_target="Plant 2 Isolated Chiller X",
            observed_value="31.0 kW", expected_value="30.0 kW", deviation="+3.3%",
            recommended_action="Routine log.", status="NEW", assigned_to="Plant Manager"
        ))

        # 10. AI Insights
        insights_seed = [
            ("⚡ ENERGY ANOMALY", "HIGH", "Energy consumption increased 23% faster than production output",
             "Observed 11.8 kWh vs Expected 8.2 kWh (+43.9% deviation).",
             "Chiller Array A refrigeration load combined with overlapping CIP cleaning cycles.",
             "Inspect refrigeration expansion valve and stagger CIP wash schedule.", 0.94),
            ("🧼 HYGIENE RISK", "MEDIUM", "Packaging area recorded 3 repeated compliance warnings",
             "Filler nozzle ATP swabs exceeded safety threshold on 2 consecutive audits.",
             "Gasket seal wear on Nozzle 3 causing residual organic buildup.",
             "Replace nozzle gasket assembly and perform thermal steam sterilization.", 0.91),
            ("♻️ WASTE OPPORTUNITY", "MEDIUM", "Whitefield collection center performance is 12% below target",
             "Collection rate sits at 61% vs target 85%.",
             "Consumer drop-off box capacity bottlenecks during weekend peak hours.",
             "Deploy smart bin overflow alerts and double Sunday pickup frequency.", 0.89),
            ("🌱 POSITIVE TREND", "INFO", "Packaging recovery increased 8.4% this week",
             "Overall recovery rate reached 78.2% across 4 hub locations.",
             "Increased consumer participation following reward gamification launch.",
             "Expand reward points program to partner retail supermarkets.", 0.96)
        ]
        for cat, sev, title, ev, cause, rec, conf in insights_seed:
            db.add(models.AIInsight(
                plant_id=1, category=cat, severity=sev, title=title, evidence=ev,
                possible_cause=cause, recommended_action=rec, confidence_score=conf
            ))

        # 11. Initial Plant Health Score
        db.add(models.PlantHealthScore(
            plant_id=1,
            timestamp=datetime.utcnow(),
            overall_health=89.0,
            energy_health=82.0,
            hygiene_health=94.8,
            production_health=88.0,
            waste_health=78.2,
            alert_health=85.0
        ))

        db.commit()
        anomaly_engine.reset_cache()
        print("Database Seeding Completed Successfully!")
    except Exception as e:
        print(f"Error seeding database: {e}")
        db.rollback()
    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
