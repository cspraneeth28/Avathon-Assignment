from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .models import ConstraintsConfig, Location, RepairRequest, Scenario, Technician
from .scenarios import SCENARIOS

DB_PATH = Path(__file__).resolve().parent.parent / "urbandispatch.db"
SCHEMA_PATH = Path(__file__).resolve().parent / "schema.sql"


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db() -> None:
    schema_sql = SCHEMA_PATH.read_text(encoding="utf-8")
    with get_connection() as conn:
        conn.executescript(schema_sql)
        # Non-destructive migration for summary column & entity_type 'rules' on copilot_sessions
        cols = [
            r["name"]
            for r in conn.execute("PRAGMA table_info(copilot_sessions)").fetchall()
        ]
        if "summary" not in cols:
            conn.execute("ALTER TABLE copilot_sessions ADD COLUMN summary TEXT")
        # Ensure copilot_sessions allows entity_type = 'rules' in existing DBs
        tbl_sql = conn.execute(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name='copilot_sessions'"
        ).fetchone()
        if tbl_sql and "'rules'" not in tbl_sql["sql"]:
            conn.execute("PRAGMA foreign_keys = OFF;")
            conn.executescript(
                """
                CREATE TABLE copilot_sessions_new (
                    session_id TEXT PRIMARY KEY,
                    scenario_id TEXT NOT NULL,
                    entity_type TEXT NOT NULL CHECK (entity_type IN ('partner', 'order', 'rules')),
                    entity_id TEXT NOT NULL,
                    context_snapshot TEXT NOT NULL,
                    summary TEXT,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (scenario_id) REFERENCES scenarios(id) ON DELETE CASCADE
                );
                INSERT INTO copilot_sessions_new (session_id, scenario_id, entity_type, entity_id, context_snapshot, summary, created_at)
                SELECT session_id, scenario_id, entity_type, entity_id, context_snapshot, summary, created_at FROM copilot_sessions;
                DROP TABLE copilot_sessions;
                ALTER TABLE copilot_sessions_new RENAME TO copilot_sessions;
                """
            )
            conn.execute("PRAGMA foreign_keys = ON;")
        count = conn.execute("SELECT COUNT(*) FROM scenarios").fetchone()[0]
        if count == 0:
            for sc in SCENARIOS:
                _seed_scenario(conn, sc)
        hist_count = conn.execute(
            "SELECT COUNT(*) FROM partner_job_history"
        ).fetchone()[0]
        if hist_count == 0:
            _seed_partner_history(conn)


