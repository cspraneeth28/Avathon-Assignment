from __future__ import annotations

import json
import random
import re
from typing import Any

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from .algorithms import run_greedy, run_hungarian, run_regret
from .mcp_server import execute_mcp_tool, get_ollama_tool_schemas
from .db import (
    add_copilot_conversation_db,
    add_rule_audit_db,
    create_copilot_session_db,
    delete_order_db,
    delete_partner_db,
    get_config_db,
    get_cached_strategy_insight_db,
    get_connection,
    get_copilot_session_db,
    get_latest_copilot_session_db,
    get_saved_assignments_db,
    get_scenario_from_db,
    init_db,
    insert_order,
    insert_partner,
    list_copilot_sessions_db,
    list_rule_audits_db,
    list_scenarios_from_db,
    list_strategy_insights_db,
    reset_scenario_db,
    save_assignments_db,
    save_config_db,
    save_strategy_insight_db,
    update_copilot_session_summary_db,
    update_order_db,
    update_partner_db,
)
from .models import (
    CompareRequest,
    CompareResponse,
    ConstraintsConfig,
    CopilotMessageRequest,
    CopilotSessionCreate,
    Location,
    RepairRequest,
    RuleAuditApplyRequest,
    Scenario,
    StrategyInsightRequest,
    SyncRequest,
    SyncResponse,
    Technician,
)

init_db()

app = FastAPI(
    title="Gotcha! — Field Service Resource Allocation Engine",
    version="2.0.0",
    description="SQLite-backed Field Service dispatch engine comparing Greedy, Hungarian, and Regret-First algorithms.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/scenarios", response_model=list[Scenario])
def list_scenarios() -> list[Scenario]:
    return list_scenarios_from_db()


@app.get("/api/scenarios/{scenario_id}", response_model=Scenario)
def get_scenario(scenario_id: str) -> Scenario:
    scenario = get_scenario_from_db(scenario_id)
    if not scenario:
        raise HTTPException(status_code=404, detail=f"Scenario '{scenario_id}' not found")
    return scenario


@app.get("/api/scenarios/{scenario_id}/state")
def get_scenario_state(scenario_id: str) -> dict[str, Any]:
    scenario = get_scenario_from_db(scenario_id)
    if not scenario:
        raise HTTPException(status_code=404, detail=f"Scenario '{scenario_id}' not found")
    return {
        "scenario": scenario,
        "config": get_config_db(scenario_id),
        "saved_assignments": get_saved_assignments_db(scenario_id),
    }


@app.post("/api/scenarios/{scenario_id}/partners", response_model=Technician)
def create_partner(scenario_id: str, tech: Technician) -> Technician:
    with get_connection() as conn:
        insert_partner(conn, scenario_id, tech)
    return tech


@app.put("/api/partners/{partner_id}", response_model=Technician)
def update_partner(partner_id: str, tech: Technician) -> Technician:
    update_partner_db(partner_id, tech)
    return tech


@app.delete("/api/partners/{partner_id}")
def delete_partner(partner_id: str) -> dict[str, str]:
    delete_partner_db(partner_id)
    return {"deleted": partner_id}


@app.post("/api/scenarios/{scenario_id}/orders", response_model=RepairRequest)
def create_order(scenario_id: str, req: RepairRequest) -> RepairRequest:
    with get_connection() as conn:
        insert_order(conn, scenario_id, req)
    return req


@app.put("/api/orders/{order_id}", response_model=RepairRequest)
def update_order(order_id: str, req: RepairRequest) -> RepairRequest:
    update_order_db(order_id, req)
    return req


@app.delete("/api/orders/{order_id}")
def delete_order(order_id: str) -> dict[str, str]:
    delete_order_db(order_id)
    return {"deleted": order_id}


@app.put("/api/scenarios/{scenario_id}/config", response_model=ConstraintsConfig)
def update_config(scenario_id: str, config: ConstraintsConfig) -> ConstraintsConfig:
    save_config_db(scenario_id, config)
    return config


@app.get("/api/scenarios/{scenario_id}/rules/audit")
def get_rule_audits(scenario_id: str) -> list[dict[str, Any]]:
    return list_rule_audits_db(scenario_id)


