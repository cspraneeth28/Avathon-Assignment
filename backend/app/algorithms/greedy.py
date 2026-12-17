from __future__ import annotations

import time
from ..constraints import (
    PRIORITY_PENALTY,
    TechnicianState,
    evaluate_assignment,
    summarize_unassigned_reason,
)
from ..models import (
    AlgorithmResult,
    Assignment,
    ConstraintsConfig,
    RepairRequest,
    Technician,
    UnassignedRequest,
)
from .base import apply_assignment, compute_metrics


def run_greedy(
    technicians: list[Technician],
    requests: list[RepairRequest],
    config: ConstraintsConfig,
) -> AlgorithmResult:
    """
    Sequential Greedy allocator:
    Sorts requests by priority (emergency -> high -> normal) then earliest deadline,
    and assigns each to the lowest-cost feasible technician available at that moment.
    """
    t0 = time.perf_counter()

    states = [TechnicianState.from_technician(tech) for tech in technicians]
    ordered_requests = sorted(
        requests,
        key=lambda r: (-PRIORITY_PENALTY[r.priority], r.window_end_min, r.window_start_min),
    )

    assignments: list[Assignment] = []
    unassigned: list[UnassignedRequest] = []

    for req in ordered_requests:
        feasible_candidates: list[tuple[TechnicianState, object]] = []
        for st in states:
            ev = evaluate_assignment(st, req, config)
            if ev.feasible:
                feasible_candidates.append((st, ev))

        if not feasible_candidates:
            unassigned.append(
                UnassignedRequest(
                    request_id=req.id,
                    request_title=req.title,
                    priority=req.priority,
                    reason=summarize_unassigned_reason(req, states, config),
                )
            )
            continue

        feasible_candidates.sort(key=lambda item: item[1].cost_score)
        best_state, best_ev = feasible_candidates[0]
        assignment = apply_assignment(
            state=best_state,
            req=req,
            ev=best_ev,
            alternatives_count=len(feasible_candidates) - 1,
            strategy_note="Selected as lowest immediate cost in sequential greedy pass.",
        )
        assignments.append(assignment)

    runtime_ms = (time.perf_counter() - t0) * 1000.0
    metrics = compute_metrics(technicians, requests, assignments, unassigned, runtime_ms, config)

    return AlgorithmResult(
        algorithm="greedy",
        label="Greedy (Priority + Nearest)",
        description=(
            "Processes requests one-by-one in priority/deadline order and picks the "
            "lowest-cost feasible technician immediately."
        ),
        assignments=assignments,
        unassigned=unassigned,
        metrics=metrics,
    )