def _seed_partner_history(conn: sqlite3.Connection) -> None:
    notes_pool = [
        (
            "Split AC Compressor Repair",
            "Prestige Lakeside",
            "Indiranagar",
            4.9,
            "Completed 15 mins ahead of SLA; customer praised neat wiring and thorough cooling check.",
            950.0,
        ),
        (
            "Main Distribution Panel Fault",
            "Embassy TechVillage",
            "Bellandur",
            4.8,
            "Diagnosed phase imbalance quickly with zero downtime to adjacent floors.",
            1150.0,
        ),
        (
            "Concealed Pipe Leak Fix",
            "Mantri Residency",
            "Koramangala",
            4.7,
            "Replaced faulty brass valve and pressure-tested line; left site spotless.",
            780.0,
        ),
        (
            "Enterprise Wi-Fi Mesh Setup",
            "WeWork Galaxy",
            "MG Road",
            5.0,
            "Configured 4 access points cleanly; zero packet drops during handoff test.",
            1250.0,
        ),
    ]
    days_ago = ["Yesterday", "2 days ago", "4 days ago"]
    p_rows = conn.execute("SELECT id, name FROM partners").fetchall()
    for p_idx, p in enumerate(p_rows):
        for j in range(3):
            title, cust, area, rating, note, earn = notes_pool[(p_idx + j) % len(notes_pool)]
            hist_id = f"HIST-{p['id']}-{j+1}"
            awb = f"AWB-{610000 + p_idx * 10 + j}"
            conn.execute(
                """
                INSERT OR IGNORE INTO partner_job_history
                (id, partner_id, order_id, service_title, customer_name, area, completed_date, rating, on_time, supervisor_note, earnings_inr)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    hist_id,
                    p["id"],
                    awb,
                    title,
                    cust,
                    area,
                    days_ago[j],
                    rating,
                    1,
                    note,
                    earn,
                ),
            )


def _seed_scenario(conn: sqlite3.Connection, sc: Scenario) -> None:
    conn.execute(
        "INSERT OR REPLACE INTO scenarios (id, name, description) VALUES (?, ?, ?)",
        (sc.id, sc.name, sc.description),
    )
    conn.execute(
        "INSERT OR REPLACE INTO dispatch_configs (scenario_id) VALUES (?)",
        (sc.id,),
    )
    for t in sc.technicians:
        insert_partner(conn, sc.id, t)
    for r in sc.requests:
        insert_order(conn, sc.id, r)


def reset_scenario_db(scenario_id: str) -> Scenario | None:
    seed = next((s for s in SCENARIOS if s.id == scenario_id), None)
    if not seed:
        return None
    with get_connection() as conn:
        conn.execute("DELETE FROM service_orders WHERE scenario_id = ?", (scenario_id,))
        conn.execute("DELETE FROM partners WHERE scenario_id = ?", (scenario_id,))
        conn.execute("DELETE FROM dispatch_configs WHERE scenario_id = ?", (scenario_id,))
        _seed_scenario(conn, seed)
    return get_scenario_from_db(scenario_id)


def _row_to_technician(row: sqlite3.Row) -> Technician:
    return Technician(
        id=row["id"],
        name=row["name"],
        location=Location(lat=row["lat"], lng=row["lng"]),
        skills=json.loads(row["skills"]),
        shift_start_min=row["shift_start_min"],
        shift_end_min=row["shift_end_min"],
        max_jobs=row["max_jobs"],
        status=row["status"],
    )


def _row_to_order(row: sqlite3.Row) -> dict[str, Any]:
    req = RepairRequest(
        id=row["id"],
        title=row["title"],
        customer=row["customer"],
        location=Location(lat=row["lat"], lng=row["lng"]),
        required_skills=json.loads(row["required_skills"]),
        window_start_min=row["window_start_min"],
        window_end_min=row["window_end_min"],
        duration_mins=row["duration_mins"],
        priority=row["priority"],
        status=row["status"],
    )
    data = req.model_dump()
    data["assigned_partner_id"] = row["assigned_partner_id"]
    data["scheduled_start_min"] = row["scheduled_start_min"]
    data["scheduled_end_min"] = row["scheduled_end_min"]
    data["travel_distance_km"] = row["travel_distance_km"]
    return data


def list_scenarios_from_db() -> list[Scenario]:
    with get_connection() as conn:
        rows = conn.execute("SELECT id, name, description FROM scenarios").fetchall()
        return [get_scenario_from_db(r["id"], conn=conn) for r in rows]


def get_scenario_from_db(
    scenario_id: str, conn: sqlite3.Connection | None = None
) -> Scenario | None:
    own_conn = conn is None
    if own_conn:
        conn = get_connection()
    try:
        sc_row = conn.execute(
            "SELECT id, name, description FROM scenarios WHERE id = ?",
            (scenario_id,),
        ).fetchone()
        if not sc_row:
            return None
        tech_rows = conn.execute(
            "SELECT * FROM partners WHERE scenario_id = ? ORDER BY rowid ASC",
            (scenario_id,),
        ).fetchall()
        req_rows = conn.execute(
            "SELECT * FROM service_orders WHERE scenario_id = ? ORDER BY rowid ASC",
            (scenario_id,),
        ).fetchall()
        return Scenario(
            id=sc_row["id"],
            name=sc_row["name"],
            description=sc_row["description"],
            technicians=[_row_to_technician(r) for r in tech_rows],
            requests=[
                RepairRequest(**{
                    k: v
                    for k, v in _row_to_order(r).items()
                    if k
                    not in (
                        "assigned_partner_id",
                        "scheduled_start_min",
                        "scheduled_end_min",
                        "travel_distance_km",
                    )
                })
                for r in req_rows
            ],
        )
    finally:
        if own_conn:
            conn.close()


def insert_partner(
    conn: sqlite3.Connection, scenario_id: str, tech: Technician
) -> None:
    conn.execute(
        """
        INSERT OR REPLACE INTO partners
        (id, scenario_id, name, lat, lng, skills, shift_start_min, shift_end_min, max_jobs, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            tech.id,
            scenario_id,
            tech.name,
            tech.location.lat,
            tech.location.lng,
            json.dumps(tech.skills),
            tech.shift_start_min,
            tech.shift_end_min,
            tech.max_jobs,
            tech.status,
        ),
    )