@app.post("/api/scenarios/{scenario_id}/rules/apply")
def apply_suggested_rules(
    scenario_id: str, payload: RuleAuditApplyRequest
) -> dict[str, Any]:
    previous = get_config_db(scenario_id).model_dump()
    save_config_db(scenario_id, payload.config)
    audit = add_rule_audit_db(
        scenario_id=scenario_id,
        recommended_strategy=payload.recommended_strategy,
        previous_config=previous,
        new_config=payload.config.model_dump(),
        why_description=payload.why_description,
        session_id=payload.session_id,
        conversation_id=payload.conversation_id,
        updated_by=payload.updated_by,
    )
    return {
        "config": payload.config.model_dump(),
        "audit": audit,
        "recommended_strategy": payload.recommended_strategy,
    }


@app.post("/api/scenarios/{scenario_id}/reset")
def reset_scenario(scenario_id: str) -> dict[str, Any]:
    scenario = reset_scenario_db(scenario_id)
    if not scenario:
        raise HTTPException(status_code=404, detail=f"Scenario '{scenario_id}' not found")
    return {
        "scenario": scenario,
        "config": get_config_db(scenario_id),
        "saved_assignments": {},
    }


@app.post("/api/allocate/compare", response_model=CompareResponse)
def compare_algorithms(payload: CompareRequest) -> CompareResponse:
    greedy_res = run_greedy(payload.technicians, payload.requests, payload.config)
    hungarian_res = run_hungarian(payload.technicians, payload.requests, payload.config)
    regret_res = run_regret(payload.technicians, payload.requests, payload.config)

    results = [greedy_res, hungarian_res, regret_res]

    best_fulfillment = max(
        results, key=lambda r: (r.metrics.fulfillment_rate_pct, -r.metrics.total_travel_km)
    )
    lowest_travel = min(
        [r for r in results if r.metrics.assigned_count > 0] or results,
        key=lambda r: r.metrics.total_travel_km,
    )
    fastest = min(results, key=lambda r: r.metrics.runtime_ms)
    lowest_inr = min(results, key=lambda r: r.metrics.total_cost_with_sla_inr)

    summary = {
        "best_fulfillment": f"{best_fulfillment.label} ({best_fulfillment.metrics.fulfillment_rate_pct}%)",
        "lowest_travel": f"{lowest_travel.label} ({lowest_travel.metrics.total_travel_km} km)",
        "lowest_inr_cost": f"{lowest_inr.label} (₹{lowest_inr.metrics.total_cost_with_sla_inr:,.0f})",
        "fastest": f"{fastest.label} ({fastest.metrics.runtime_ms} ms)",
    }

    return CompareResponse(results=results, summary=summary)


@app.post("/api/scenarios/{scenario_id}/assign", response_model=CompareResponse)
def assign_and_persist(scenario_id: str, algorithm: str = "hungarian") -> CompareResponse:
    scenario = get_scenario_from_db(scenario_id)
    if not scenario:
        raise HTTPException(status_code=404, detail=f"Scenario '{scenario_id}' not found")
    config = get_config_db(scenario_id)
    comp = compare_algorithms(
        CompareRequest(
            technicians=scenario.technicians,
            requests=scenario.requests,
            config=config,
        )
    )
    chosen = next(
        (r for r in comp.results if r.algorithm == algorithm),
        comp.results[0],
    )
    save_assignments_db(
        scenario_id,
        [a.model_dump() for a in chosen.assignments],
    )
    assigned_tech_ids = {a.technician_id for a in chosen.assignments}
    if assigned_tech_ids:
        with get_connection() as conn:
            for tid in assigned_tech_ids:
                conn.execute(
                    "UPDATE partners SET status = 'on_job' WHERE id = ? AND status = 'available'",
                    (tid,),
                )
    return comp


LIVE_ORDER_POOL = [
    ("AC Compressor Noise", "Prestige Shantiniketan, Whitefield", 12.9896, 77.7285, ["HVAC"], "high"),
    ("MCB Tripping Repeatedly", "Brigade Gateway, Rajajinagar", 13.0112, 77.5548, ["Electrical"], "emergency"),
    ("Kitchen Sink Pipe Leak", "Koramangala 6th Block", 12.9385, 77.6228, ["Plumbing"], "normal"),
    ("Office Wi-Fi Dead Zone", "Embassy GolfLinks, Domlur", 12.9563, 77.6433, ["Networking"], "high"),
    ("Chiller Fan Replacement", "RMZ Ecoworld, Bellandur", 12.9212, 77.6845, ["HVAC", "Electrical"], "emergency"),
    ("Geyser Thermostat Fault", "HSR Sector 1", 12.9145, 77.6410, ["Plumbing", "Electrical"], "normal"),
]


