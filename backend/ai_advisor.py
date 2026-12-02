import os
from sqlalchemy.orm import Session
import models


class DairyGuardAIAdvisor:
    def __init__(self):
        self.api_key = os.getenv("NEMOTRON_API_KEY") or os.getenv("OPENAI_API_KEY")
        self.api_url = os.getenv("AI_API_URL", "https://api.nvidia.com/v1/chat/completions")

    def generate_dashboard_summary(self, db: Session, plant_id: int = 1) -> str:
        """
        Dynamically builds 'DAILY PLANT INTELLIGENCE' summary strictly from DB telemetry
        for the scoped plant_id.
        """
        latest_energy = db.query(models.EnergyReading).filter(models.EnergyReading.plant_id == plant_id).order_by(models.EnergyReading.timestamp.desc()).first()
        latest_hygiene = db.query(models.HygieneInspection).filter(models.HygieneInspection.plant_id == plant_id).order_by(models.HygieneInspection.timestamp.desc()).first()
        latest_score = db.query(models.SustainabilityScore).filter(models.SustainabilityScore.plant_id == plant_id).order_by(models.SustainabilityScore.timestamp.desc()).first()
        open_alerts = db.query(models.Alert).filter(
            models.Alert.plant_id == plant_id,
            models.Alert.status.in_(["NEW", "OPEN", "ACKNOWLEDGED", "ASSIGNED"])
        ).count()
        centers = db.query(models.CollectionCenter).filter(models.CollectionCenter.plant_id == plant_id).all()

        kwh_val = latest_energy.total_kwh if latest_energy else 0.0
        kwh_per_l = latest_energy.energy_per_litre if latest_energy else 0.0
        hygiene_pct = latest_hygiene.overall_score if latest_hygiene else 0.0
        score_val = latest_score.overall_score if latest_score else 0.0

        if centers:
            tot_col = sum(c.collected_today_qty for c in centers)
            tot_tgt = sum(c.daily_target_qty for c in centers)
            pkg_recovery_val = round((tot_col / max(1, tot_tgt)) * 100.0, 1)
            gap_pts = round(85.0 - pkg_recovery_val, 1)
        else:
            pkg_recovery_val = 0.0
            gap_pts = 85.0

        dev_pct = round(((kwh_per_l - 0.0017) / 0.0017) * 100.0, 1) if kwh_per_l else 0.0

        if open_alerts > 0 and kwh_per_l > 0.0024:
            return (
                f"Plant operations are under elevated thermal load. Energy consumption is {kwh_val:.1f} kWh "
                f"({kwh_per_l:.4f} kWh/L, {dev_pct:+.1f}% vs 0.0017 baseline), driven primarily by refrigeration demand. "
                f"Hygiene compliance is {hygiene_pct:.1f}%, with {open_alerts} active alert(s) requiring review."
            )

        gap_phrase = (
            f"packaging recovery is {pkg_recovery_val:.1f}% ({gap_pts:.1f} percentage points below the 85% target)"
            if gap_pts > 0
            else f"packaging recovery is {pkg_recovery_val:.1f}% (meeting the 85% target)"
        )
        return (
            f"Plant operations are stable overall. Energy consumption is {kwh_val:.1f} kWh ({kwh_per_l:.4f} kWh/L), "
            f"hygiene compliance is {hygiene_pct:.1f}%, and {gap_phrase}, yielding a simulated Sustainability Score of {int(round(score_val))}/100."
        )

    def generate_root_cause_analysis(self, db: Session, plant_id: int = 1) -> dict:
        """
        Generates structured rule-based Root-Cause Analysis grounded in database telemetry
        for the scoped plant_id.
        """
        latest_energy = db.query(models.EnergyReading).filter(models.EnergyReading.plant_id == plant_id).order_by(models.EnergyReading.timestamp.desc()).first()
        latest_health = db.query(models.PlantHealthScore).filter(models.PlantHealthScore.plant_id == plant_id).order_by(models.PlantHealthScore.timestamp.desc()).first()
        latest_prod = db.query(models.ProductionRecord).filter(models.ProductionRecord.plant_id == plant_id).order_by(models.ProductionRecord.timestamp.desc()).first()
        open_alerts = db.query(models.Alert).filter(
            models.Alert.plant_id == plant_id,
            models.Alert.status.in_(["NEW", "OPEN", "ACKNOWLEDGED", "ASSIGNED"])
        ).all()
        open_critical_count = sum(1 for a in open_alerts if a.severity == "CRITICAL")
        open_violations = db.query(models.HygieneViolation).filter(
            models.HygieneViolation.plant_id == plant_id,
            models.HygieneViolation.status != "RESOLVED"
        ).all()
        centers = db.query(models.CollectionCenter).filter(models.CollectionCenter.plant_id == plant_id).all()

        kwh_val = latest_energy.total_kwh if latest_energy else 0.0
        kwh_per_l = latest_energy.energy_per_litre if latest_energy else 0.0
        dev_val = round(((kwh_per_l - 0.0017) / 0.0017) * 100.0, 1) if kwh_per_l else 0.0
        deviation_pct = f"{dev_val:+.1f}%"
        health_val = latest_health.overall_health if latest_health else 0.0
        refrig_share = (
            round((latest_energy.refrigeration_load_kwh / max(1e-5, latest_energy.total_kwh)) * 100.0, 1)
            if latest_energy and latest_energy.total_kwh
            else 0.0
        )

        worst_center = min(centers, key=lambda c: c.recovery_percentage) if centers else None
        prod_rate = round((latest_prod.volume_litres / 22.0), 0) if latest_prod else 0.0

        affected = [
            f"Energy intensity recorded at {kwh_per_l:.4f} kWh/L ({deviation_pct} vs 0.0017 kWh/L baseline target)",
            f"Simulated Plant Health Score recorded at {health_val:.1f}/100",
            f"Active critical alerts: {open_critical_count} (total open/active alerts: {len(open_alerts)})"
        ]
        if open_violations:
            affected.append(f"Open hygiene violation in {open_violations[0].zone}: {open_violations[0].title}")

        actions = [
            "1. Stagger Pasteurizer 2 batch start by 15 minutes to reduce concurrent thermal load.",
            "2. Inspect Chiller Unit B thermal expansion valve and suction pressure.",
            "3. Verify CIP sanitation cycle temperature and duration logs."
        ]
        if worst_center:
            actions.append(
                f"4. Dispatch logistics pickup to {worst_center.name} (currently at {worst_center.recovery_percentage:.1f}% recovery)."
            )

        return {
            "reasoning_source": "DETERMINISTIC_DB_RULES",
            "is_llm_generated": False,
            "what_happened": f"Energy consumption recorded at {kwh_val:.1f} kWh ({deviation_pct} vs 0.0017 kWh/L baseline intensity).",
            "why_did_it_happen": "Concurrent peak production throughput, refrigeration thermal load, and CIP cleaning demand overlapped on shared plant circuits.",
            "what_was_affected": affected,
            "recommended_actions": actions,
            "supporting_metrics": {
                "Refrigeration Load Share": f"{refrig_share}%",
                "Energy Intensity Deviation": deviation_pct,
                "Estimated Hourly Throughput": f"{int(prod_rate):,} L/h",
                "Open Critical Alerts": str(open_critical_count)
            }
        }

    def answer_question(self, question: str, db: Session, plant_id: int = 1, role: str = "plant_manager") -> dict:
        q_lower = question.lower()
        allowed_domains = {
            "plant_manager": {"root_cause", "actions", "equipment", "energy", "hygiene", "waste", "packaging", "alerts", "sustainability", "overview"},
            "quality_manager": {"hygiene", "alerts"},
            "maintenance_manager": {"equipment", "energy", "alerts"},
            "sustainability_manager": {"energy", "waste", "packaging", "sustainability"},
        }.get(role, set())

        latest_energy = db.query(models.EnergyReading).filter(models.EnergyReading.plant_id == plant_id).order_by(models.EnergyReading.timestamp.desc()).first() if ("energy" in allowed_domains or "overview" in allowed_domains or "root_cause" in allowed_domains or "sustainability" in allowed_domains) else None
        latest_hygiene = db.query(models.HygieneInspection).filter(models.HygieneInspection.plant_id == plant_id).order_by(models.HygieneInspection.timestamp.desc()).first() if ("hygiene" in allowed_domains or "overview" in allowed_domains or "actions" in allowed_domains) else None
        latest_score = db.query(models.SustainabilityScore).filter(models.SustainabilityScore.plant_id == plant_id).order_by(models.SustainabilityScore.timestamp.desc()).first() if ("sustainability" in allowed_domains or "overview" in allowed_domains) else None
        latest_health = db.query(models.PlantHealthScore).filter(models.PlantHealthScore.plant_id == plant_id).order_by(models.PlantHealthScore.timestamp.desc()).first() if ("overview" in allowed_domains or "root_cause" in allowed_domains or "sustainability" in allowed_domains) else None
        latest_prod = db.query(models.ProductionRecord).filter(models.ProductionRecord.plant_id == plant_id).order_by(models.ProductionRecord.timestamp.desc()).first() if ("overview" in allowed_domains or "root_cause" in allowed_domains) else None
        machines = db.query(models.Machine).filter(models.Machine.plant_id == plant_id).all() if "equipment" in allowed_domains else []
        violations = db.query(models.HygieneViolation).filter(models.HygieneViolation.plant_id == plant_id, models.HygieneViolation.status != "RESOLVED").all() if "hygiene" in allowed_domains else []
        actions = db.query(models.CorrectiveAction).filter(models.CorrectiveAction.plant_id == plant_id, models.CorrectiveAction.status != "RESOLVED").all() if "hygiene" in allowed_domains else []

        alert_q = db.query(models.Alert).filter(
            models.Alert.plant_id == plant_id,
            models.Alert.status.in_(["NEW", "OPEN", "ACKNOWLEDGED", "ASSIGNED"])
        )
        if role == "quality_manager":
            alert_q = alert_q.filter(models.Alert.category == "Hygiene")
        elif role == "maintenance_manager":
            alert_q = alert_q.filter(models.Alert.category.in_(["Equipment", "Energy"]))
        alerts = alert_q.order_by(models.Alert.timestamp.desc()).all() if "alerts" in allowed_domains else []

        centers = db.query(models.CollectionCenter).filter(models.CollectionCenter.plant_id == plant_id).all() if ("packaging" in allowed_domains or "actions" in allowed_domains) else []
        waste_logs = db.query(models.WasteLog).filter(models.WasteLog.plant_id == plant_id).all() if "waste" in allowed_domains else []

        kwh_val = latest_energy.total_kwh if latest_energy else 0.0
        kwh_per_l = latest_energy.energy_per_litre if latest_energy else 0.0
        refrig_share = (
            round((latest_energy.refrigeration_load_kwh / max(1e-5, latest_energy.total_kwh)) * 100.0, 1)
            if latest_energy and latest_energy.total_kwh
            else 0.0
        )
        hygiene_score = latest_hygiene.overall_score if latest_hygiene else 0.0
        sust_score = latest_score.overall_score if latest_score else 0.0
        carbon_t = latest_score.carbon_co2e_tonnes if latest_score else 0.0
        health_score = latest_health.overall_health if latest_health else 0.0
        prod_litres = latest_prod.volume_litres if latest_prod else 0.0

        # 1. Root cause analysis
        if any(k in q_lower for k in ("root cause", "why did", "what happened", "cause")) and "root_cause" in allowed_domains:
            rca = self.generate_root_cause_analysis(db, plant_id=plant_id)
            answer = (
                f"Root-cause summary from simulated DB telemetry:\n"
                f"- What happened: {rca['what_happened']}\n"
                f"- Suspected cause: {rca['why_did_it_happen']}\n"
                f"- Primary action: {rca['recommended_actions'][0]}"
            )
            factors = rca["what_was_affected"]
            supporting_metrics = rca["supporting_metrics"]

        # 2. Recommended corrective actions / priorities
        elif any(k in q_lower for k in ("first", "manager", "corrective", "recommend", "investigate", "fix")) and "actions" in allowed_domains:
            worst = min(centers, key=lambda c: c.recovery_percentage) if centers else None
            hub_note = (
                f"3. Dispatch logistics capacity to {worst.name} ({worst.recovery_percentage:.1f}% vs 85.0% target)."
                if worst else "3. Review collection hub capacity."
            )
            answer = (
                "Recommended operational priorities (simulated decision support):\n"
                f"1. Inspect {len(alerts)} active alert(s), checking chiller demand and energy intensity ({kwh_per_l:.4f} kWh/L).\n"
                f"2. Track {len(violations)} open hygiene violation(s) and {len(actions)} open corrective action(s).\n"
                f"{hub_note}"
            )
            factors = [
                f"Active alerts: {len(alerts)}",
                f"Open hygiene violations: {len(violations)}, corrective actions: {len(actions)}",
                f"Simulated Plant Health Score: {health_score:.1f}/100"
            ]
            supporting_metrics = {
                "Energy Intensity": f"{kwh_per_l:.4f} kWh/L",
                "Hygiene Score": f"{hygiene_score:.1f}%",
                "Open Alerts": str(len(alerts))
            }

        # 3. Equipment anomalies
        elif any(k in q_lower for k in ("equipment", "machine", "chiller", "pasteurizer", "compressor", "anomal")) and "equipment" in allowed_domains:
            flagged = [
                m for m in machines
                if m.status != "NORMAL" or m.anomaly_status != "NORMAL" or (m.current_kw or 0) > (m.normal_kw or 0) * 1.15
            ]
            total_kw = round(sum(m.current_kw or m.power_rating_kw or 0.0 for m in machines), 1)
            avg_eq_health = round(sum(m.health_score or 0.0 for m in machines) / max(1, len(machines)), 1) if machines else 0.0
            if flagged:
                names = ", ".join(f"{m.name} ({m.current_kw:.1f} vs {m.normal_kw:.1f} kW)" for m in flagged)
                answer = (
                    f"{len(flagged)} unit(s) currently flagged above nominal baseline: {names}. "
                    f"Average equipment health is {avg_eq_health:.1f}/100 across {len(machines)} units (total {total_kw:.1f} kW)."
                )
            else:
                answer = (
                    f"All {len(machines)} monitored units are currently operating within nominal baseline limits "
                    f"(combined demand {total_kw:.1f} kW, average health {avg_eq_health:.1f}/100)."
                )
            factors = [
                f"Monitored units: {len(machines)} (flagged: {len(flagged)})",
                f"Combined electrical demand: {total_kw:.1f} kW",
                f"Average equipment health: {avg_eq_health:.1f}/100"
            ]
            supporting_metrics = {
                "Total Demand": f"{total_kw:.1f} kW",
                "Flagged Units": str(len(flagged)),
                "Avg Equipment Health": f"{avg_eq_health:.1f}/100"
            }

        # 4. Energy consumption / spikes
        elif any(k in q_lower for k in ("high", "energy", "spike", "kwh", "power", "intensity")) and "energy" in allowed_domains:
            dev_pct = round(((kwh_per_l - 0.0017) / 0.0017) * 100.0, 1) if kwh_per_l else 0.0
            answer = (
                f"Latest recorded interval energy consumption is {kwh_val:.1f} kWh "
                f"({kwh_per_l:.4f} kWh/L, {dev_pct:+.1f}% vs 0.0017 kWh/L baseline). "
                f"Refrigeration accounts for {refrig_share}% of interval energy. "
                f"Staggering CIP cleaning and pasteurization batches avoids concurrent peak demand."
            )
            factors = [
                f"Interval energy: {kwh_val:.1f} kWh",
                f"Refrigeration share: {refrig_share}%",
                f"Energy intensity: {kwh_per_l:.4f} kWh/L"
            ]
            supporting_metrics = {
                "Interval Energy": f"{kwh_val:.1f} kWh",
                "Refrigeration Share": f"{refrig_share}%",
                "Energy Intensity": f"{kwh_per_l:.4f} kWh/L"
            }

        # 5. Hygiene compliance & food safety
        elif any(k in q_lower for k in ("hygiene", "sanitation", "cip", "violation", "risk", "attention", "audit")) and "hygiene" in allowed_domains:
            open_v_zones = sorted({v.zone for v in violations}) if violations else ["None currently open"]
            top_alert = alerts[0].title if alerts else "No active alerts"
            answer = (
                f"Latest hygiene inspection compliance is {hygiene_score:.1f}% across monitored areas. "
                f"Open violation zones: {', '.join(open_v_zones)}; open corrective actions: {len(actions)}. "
                f"Most recent active alert: {top_alert}."
            )
            factors = [
                f"Hygiene score: {hygiene_score:.1f}%",
                f"Open violations: {len(violations)}",
                f"Pending corrective actions: {len(actions)}"
            ]
            supporting_metrics = {
                "Hygiene Score": f"{hygiene_score:.1f}%",
                "Open Violations": str(len(violations)),
                "Pending Actions": str(len(actions))
            }

        # 6. Waste generation logs
        elif any(k in q_lower for k in ("waste", "scrap", "organic", "landfill", "divert")) and "waste" in allowed_domains:
            total_waste_kg = round(sum(w.qty for w in waste_logs), 1)
            avg_recy = round(sum(w.recycling_rate_pct for w in waste_logs) / max(1, len(waste_logs)), 1) if waste_logs else 0.0
            answer = (
                f"{len(waste_logs)} factory waste stream log(s) are recorded totaling {total_waste_kg:.1f} kg, "
                f"with an average recorded processing/recycling rate of {avg_recy:.1f}%."
            )
            factors = [
                f"Logged waste entries: {len(waste_logs)}",
                f"Total recorded quantity: {total_waste_kg:.1f} kg",
                f"Average recycling rate: {avg_recy:.1f}%"
            ]
            supporting_metrics = {
                "Total Logged Waste": f"{total_waste_kg:.1f} kg",
                "Log Entries": str(len(waste_logs)),
                "Avg Recycling Rate": f"{avg_recy:.1f}%"
            }

        # 7. Packaging recovery & collection hubs
        elif any(k in q_lower for k in ("center", "collection", "underperform", "packaging", "recovery", "hub", "whitefield")) and "packaging" in allowed_domains:
            worst = min(centers, key=lambda c: c.recovery_percentage) if centers else None
            if centers and worst:
                tot_col = sum(c.collected_today_qty for c in centers)
                tot_tgt = sum(c.daily_target_qty for c in centers)
                overall_rec = round((tot_col / max(1, tot_tgt)) * 100.0, 1)
                gap = round(85.0 - worst.recovery_percentage, 1)
                answer = (
                    f"Aggregate recovery across {len(centers)} hubs is {overall_rec:.1f}% ({tot_col:,} / {tot_tgt:,} units). "
                    f"Lowest-performing hub is {worst.name} at {worst.recovery_percentage:.1f}% against the 85.0% target ({gap:+.1f} percentage point gap)."
                )
                factors = [
                    f"Network recovery: {overall_rec:.1f}%",
                    f"Lowest hub: {worst.name} ({worst.recovery_percentage:.1f}%)",
                    f"Participants across lowest hub: {worst.consumer_participation_count}"
                ]
                supporting_metrics = {
                    "Network Recovery": f"{overall_rec:.1f}%",
                    "Lowest Hub": worst.name,
                    "Target Recovery": "85.0%"
                }
            else:
                answer = "No collection center records are currently available in the database."
                factors = ["No collection center rows found"]
                supporting_metrics = {}

        # 8. Active alerts
        elif any(k in q_lower for k in ("alert", "incident", "warning", "critical")) and "alerts" in allowed_domains:
            if alerts:
                crit = sum(1 for a in alerts if a.severity == "CRITICAL")
                answer = (
                    f"There are {len(alerts)} active alert(s) ({crit} CRITICAL). "
                    f"Latest: '{alerts[0].title}' ({alerts[0].severity}, status {alerts[0].status}, assigned to {alerts[0].assigned_to})."
                )
                factors = [f"{a.severity}: {a.title} ({a.status})" for a in alerts[:3]]
                supporting_metrics = {
                    "Active Alerts": str(len(alerts)),
                    "Critical Alerts": str(crit),
                    "Latest Assigned": alerts[0].assigned_to
                }
            else:
                answer = "There are currently 0 active open or acknowledged alerts in the database."
                factors = ["All alerts resolved"]
                supporting_metrics = {"Active Alerts": "0"}

        # 9. Sustainability & carbon estimates
        elif any(k in q_lower for k in ("sustainab", "carbon", "co2", "emission", "score")) and "sustainability" in allowed_domains:
            answer = (
                f"Latest simulated Sustainability Score is {int(round(sust_score))}/100 with a modeled operational footprint estimate of "
                f"{carbon_t:.2f} tonnes CO2e/interval. These figures are modeled decision-support estimates rather than verified third-party audits."
            )
            factors = [
                f"Simulated Sustainability Score: {int(round(sust_score))}/100",
                f"Modeled footprint: {carbon_t:.2f} t CO2e",
                f"Energy efficiency: {kwh_per_l:.4f} kWh/L"
            ]
            supporting_metrics = {
                "Sustainability Score": f"{int(round(sust_score))}/100",
                "Est. Carbon": f"{carbon_t:.2f} t CO2e",
                "Plant Health": f"{health_score:.1f}/100"
            }

        # 10. Plant health / general telemetry overview (role-scoped)
        elif "overview" in allowed_domains:
            answer = (
                f"DairyGuard 360 Simulated Telemetry Summary:\n"
                f"- Plant Health Score: {health_score:.1f}/100\n"
                f"- Production Batch Volume: {prod_litres:,.1f} L\n"
                f"- Interval Energy Consumption: {kwh_val:.1f} kWh ({kwh_per_l:.4f} kWh/L)\n"
                f"- Hygiene Compliance: {hygiene_score:.1f}%\n"
                f"- Simulated Sustainability Score: {int(round(sust_score))}/100\n"
                f"- Active Alerts: {len(alerts)}"
            )
            factors = ["Direct database telemetry query", "Deterministic rule-based synthesis"]
            supporting_metrics = {
                "Plant Health": f"{health_score:.1f}/100",
                "Sustainability Score": f"{int(round(sust_score))}/100",
                "Active Alerts": str(len(alerts))
            }
        else:
            permitted_str = ", ".join(sorted(allowed_domains)) if allowed_domains else "none"
            answer = (
                f"Role-scoped AI response for {role.replace('_', ' ').title()}: "
                f"Your role is permitted to query domains [{permitted_str}]. "
                f"Ask about one of your authorized operational domains."
            )
            factors = [f"Role scope enforced: {role}", f"Permitted domains: {permitted_str}"]
            supporting_metrics = {"Permitted Domains": permitted_str}

        return {
            "question": question,
            "answer": answer,
            "reasoning_source": "DETERMINISTIC_DB_RULES",
            "is_llm_generated": False,
            "key_factors": factors,
            "supporting_metrics": supporting_metrics,
            "timestamp": latest_energy.timestamp.isoformat() if latest_energy else None
        }


ai_advisor = DairyGuardAIAdvisor()