def update_partner_db(partner_id: str, tech: Technician) -> None:
    with get_connection() as conn:
        conn.execute(
            """
            UPDATE partners
            SET name = ?, lat = ?, lng = ?, skills = ?, shift_start_min = ?, shift_end_min = ?, max_jobs = ?, status = ?
            WHERE id = ?
            """,
            (
                tech.name,
                tech.location.lat,
                tech.location.lng,
                json.dumps(tech.skills),
                tech.shift_start_min,
                tech.shift_end_min,
                tech.max_jobs,
                tech.status,
                partner_id,
            ),
        )


def delete_partner_db(partner_id: str) -> None:
    with get_connection() as conn:
        conn.execute("DELETE FROM partners WHERE id = ?", (partner_id,))


def insert_order(
    conn: sqlite3.Connection, scenario_id: str, req: RepairRequest
) -> None:
    conn.execute(
        """
        INSERT OR REPLACE INTO service_orders
        (id, scenario_id, title, customer, lat, lng, required_skills, window_start_min, window_end_min, duration_mins, priority, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            req.id,
            scenario_id,
            req.title,
            req.customer,
            req.location.lat,
            req.location.lng,
            json.dumps(req.required_skills),
            req.window_start_min,
            req.window_end_min,
            req.duration_mins,
            req.priority,
            req.status,
        ),
    )


def update_order_db(order_id: str, req: RepairRequest) -> None:
    with get_connection() as conn:
        conn.execute(
            """
            UPDATE service_orders
            SET title = ?, customer = ?, lat = ?, lng = ?, required_skills = ?,
                window_start_min = ?, window_end_min = ?, duration_mins = ?, priority = ?, status = ?
            WHERE id = ?
            """,
            (
                req.title,
                req.customer,
                req.location.lat,
                req.location.lng,
                json.dumps(req.required_skills),
                req.window_start_min,
                req.window_end_min,
                req.duration_mins,
                req.priority,
                req.status,
                order_id,
            ),
        )


def delete_order_db(order_id: str) -> None:
    with get_connection() as conn:
        conn.execute("DELETE FROM service_orders WHERE id = ?", (order_id,))


def save_assignments_db(
    scenario_id: str, assignments: list[dict[str, Any]]
) -> None:
    with get_connection() as conn:
        for a in assignments:
            conn.execute(
                """
                UPDATE service_orders
                SET assigned_partner_id = ?, scheduled_start_min = ?, scheduled_end_min = ?, travel_distance_km = ?, estimated_cost_inr = ?
                WHERE id = ? AND scenario_id = ?
                """,
                (
                    a["technician_id"],
                    a["scheduled_start_min"],
                    a["scheduled_end_min"],
                    a["travel_distance_km"],
                    a.get("estimated_cost_inr", 0.0),
                    a["request_id"],
                    scenario_id,
                ),
            )


def get_saved_assignments_db(scenario_id: str) -> dict[str, dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT o.id AS request_id, o.title AS request_title, o.customer, o.priority,
                   o.assigned_partner_id AS technician_id, p.name AS technician_name,
                   o.scheduled_start_min, o.scheduled_end_min, o.travel_distance_km,
                   COALESCE(o.estimated_cost_inr, 0.0) AS estimated_cost_inr
            FROM service_orders o
            JOIN partners p ON o.assigned_partner_id = p.id
            WHERE o.scenario_id = ? AND o.assigned_partner_id IS NOT NULL
            """,
            (scenario_id,),
        ).fetchall()
        return {r["request_id"]: dict(r) for r in rows}