@app.post("/api/sync", response_model=SyncResponse)
def sync_dispatch(payload: SyncRequest) -> SyncResponse:
    """Simulate a live field-ops sync in memory."""
    updated_techs = [t.model_copy(deep=True) for t in payload.technicians]
    updated_reqs = [r.model_copy(deep=True) for r in payload.requests]
    msg = _apply_sync_tick(updated_techs, updated_reqs)
    return SyncResponse(technicians=updated_techs, requests=updated_reqs, message=msg)


@app.post("/api/scenarios/{scenario_id}/sync", response_model=SyncResponse)
def sync_scenario_db(scenario_id: str) -> SyncResponse:
    """Simulate a live field-ops sync and persist all changes to SQLite."""
    scenario = get_scenario_from_db(scenario_id)
    if not scenario:
        raise HTTPException(status_code=404, detail=f"Scenario '{scenario_id}' not found")

    updated_techs = [t.model_copy(deep=True) for t in scenario.technicians]
    updated_reqs = [r.model_copy(deep=True) for r in scenario.requests]
    msg = _apply_sync_tick(updated_techs, updated_reqs)

    with get_connection() as conn:
        for t in updated_techs:
            conn.execute(
                "UPDATE partners SET status = ? WHERE id = ?",
                (t.status, t.id),
            )
        for r in updated_reqs:
            row = conn.execute(
                "SELECT status, assigned_partner_id, estimated_cost_inr FROM service_orders WHERE id = ?",
                (r.id,),
            ).fetchone()
            if row:
                prev_status = row["status"]
                conn.execute(
                    "UPDATE service_orders SET status = ? WHERE id = ?",
                    (r.status, r.id),
                )
                if (
                    prev_status != "completed"
                    and r.status == "completed"
                    and row["assigned_partner_id"]
                ):
                    conn.execute(
                        """
                        INSERT OR IGNORE INTO partner_job_history
                        (id, partner_id, order_id, service_title, customer_name, area, completed_date, rating, on_time, supervisor_note, earnings_inr)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            f"HIST-{r.id}",
                            row["assigned_partner_id"],
                            r.id,
                            r.title,
                            r.customer,
                            "Bengaluru",
                            "Today",
                            4.8,
                            1,
                            f"Completed {r.title} at {r.customer} on schedule.",
                            float(row["estimated_cost_inr"] or 850.0),
                        ),
                    )
            else:
                insert_order(conn, scenario_id, r)

    # Recompute and persist INR cost for active assigned orders under current config
    config = get_config_db(scenario_id)
    comp = compare_algorithms(
        CompareRequest(
            technicians=updated_techs,
            requests=updated_reqs,
            config=config,
        )
    )
    best_res = next(
        (r for r in comp.results if r.algorithm == "hungarian"),
        comp.results[0],
    )
    save_assignments_db(
        scenario_id,
        [a.model_dump() for a in best_res.assignments],
    )

    return SyncResponse(technicians=updated_techs, requests=updated_reqs, message=msg)


def _apply_sync_tick(
    updated_techs: list[Technician], updated_reqs: list[RepairRequest]
) -> str:
    tech_updates = 0
    for tech in updated_techs:
        if tech.status == "on_job":
            tech.status = "available"
            tech_updates += 1
            break
    else:
        for tech in updated_techs:
            if tech.status == "available":
                tech.status = "on_job"
                tech_updates += 1
                break

    order_updates = 0
    for req in updated_reqs:
        if req.status == "in_progress":
            req.status = "completed"
            order_updates += 1
            break

    for req in updated_reqs:
        if req.status == "new":
            req.status = "in_progress"
            order_updates += 1
            break

    title, customer, lat, lng, skills, priority = random.choice(LIVE_ORDER_POOL)
    new_id = f"AWB-{random.randint(100000, 999999)}"
    new_order = RepairRequest(
        id=new_id,
        title=title,
        customer=customer,
        location=Location(lat=lat, lng=lng),
        required_skills=skills,
        window_start_min=540,
        window_end_min=780,
        duration_mins=60 * len(skills),
        priority=priority,
        status="new",
    )
    updated_reqs.insert(0, new_order)

    return (
        f"Synced to DB: +1 new order ({new_order.title}), "
        f"{order_updates} order status updated, {tech_updates} partner status updated."
    )


OLLAMA_URL = "http://127.0.0.1:11434/api/chat"
OLLAMA_MODEL = "llama3.2"


def _summarize_session_with_ollama(session: dict[str, Any]) -> str:
    convs = session.get("conversations", [])
    if not convs:
        return "Empty session"
    transcript = "\n".join(
        f"Q: {c['question']}\nA: {c['answer']}" for c in convs[:6]
    )
    try:
        resp = httpx.post(
            OLLAMA_URL,
            json={
                "model": OLLAMA_MODEL,
                "messages": [
                    {
                        "role": "system",
                        "content": "Summarize this supervisor support chat in ONE short phrase (max 10 words). Do not use quotes.",
                    },
                    {"role": "user", "content": transcript},
                ],
                "stream": False,
            },
            timeout=15.0,
        )
        resp.raise_for_status()
        text = resp.json().get("message", {}).get("content", "").strip()
        if text:
            return text[:100]
    except Exception:
        pass
    first_q = convs[0]["question"]
    return first_q[:70] + ("..." if len(first_q) > 70 else "")


@app.get("/api/copilot/sessions")
def list_copilot_sessions(
    scenario_id: str, entity_type: str, entity_id: str
) -> list[dict[str, Any]]:
    return list_copilot_sessions_db(scenario_id, entity_type, entity_id)


@app.post("/api/copilot/sessions")
def create_copilot_session(payload: CopilotSessionCreate) -> dict[str, Any]:
    if payload.previous_session_id:
        prev = get_copilot_session_db(payload.previous_session_id)
        if prev and prev.get("conversations") and not prev.get("summary"):
            summary = _summarize_session_with_ollama(prev)
            update_copilot_session_summary_db(payload.previous_session_id, summary)

    if not payload.force_new:
        existing = get_latest_copilot_session_db(
            scenario_id=payload.scenario_id,
            entity_type=payload.entity_type,
            entity_id=payload.entity_id,
        )
        if existing:
            return existing

    session = create_copilot_session_db(
        scenario_id=payload.scenario_id,
        entity_type=payload.entity_type,
        entity_id=payload.entity_id,
    )
    if not session:
        raise HTTPException(
            status_code=404,
            detail=f"{payload.entity_type} '{payload.entity_id}' not found in DB",
        )
    return session


@app.get("/api/copilot/sessions/{session_id}")
def get_copilot_session(session_id: str) -> dict[str, Any]:
    session = get_copilot_session_db(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Copilot session not found")
    return session


@app.get("/api/mcp/tools")
async def list_registered_mcp_tools() -> list[dict[str, Any]]:
    return await get_ollama_tool_schemas()


@app.get("/api/scenarios/{scenario_id}/insights")
def get_scenario_insights(scenario_id: str) -> list[dict[str, Any]]:
    return list_strategy_insights_db(scenario_id)


@app.post("/api/scenarios/{scenario_id}/insights")
async def generate_strategy_insight(
    scenario_id: str, payload: StrategyInsightRequest
) -> dict[str, Any]:
    scenario = get_scenario_from_db(scenario_id)
    if not scenario:
        raise HTTPException(status_code=404, detail=f"Scenario '{scenario_id}' not found")

    cfg = get_config_db(scenario_id).model_dump()
    # Normalize metrics for stable caching (exclude runtime_ms jitter)
    stable_metrics = {
        k: v for k, v in payload.metrics.items() if k != "runtime_ms"
    }
    stable_metrics["analysis_v"] = 2
    cached = get_cached_strategy_insight_db(
        scenario_id=scenario_id,
        algorithm=payload.algorithm,
        is_recommended=payload.is_recommended,
        config_snapshot=cfg,
        metrics_snapshot=stable_metrics,
    )
    if cached:
        return cached

    strategy_names = {
        "hungarian": "Smart Batch Plan",
        "regret": "Specialist-First Plan",
        "greedy": "Quick Nearest Plan",
    }

    # Run live comparison to extract exact unassigned reasons & recommended winner
    comp = compare_algorithms(
        CompareRequest(
            technicians=scenario.technicians,
            requests=scenario.requests,
            config=ConstraintsConfig(**cfg),
        )
    )
    this_res = next((r for r in comp.results if r.algorithm == payload.algorithm), comp.results[0])
    rec_res = max(
        comp.results,
        key=lambda r: (r.metrics.fulfillment_rate_pct, -r.metrics.total_cost_with_sla_inr),
    )

    active_unassigned = [
        {"order": u.request_title, "priority": u.priority, "reason": u.reason}
        for u in this_res.unassigned
        if not any(
            r.id == u.request_id and r.status in ("completed", "cancelled")
            for r in scenario.requests
        )
    ]

    partners_summary = [
        {
            "name": t.name,
            "status": t.status,
            "skills": t.skills,
            "max_jobs": t.max_jobs,
        }
        for t in scenario.technicians
    ]

    profit_diff = round(
        this_res.metrics.net_profit_inr - rec_res.metrics.net_profit_inr, 2
    )
    cost_diff = round(
        this_res.metrics.total_operating_cost_inr
        - rec_res.metrics.total_operating_cost_inr,
        2,
    )
    km_diff = round(
        this_res.metrics.total_travel_km - rec_res.metrics.total_travel_km, 2
    )
    cov_diff = this_res.metrics.assigned_count - rec_res.metrics.assigned_count

    rec_instruction = (
        f"This plan IS RECOMMENDED over the other strategies. Write a prospective, analytical pre-dispatch evaluation explaining WHY {strategy_names.get(payload.algorithm, payload.algorithm)} is projected to outperform the alternatives using the exact orders, partner skills/limits, dispatch rules, and ₹ numbers below."
        if payload.is_recommended
        else f"This plan was NOT RECOMMENDED because {strategy_names[rec_res.algorithm]} is projected to perform better. Write a prospective, analytical comparison explaining specifically WHY {strategy_names.get(payload.algorithm, payload.algorithm)} is not better than {strategy_names[rec_res.algorithm]} (citing the exact differences in net profit ₹, operating cost ₹, driving km, missed orders, or SLA penalties ₹)."
    )

    total_travel_mins = sum(a.travel_time_mins for a in this_res.assignments)
    avg_travel_mins = (
        round(total_travel_mins / len(this_res.assignments), 1)
        if this_res.assignments
        else 0.0
    )
    total_service_mins = sum(
        a.scheduled_end_min - a.scheduled_start_min for a in this_res.assignments
    )
    earliest_start = (
        min(a.scheduled_start_min for a in this_res.assignments)
        if this_res.assignments
        else None
    )
    latest_finish = (
        max(a.scheduled_end_min for a in this_res.assignments)
        if this_res.assignments
        else None
    )

    def _fmt_min(m: int | None) -> str:
        if m is None:
            return "N/A"
        h24, rem = divmod(m, 60)
        ampm = "PM" if h24 >= 12 else "AM"
        h12 = 12 if h24 % 12 == 0 else h24 % 12
        return f"{h12}:{rem:02d} {ampm}"

    partner_breakdown = {}
    for a in this_res.assignments:
        entry = partner_breakdown.setdefault(
            a.technician_name, {"jobs": 0, "km": 0.0, "travel_mins": 0, "cost_inr": 0.0}
        )
        entry["jobs"] += 1
        entry["km"] = round(entry["km"] + a.travel_distance_km, 2)
        entry["travel_mins"] += a.travel_time_mins
        entry["cost_inr"] = round(entry["cost_inr"] + a.estimated_cost_inr, 2)

    prompt_context = {
        "This Plan": strategy_names.get(payload.algorithm, payload.algorithm),
        "This Plan Report": {
            "covered": f"{this_res.metrics.assigned_count}/{this_res.metrics.total_requests} ({this_res.metrics.fulfillment_rate_pct}%)",
            "emergencies": f"{this_res.metrics.emergency_fulfilled}/{this_res.metrics.emergency_total}",
            "total_drive_km": this_res.metrics.total_travel_km,
            "avg_drive_km_per_job": this_res.metrics.avg_travel_km,
            "total_road_travel_mins": total_travel_mins,
            "avg_road_travel_mins_per_job": avg_travel_mins,
            "total_service_hours": round(total_service_mins / 60.0, 1),
            "shift_span": f"{_fmt_min(earliest_start)} to {_fmt_min(latest_finish)}",
            "fuel_cost_inr": this_res.metrics.fuel_cost_inr,
            "labor_cost_inr": this_res.metrics.labor_cost_inr,
            "operating_cost_inr": this_res.metrics.total_operating_cost_inr,
            "sla_penalty_inr": this_res.metrics.sla_penalty_inr,
            "total_revenue_inr": this_res.metrics.total_revenue_inr,
            "net_profit_inr": this_res.metrics.net_profit_inr,
            "profit_margin_pct": this_res.metrics.profit_margin_pct,
            "team_utilization_pct": this_res.metrics.technician_utilization_pct,
        },
        "Partner Breakdown": partner_breakdown,
        "Orders Missed by This Plan": active_unassigned,
        "Recommended Plan": {
            "name": strategy_names[rec_res.algorithm],
            "covered": f"{rec_res.metrics.assigned_count}/{rec_res.metrics.total_requests} ({rec_res.metrics.fulfillment_rate_pct}%)",
            "drive_km": rec_res.metrics.total_travel_km,
            "operating_cost_inr": rec_res.metrics.total_operating_cost_inr,
            "sla_penalty_inr": rec_res.metrics.sla_penalty_inr,
            "net_profit_inr": rec_res.metrics.net_profit_inr,
        },
        "Delta vs Recommended Plan": {
            "coverage_diff_jobs": cov_diff,
            "drive_km_diff": km_diff,
            "operating_cost_diff_inr": cost_diff,
            "net_profit_diff_inr": profit_diff,
        },
        "Active Dispatch Rules": {
            "travel_weight": cfg["travel_weight"],
            "priority_weight": cfg["priority_weight"],
            "balance_weight": cfg["balance_weight"],
            "max_travel_km": cfg["max_travel_km"],
            "speed_kmh": cfg["speed_kmh"],
            "fuel_rate_per_km_inr": cfg["fuel_rate_per_km"],
            "base_hourly_rate_inr": cfg["base_hourly_rate"],
            "skill_premium_per_skill_inr": cfg["skill_premium_per_skill"],
        },
        "Partners": partners_summary,
    }

    bullet_guidance = (
        "- Sentence(s) stating why this plan is recommended over the alternatives (projected coverage, emergencies, and net profit advantage in ₹).\n"
        "- Sentence(s) analyzing projected order and emergency coverage, and noting that zero critical orders would be missed (or naming any unassigned ones).\n"
        "- Sentence(s) analyzing projected driving distance (km), average km per job, estimated road travel minutes, service hours, and shift span.\n"
        "- Sentence(s) analyzing projected revenue in ₹, fuel cost in ₹, labor cost in ₹, SLA penalty in ₹, and net profit in ₹ and %.\n"
        "- Sentence(s) analyzing how workload would be balanced across the named partners under the current dispatch rules."
        if payload.is_recommended
        else f"- Sentence(s) stating directly why this plan is NOT recommended compared to {strategy_names[rec_res.algorithm]} (citing the exact net profit ₹, operating cost ₹, km, or coverage gap).\n"
        f"- Sentence(s) comparing projected coverage and emergencies against {strategy_names[rec_res.algorithm]}, and naming any orders this plan would miss and why.\n"
        f"- Sentence(s) analyzing projected driving distance (km), road travel minutes, and shift span compared to {strategy_names[rec_res.algorithm]}.\n"
        f"- Sentence(s) analyzing projected revenue in ₹, fuel cost in ₹, labor cost in ₹, SLA penalty in ₹, and why net profit in ₹ is lower or cost is higher than {strategy_names[rec_res.algorithm]}.\n"
        f"- Sentence(s) analyzing how partner assignments under this plan would differ from {strategy_names[rec_res.algorithm]} and summarizing why {strategy_names[rec_res.algorithm]} is the better choice."
    )

    system_prompt = (
        "You are Gotcha! AI Advisor writing a pre-dispatch analytical comparison for a Bengaluru field-service supervisor BEFORE any partners are assigned. "
        f"{rec_instruction}\n"
        "CRITICAL TENSE RULE: This is a forecast/simulation before dispatch. ALWAYS use analytical, prospective phrasing ('would cover', 'projects', 'estimates', 'would cost', 'if selected'). NEVER write in past tense as if jobs were already attended, completed, or driven.\n"
        "Write 5 complete bullet points, each starting with '- ' and containing 1 to 2 full descriptive sentences (NO heading-only lines, NO colons at the end of a line, NO sub-bullets, NO markdown **):\n"
        f"{bullet_guidance}\n"
        "NEVER mention 'database', 'JSON', or 'schema'.\n\n"
        f"{json.dumps(prompt_context, indent=2)}"
    )

    try:
        async with httpx.AsyncClient(timeout=180.0) as client:
            resp = await client.post(
                OLLAMA_URL,
                json={
                    "model": OLLAMA_MODEL,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {
                            "role": "user",
                            "content": f"Explain the {strategy_names.get(payload.algorithm, payload.algorithm)} in detailed bullet points.",
                        },
                    ],
                    "options": {"num_predict": 300},
                    "stream": False,
                },
            )
            resp.raise_for_status()
            raw = resp.json().get("message", {}).get("content", "").strip()
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Ollama ({OLLAMA_MODEL}) insight error: {type(exc).__name__}: {exc}",
        ) from exc

    bullets = []
    for raw_line in raw.splitlines():
        s = raw_line.strip()
        if not s:
            continue
        cleaned = s.lstrip("-•*0123456789. ").replace("**", "").strip()
        # Skip empty or heading-only lines like "Coverage & Emergencies:"
        if not cleaned or cleaned.endswith(":"):
            continue
        if len(cleaned) > 15:
            bullets.append(cleaned)
    bullets = bullets[:5]

    return save_strategy_insight_db(
        scenario_id=scenario_id,
        algorithm=payload.algorithm,
        is_recommended=payload.is_recommended,
        config_snapshot=cfg,
        metrics_snapshot=stable_metrics,
        bullet_points=bullets,
        model=OLLAMA_MODEL,
    )


def _extract_suggested_rules(
    raw_answer: str, scenario_id: str
) -> tuple[str, dict[str, Any] | None]:
    # Match triple-backtick, single-backtick label, or bare JSON containing recommended_strategy
    patterns = [
        r"```(?:suggested_rules|json)?\s*(\{.*?\})\s*```",
        r"`?suggested_rules`?\s*(\{.*\})",
        r'(\{\s*"recommended_strategy".*\})',
    ]
    match = None
    for pat in patterns:
        match = re.search(pat, raw_answer, re.S)
        if match:
            break
    if not match:
        return raw_answer, None

    clean_answer = (raw_answer[: match.start()] + raw_answer[match.end() :]).strip()
    clean_answer = re.sub(r"(?:Here(?:'s| is) (?:an |the )?updated configuration:?\s*)$", "", clean_answer, flags=re.I).strip()
    try:
        parsed = json.loads(match.group(1))
        strategy = parsed.get("recommended_strategy", "hungarian")
        if strategy not in ("hungarian", "regret", "greedy"):
            strategy = "hungarian"
        base_cfg = get_config_db(scenario_id).model_dump()
        suggested_cfg = parsed.get("config") or {}
        merged = {**base_cfg}
        for k, v in suggested_cfg.items():
            if k in merged and isinstance(v, (int, float)):
                merged[k] = float(v)
        validated = ConstraintsConfig(**merged).model_dump()
        why = parsed.get("why_description") or "Optimized based on supervisor's goal."
        return clean_answer or "Here are the recommended dispatch rule updates:", {
            "recommended_strategy": strategy,
            "config": validated,
            "why_description": why,
        }
    except Exception:
        return raw_answer, None


@app.post("/api/copilot/sessions/{session_id}/messages")
async def ask_copilot(session_id: str, payload: CopilotMessageRequest) -> dict[str, Any]:
    session = get_copilot_session_db(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Copilot session not found")

    is_rules = session.get("entity_type") == "rules"
    if is_rules:
        system_prompt = (
            "You are Gotcha! Copilot, a strategic operations advisor speaking to the Supervisor. "
            "Based on the scenario's partners, service orders, and current dispatch rules below, "
            "recommend the best strategy ('hungarian', 'regret', or 'greedy' — or use the strategy the supervisor explicitly requested) "
            "and suggest concrete parameter values for the dispatch rules.\n"
            "IMPORTANT RULES:\n"
            "1. NEVER mention 'database', 'JSON', 'schema', or internal variable names in your explanation.\n"
            "2. Explain clearly in plain English why this strategy and these parameter values fit the supervisor's goal.\n"
            "3. At the VERY END of your reply, ALWAYS include a ```suggested_rules``` block with exact keys so the supervisor can apply them in one click:\n"
            "```suggested_rules\n"
            '{"recommended_strategy": "hungarian", "why_description": "One concise sentence explaining why these rules fit the supervisor request.", "config": {"travel_weight": 2.0, "priority_weight": 15.0, "balance_weight": 2.0, "max_travel_km": 40.0, "speed_kmh": 35.0, "fuel_rate_per_km": 5.0, "base_hourly_rate": 250.0, "skill_premium_per_skill": 100.0, "emergency_bonus_inr": 300.0, "consumables_per_job_inr": 100.0, "sla_penalty_emergency_inr": 2500.0}}\n'
            "```\n\n"
            f"{json.dumps(session['context'], indent=2)}"
        )
    else:
        system_prompt = (
            "You are Gotcha! Copilot, a polite, professional operations assistant. "
            "The user chatting with you is ALWAYS the **Supervisor** (Operations Manager), NEVER the field partner or customer. "
            "Address the user as 'Supervisor' when greeting, and always refer to the partner or customer in the third person (he/she/they or by name). "
            "Answer clearly and concisely in natural, everyday business language using the details below (and use your registered MCP tools if you need additional partner, order, or ₹ cost details). "
            "IMPORTANT RULES:\n"
            "1. NEVER mention 'database', 'context', 'JSON', 'fields', 'schema', 'records', 'null', or internal variable names.\n"
            "2. Convert any minute-of-day numbers (e.g. 480 = 8:00 AM, 1020 = 5:00 PM) into 12-hour AM/PM format.\n"
            "3. Format all currency in Indian Rupees (₹).\n"
            "4. Use the Past Order Performance & Notes and Today's Assigned Orders to answer questions about past jobs, ratings, and supervisor notes.\n\n"
            f"{json.dumps(session['context'], indent=2)}"
        )

    messages: list[dict[str, Any]] = [{"role": "system", "content": system_prompt}]
    for turn in session["conversations"]:
        messages.append({"role": "user", "content": turn["question"]})
        messages.append({"role": "assistant", "content": turn["answer"]})
    messages.append({"role": "user", "content": payload.question})

    tools = [] if is_rules else await get_ollama_tool_schemas()

    try:
        raw_answer = ""
        async with httpx.AsyncClient(timeout=90.0) as client:
            for _ in range(4):
                req_body: dict[str, Any] = {
                    "model": OLLAMA_MODEL,
                    "messages": messages,
                    "options": {"num_predict": 600 if is_rules else 320},
                    "stream": False,
                }
                if tools:
                    req_body["tools"] = tools
                async with httpx.AsyncClient(timeout=180.0) as client2:
                    resp = await client2.post(OLLAMA_URL, json=req_body)
                resp.raise_for_status()
                msg = resp.json().get("message", {})
                tool_calls = msg.get("tool_calls") or []
                if tool_calls:
                    messages.append(msg)
                    for tc in tool_calls:
                        fn = tc.get("function", {})
                        t_name = fn.get("name", "")
                        t_args = fn.get("arguments") or {}
                        if isinstance(t_args, str):
                            t_args = json.loads(t_args)
                        tool_result = await execute_mcp_tool(t_name, t_args)
                        messages.append({"role": "tool", "content": tool_result})
                    continue
                raw_answer = (msg.get("content") or "").strip()
                break
        if not raw_answer:
            raw_answer = "No response received from llama3.2."
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Ollama ({OLLAMA_MODEL}) error: {type(exc).__name__}: {exc}",
        ) from exc

    suggested_plan = None
    final_answer = raw_answer
    if is_rules:
        final_answer, suggested_plan = _extract_suggested_rules(
            raw_answer, session["scenario_id"]
        )

    saved_turn = add_copilot_conversation_db(
        session_id=session_id,
        question=payload.question,
        answer=final_answer,
        model=OLLAMA_MODEL,
    )
    saved_turn["suggested_plan"] = suggested_plan
    return saved_turn
