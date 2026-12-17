from __future__ import annotations

import math
from ..constraints import FeasibilityEvaluation, TechnicianState, build_explanation
from ..models import (
    AllocationMetrics,
    Assignment,
    ConstraintsConfig,
    RepairRequest,
    Technician,
    UnassignedRequest,
)


def apply_assignment(
    state: TechnicianState,
    req: RepairRequest,
    ev: FeasibilityEvaluation,
    alternatives_count: int,
    strategy_note: str,
) -> Assignment:
    """Create an Assignment record and advance the technician's state."""
    from_loc = state.current_location
    explanation = build_explanation(
        tech=state.technician,
        req=req,
        ev=ev,
        alternatives_count=alternatives_count,
        strategy_note=strategy_note,
    )

    assignment = Assignment(
        request_id=req.id,
        request_title=req.title,
        customer=req.customer,
        priority=req.priority,
        technician_id=state.technician.id,
        technician_name=state.technician.name,
        scheduled_start_min=ev.scheduled_start_min,
        scheduled_end_min=ev.scheduled_end_min,
        travel_distance_km=ev.travel_km,
        travel_time_mins=ev.travel_mins,
        from_location=from_loc,
        to_location=req.location,
        cost_score=ev.cost_score,
        fuel_cost_inr=ev.fuel_cost_inr,
        labor_cost_inr=ev.labor_cost_inr,
        estimated_cost_inr=ev.estimated_cost_inr,
        explanation=explanation,
    )

    state.current_location = req.location
    state.available_from_min = ev.scheduled_end_min
    state.jobs_assigned += 1

    return assignment


def compute_metrics(
    technicians: list[Technician],
    requests: list[RepairRequest],
    assignments: list[Assignment],
    unassigned: list[UnassignedRequest],
    runtime_ms: float,
    config: ConstraintsConfig | None = None,
) -> AllocationMetrics:
    cfg = config or ConstraintsConfig()
    req_by_id = {r.id: r for r in requests}
    active_requests = [
        r for r in requests if r.status not in ("completed", "cancelled")
    ]
    active_unassigned = [
        u
        for u in unassigned
        if req_by_id.get(u.request_id) is None
        or req_by_id[u.request_id].status not in ("completed", "cancelled")
    ]

    total_requests = len(active_requests)
    assigned_count = len(assignments)
    unassigned_count = len(active_unassigned)
    fulfillment_rate = (assigned_count / total_requests * 100.0) if total_requests else 100.0

    emergency_total = sum(1 for r in active_requests if r.priority == "emergency")
    emergency_fulfilled = sum(1 for a in assignments if a.priority == "emergency")

    total_travel = sum(a.travel_distance_km for a in assignments)
    avg_travel = (total_travel / assigned_count) if assigned_count else 0.0
    total_cost = sum(a.cost_score for a in assignments)

    total_fuel_inr = sum(a.fuel_cost_inr for a in assignments)
    total_labor_inr = sum(a.labor_cost_inr for a in assignments)
    total_operating_inr = sum(a.estimated_cost_inr for a in assignments)

    sla_map = {
        "emergency": cfg.sla_penalty_emergency_inr,
        "high": cfg.sla_penalty_high_inr,
        "normal": cfg.sla_penalty_normal_inr,
    }
    sla_penalty_inr = sum(
        sla_map.get(u.priority, cfg.sla_penalty_normal_inr)
        for u in active_unassigned
    )
    total_with_sla = total_operating_inr + sla_penalty_inr

    revenue_map = {
        "emergency": 2200.0,
        "high": 1500.0,
        "normal": 1100.0,
    }
    total_revenue_inr = sum(
        revenue_map.get(a.priority, 1100.0) for a in assignments
    )
    net_profit_inr = total_revenue_inr - total_with_sla
    profit_margin_pct = (
        (net_profit_inr / total_revenue_inr) * 100.0
        if total_revenue_inr > 0
        else 0.0
    )

    jobs_per_tech = {t.id: 0 for t in technicians}
    for a in assignments:
        jobs_per_tech[a.technician_id] = jobs_per_tech.get(a.technician_id, 0) + 1

    active_techs = sum(1 for count in jobs_per_tech.values() if count > 0)
    utilization = (active_techs / len(technicians) * 100.0) if technicians else 0.0

    counts = list(jobs_per_tech.values())
    if counts:
        mean_jobs = sum(counts) / len(counts)
        variance = sum((c - mean_jobs) ** 2 for c in counts) / len(counts)
        std_dev = math.sqrt(variance)
    else:
        std_dev = 0.0

    return AllocationMetrics(
        total_requests=total_requests,
        assigned_count=assigned_count,
        unassigned_count=unassigned_count,
        fulfillment_rate_pct=round(fulfillment_rate, 1),
        emergency_fulfilled=emergency_fulfilled,
        emergency_total=emergency_total,
        total_travel_km=round(total_travel, 2),
        avg_travel_km=round(avg_travel, 2),
        total_cost_score=round(total_cost, 2),
        fuel_cost_inr=round(total_fuel_inr, 2),
        labor_cost_inr=round(total_labor_inr, 2),
        total_operating_cost_inr=round(total_operating_inr, 2),
        sla_penalty_inr=round(sla_penalty_inr, 2),
        total_cost_with_sla_inr=round(total_with_sla, 2),
        total_revenue_inr=round(total_revenue_inr, 2),
        net_profit_inr=round(net_profit_inr, 2),
        profit_margin_pct=round(profit_margin_pct, 1),
        technician_utilization_pct=round(utilization, 1),
        workload_std_dev=round(std_dev, 2),
        runtime_ms=round(runtime_ms, 3),
    )