def get_config_db(scenario_id: str) -> ConstraintsConfig:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM dispatch_configs WHERE scenario_id = ?",
            (scenario_id,),
        ).fetchone()
        if not row:
            return ConstraintsConfig()
        return ConstraintsConfig(
            travel_weight=row["travel_weight"],
            priority_weight=row["priority_weight"],
            balance_weight=row["balance_weight"],
            speed_kmh=row["speed_kmh"],
            max_travel_km=row["max_travel_km"],
            fuel_rate_per_km=row["fuel_rate_per_km"],
            base_hourly_rate=row["base_hourly_rate"],
            skill_premium_per_skill=row["skill_premium_per_skill"],
            emergency_bonus_inr=row["emergency_bonus_inr"],
            consumables_per_job_inr=row["consumables_per_job_inr"],
            sla_penalty_emergency_inr=row["sla_penalty_emergency_inr"],
            sla_penalty_high_inr=row["sla_penalty_high_inr"],
            sla_penalty_normal_inr=row["sla_penalty_normal_inr"],
        )


def save_config_db(scenario_id: str, config: ConstraintsConfig) -> None:
    with get_connection() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO dispatch_configs
            (scenario_id, travel_weight, priority_weight, balance_weight, speed_kmh, max_travel_km,
             fuel_rate_per_km, base_hourly_rate, skill_premium_per_skill, emergency_bonus_inr,
             consumables_per_job_inr, sla_penalty_emergency_inr, sla_penalty_high_inr, sla_penalty_normal_inr)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                scenario_id,
                config.travel_weight,
                config.priority_weight,
                config.balance_weight,
                config.speed_kmh,
                config.max_travel_km,
                config.fuel_rate_per_km,
                config.base_hourly_rate,
                config.skill_premium_per_skill,
                config.emergency_bonus_inr,
                config.consumables_per_job_inr,
                config.sla_penalty_emergency_inr,
                config.sla_penalty_high_inr,
                config.sla_penalty_normal_inr,
            ),
        )


def build_entity_context_from_db(
    scenario_id: str, entity_type: str, entity_id: str
) -> dict[str, Any] | None:
    with get_connection() as conn:
        sc_row = conn.execute(
            "SELECT id, name, description FROM scenarios WHERE id = ?",
            (scenario_id,),
        ).fetchone()
        cfg = get_config_db(scenario_id).model_dump()

        if entity_type == "rules":
            scenario = get_scenario_from_db(scenario_id, conn=conn)
            if not scenario:
                return None
            return {
                "Type": "Dispatch Rules & Strategy Optimizer",
                "Scenario": dict(sc_row) if sc_row else {"id": scenario_id},
                "Current Dispatch Rules & Cost Config": cfg,
                "Available Strategies": [
                    "hungarian (Smart Batch — global minimum cost & SLA optimization)",
                    "regret (Specialist-First — protects scarce-skill orders)",
                    "greedy (Quick Nearest — fastest sequential priority dispatch)",
                ],
                "Partners Summary": [
                    {
                        "id": t.id,
                        "name": t.name,
                        "skills": t.skills,
                        "status": t.status,
                        "max_jobs": t.max_jobs,
                    }
                    for t in scenario.technicians
                ],
                "Service Orders Summary": [
                    {
                        "id": r.id,
                        "title": r.title,
                        "priority": r.priority,
                        "status": r.status,
                        "required_skills": r.required_skills,
                    }
                    for r in scenario.requests
                ],
            }

        if entity_type == "partner":
            p_row = conn.execute(
                "SELECT * FROM partners WHERE id = ?", (entity_id,)
            ).fetchone()
            if not p_row:
                return None
            assigned_rows = conn.execute(
                """
                SELECT id, title, customer, priority, status, window_start_min, window_end_min,
                       duration_mins, scheduled_start_min, scheduled_end_min, travel_distance_km, estimated_cost_inr
                FROM service_orders
                WHERE assigned_partner_id = ?
                """,
                (entity_id,),
            ).fetchall()
            skills = json.loads(p_row["skills"])
            hourly_rate_inr = cfg["base_hourly_rate"] + len(skills) * cfg["skill_premium_per_skill"]
            is_new_partner = not p_row["id"].startswith("BLR-")
            p_hash = sum(ord(c) for c in p_row["id"])
            jobs_done = 0 if is_new_partner else 48 + (p_hash % 75)
            avg_rating = None if is_new_partner else round(4.5 + (p_hash % 5) * 0.1, 1)
            on_time_pct = None if is_new_partner else 91 + (p_hash % 8)
            days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
            weekly_jobs = (
                {d: 0 for d in days}
                if is_new_partner
                else {
                    d: 1 + ((p_hash + idx * 3) % max(2, p_row["max_jobs"]))
                    for idx, d in enumerate(days)
                }
            )
            hist_rows = conn.execute(
                """
                SELECT order_id, service_title, customer_name, area, completed_date,
                       rating, on_time, supervisor_note, earnings_inr
                FROM partner_job_history
                WHERE partner_id = ?
                ORDER BY rowid DESC
                """,
                (entity_id,),
            ).fetchall()
            return {
                "Type": "Partner",
                "Scenario": sc_row["name"] if sc_row else scenario_id,
                "Partner Profile": {
                    "ID": p_row["id"],
                    "Name": p_row["name"],
                    "Skills": skills,
                    "Shift": f"{p_row['shift_start_min']} to {p_row['shift_end_min']} mins from midnight",
                    "Max Daily Jobs": p_row["max_jobs"],
                    "Current Status": p_row["status"],
                    "Hourly Rate (INR)": hourly_rate_inr,
                    "Total Jobs Completed": jobs_done,
                    "Average Rating": avg_rating,
                    "On-Time Rate (%)": on_time_pct,
                    "Jobs Last 7 Days": weekly_jobs,
                },
                "Today's Assigned Orders": [dict(r) for r in assigned_rows],
                "Past Order Performance & Notes": [dict(h) for h in hist_rows],
            }

        o_row = conn.execute(
            "SELECT * FROM service_orders WHERE id = ?", (entity_id,)
        ).fetchone()
        if not o_row:
            return None
        assigned_partner = None
        if o_row["assigned_partner_id"]:
            p_row = conn.execute(
                "SELECT * FROM partners WHERE id = ?",
                (o_row["assigned_partner_id"],),
            ).fetchone()
            if p_row:
                assigned_partner = {
                    "id": p_row["id"],
                    "name": p_row["name"],
                    "skills": json.loads(p_row["skills"]),
                    "status": p_row["status"],
                    "max_jobs": p_row["max_jobs"],
                }
        o_hash = sum(ord(c) for c in o_row["id"])
        customer_names = [
            "Rajesh Sharma",
            "Sneha Iyer",
            "Arvind Nair",
            "Kavita Reddy",
            "Manoj Verma",
            "Deepika Hegde",
            "Nikhil Joshi",
            "Pooja Kulkarni",
        ]
        contact_name = customer_names[o_hash % len(customer_names)]
        contact_phone = f"+91 98450 {10000 + (o_hash * 137) % 89999}"
        address = f"{12 + (o_hash % 85)}, 2nd Main, {o_row['customer']}, Bengaluru 5600{10 + (o_hash % 85)}"
        o_status = o_row["status"]
        service_rating = None
        service_feedback = "Service not yet completed."
        if o_status == "completed":
            service_rating = round(4.4 + (o_hash % 6) * 0.1, 1)
            service_feedback = "Partner arrived on time, diagnosed the issue quickly, and left the workspace clean."
        elif o_status == "in_progress":
            service_rating = round(4.5 + (o_hash % 5) * 0.1, 1)
            service_feedback = "Work currently underway; customer confirmed initial inspection."
        elif o_status == "cancelled":
            service_feedback = "Order was cancelled by the customer prior to dispatch."

        return {
            "entity_type": "order",
            "scenario": dict(sc_row) if sc_row else {"id": scenario_id},
            "service_order": {
                "id": o_row["id"],
                "title": o_row["title"],
                "customer": o_row["customer"],
                "customer_contact_name": contact_name,
                "customer_phone": contact_phone,
                "customer_address": address,
                "lat": o_row["lat"],
                "lng": o_row["lng"],
                "required_skills": json.loads(o_row["required_skills"]),
                "window_start_min": o_row["window_start_min"],
                "window_end_min": o_row["window_end_min"],
                "duration_mins": o_row["duration_mins"],
                "priority": o_row["priority"],
                "status": o_row["status"],
                "service_rating": service_rating,
                "service_feedback": service_feedback,
                "assigned_partner_id": o_row["assigned_partner_id"],
                "scheduled_start_min": o_row["scheduled_start_min"],
                "scheduled_end_min": o_row["scheduled_end_min"],
                "travel_distance_km": o_row["travel_distance_km"],
                "estimated_cost_inr": o_row["estimated_cost_inr"],
            },
            "assigned_partner": assigned_partner,
            "dispatch_config": cfg,
        }


def create_copilot_session_db(
    scenario_id: str, entity_type: str, entity_id: str
) -> dict[str, Any] | None:
    context = build_entity_context_from_db(scenario_id, entity_type, entity_id)
    if not context:
        return None
    session_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO copilot_sessions
            (session_id, scenario_id, entity_type, entity_id, context_snapshot, summary, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                session_id,
                scenario_id,
                entity_type,
                entity_id,
                json.dumps(context),
                None,
                now,
            ),
        )
    return {
        "session_id": session_id,
        "scenario_id": scenario_id,
        "entity_type": entity_type,
        "entity_id": entity_id,
        "context": context,
        "summary": None,
        "created_at": now,
        "conversations": [],
    }


def get_latest_copilot_session_db(
    scenario_id: str, entity_type: str, entity_id: str
) -> dict[str, Any] | None:
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT session_id FROM copilot_sessions
            WHERE scenario_id = ? AND entity_type = ? AND entity_id = ?
            ORDER BY rowid DESC LIMIT 1
            """,
            (scenario_id, entity_type, entity_id),
        ).fetchone()
        if not row:
            return None
    return get_copilot_session_db(row["session_id"])


def list_copilot_sessions_db(
    scenario_id: str, entity_type: str, entity_id: str
) -> list[dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT s.session_id, s.scenario_id, s.entity_type, s.entity_id,
                   s.summary, s.created_at,
                   COUNT(c.conversation_id) AS message_count,
                   MIN(c.question) AS first_question
            FROM copilot_sessions s
            LEFT JOIN copilot_conversations c ON s.session_id = c.session_id
            WHERE s.scenario_id = ? AND s.entity_type = ? AND s.entity_id = ?
            GROUP BY s.session_id
            ORDER BY s.rowid DESC
            """,
            (scenario_id, entity_type, entity_id),
        ).fetchall()
        result = []
        for r in rows:
            item = dict(r)
            if not item["summary"]:
                item["summary"] = (
                    item["first_question"][:70] + ("..." if len(item["first_question"]) > 70 else "")
                    if item["first_question"]
                    else "New empty session"
                )
            result.append(item)
        return result


def update_copilot_session_summary_db(session_id: str, summary: str) -> None:
    with get_connection() as conn:
        conn.execute(
            "UPDATE copilot_sessions SET summary = ? WHERE session_id = ?",
            (summary, session_id),
        )


def get_copilot_session_db(session_id: str) -> dict[str, Any] | None:
    with get_connection() as conn:
        s_row = conn.execute(
            "SELECT * FROM copilot_sessions WHERE session_id = ?",
            (session_id,),
        ).fetchone()
        if not s_row:
            return None
        conv_rows = conn.execute(
            "SELECT * FROM copilot_conversations WHERE session_id = ? ORDER BY rowid ASC",
            (session_id,),
        ).fetchall()
        return {
            "session_id": s_row["session_id"],
            "scenario_id": s_row["scenario_id"],
            "entity_type": s_row["entity_type"],
            "entity_id": s_row["entity_id"],
            "context": json.loads(s_row["context_snapshot"]),
            "summary": s_row["summary"],
            "created_at": s_row["created_at"],
            "conversations": [dict(c) for c in conv_rows],
        }


def add_copilot_conversation_db(
    session_id: str, question: str, answer: str, model: str = "llama3.2"
) -> dict[str, Any]:
    conversation_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO copilot_conversations
            (conversation_id, session_id, question, answer, model, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (conversation_id, session_id, question, answer, model, now),
        )
    return {
        "conversation_id": conversation_id,
        "session_id": session_id,
        "question": question,
        "answer": answer,
        "model": model,
        "created_at": now,
    }


def add_rule_audit_db(
    scenario_id: str,
    recommended_strategy: str,
    previous_config: dict[str, Any],
    new_config: dict[str, Any],
    why_description: str,
    session_id: str | None = None,
    conversation_id: str | None = None,
    updated_by: str = "Supervisor",
) -> dict[str, Any]:
    audit_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO dispatch_rule_audit
            (audit_id, scenario_id, session_id, conversation_id, updated_by, updated_at,
             recommended_strategy, previous_config, new_config, why_description)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                audit_id,
                scenario_id,
                session_id,
                conversation_id,
                updated_by,
                now,
                recommended_strategy,
                json.dumps(previous_config),
                json.dumps(new_config),
                why_description,
            ),
        )
    return {
        "audit_id": audit_id,
        "scenario_id": scenario_id,
        "session_id": session_id,
        "conversation_id": conversation_id,
        "updated_by": updated_by,
        "updated_at": now,
        "recommended_strategy": recommended_strategy,
        "previous_config": previous_config,
        "new_config": new_config,
        "why_description": why_description,
    }


def list_rule_audits_db(scenario_id: str) -> list[dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM dispatch_rule_audit WHERE scenario_id = ? ORDER BY rowid DESC",
            (scenario_id,),
        ).fetchall()
        out = []
        for r in rows:
            item = dict(r)
            item["previous_config"] = json.loads(item["previous_config"])
            item["new_config"] = json.loads(item["new_config"])
            out.append(item)
        return out


def get_cached_strategy_insight_db(
    scenario_id: str,
    algorithm: str,
    is_recommended: bool,
    config_snapshot: dict[str, Any],
    metrics_snapshot: dict[str, Any],
) -> dict[str, Any] | None:
    cfg_json = json.dumps(config_snapshot, sort_keys=True)
    met_json = json.dumps(metrics_snapshot, sort_keys=True)
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT * FROM strategy_insights
            WHERE scenario_id = ? AND algorithm = ? AND is_recommended = ?
              AND config_snapshot = ? AND metrics_snapshot = ?
            ORDER BY rowid DESC LIMIT 1
            """,
            (scenario_id, algorithm, 1 if is_recommended else 0, cfg_json, met_json),
        ).fetchone()
        if not row:
            return None
        return {
            "insight_id": row["insight_id"],
            "scenario_id": row["scenario_id"],
            "algorithm": row["algorithm"],
            "is_recommended": bool(row["is_recommended"]),
            "bullet_points": json.loads(row["bullet_points"]),
            "model": row["model"],
            "created_at": row["created_at"],
            "cached": True,
        }


def save_strategy_insight_db(
    scenario_id: str,
    algorithm: str,
    is_recommended: bool,
    config_snapshot: dict[str, Any],
    metrics_snapshot: dict[str, Any],
    bullet_points: list[str],
    model: str = "llama3.2",
) -> dict[str, Any]:
    insight_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    cfg_json = json.dumps(config_snapshot, sort_keys=True)
    met_json = json.dumps(metrics_snapshot, sort_keys=True)
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO strategy_insights
            (insight_id, scenario_id, algorithm, is_recommended, config_snapshot,
             metrics_snapshot, bullet_points, model, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                insight_id,
                scenario_id,
                algorithm,
                1 if is_recommended else 0,
                cfg_json,
                met_json,
                json.dumps(bullet_points),
                model,
                now,
            ),
        )
    return {
        "insight_id": insight_id,
        "scenario_id": scenario_id,
        "algorithm": algorithm,
        "is_recommended": is_recommended,
        "bullet_points": bullet_points,
        "model": model,
        "created_at": now,
        "cached": False,
    }


def list_strategy_insights_db(scenario_id: str) -> list[dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT insight_id, scenario_id, algorithm, is_recommended, bullet_points, model, created_at
            FROM strategy_insights
            WHERE scenario_id = ?
            ORDER BY created_at DESC, rowid DESC
            """,
            (scenario_id,),
        ).fetchall()
        out = []
        for r in rows:
            item = dict(r)
            item["is_recommended"] = bool(item["is_recommended"])
            item["bullet_points"] = json.loads(item["bullet_points"])
            out.append(item)
        return out
