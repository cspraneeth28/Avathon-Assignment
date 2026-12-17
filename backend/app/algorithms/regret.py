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


def run_regret(
    technicians: list[Technician],
    requests: list[RepairRequest],
    config: ConstraintsConfig,
) -> AlgorithmResult:
    """
    Custom Domain Heuristic (Scarcity & Regret-First):
    At each step, computes how much each unassigned request would 'regret' missing
    its best technician (gap between 2nd-best and 1st-best feasible cost, or max
    urgency when only 1 qualified technician exists). Assigns the highest-regret,
    highest-priority request first so rare specialists are never wasted on easy jobs.
    """
    t0 = time.perf_counter()

    states = [TechnicianState.from_technician(tech) for tech in technicians]
    remaining = list(requests)
    assignments: list[Assignment] = []
    unassigned: list[UnassignedRequest] = []

    while remaining:
        scored_requests: list[tuple[float, RepairRequest, list[tuple[TechnicianState, object]]]] = []
        newly_infeasible: list[RepairRequest] = []

        for req in remaining:
            candidates: list[tuple[TechnicianState, object]] = []
            for st in states:
                ev = evaluate_assignment(st, req, config)
                if ev.feasible:
                    candidates.append((st, ev))

            if not candidates:
                newly_infeasible.append(req)
                continue

            candidates.sort(key=lambda item: item[1].cost_score)
            best_cost = candidates[0][1].cost_score

            if len(candidates) == 1:
                # Only 1 technician can handle this request -> maximum scarcity regret
                regret = 500.0
            else:
                second_best_cost = candidates[1][1].cost_score
                regret = second_best_cost - best_cost

            priority_boost = PRIORITY_PENALTY[req.priority] * config.priority_weight * 5.0
            urgency_score = regret + priority_boost
            scored_requests.append((urgency_score, req, candidates))

        for req in newly_infeasible:
            unassigned.append(
                UnassignedRequest(
                    request_id=req.id,
                    request_title=req.title,
                    priority=req.priority,
                    reason=summarize_unassigned_reason(req, states, config),
                )
            )
            remaining.remove(req)

        if not scored_requests:
            break

        scored_requests.sort(key=lambda item: item[0], reverse=True)
        _, chosen_req, candidates = scored_requests[0]
        best_state, best_ev = candidates[0]

        scarcity_note = (
            "Only 1 qualified tech available (scarcity lock)."
            if len(candidates) == 1
            else f"Prioritized by regret heuristic (gap {candidates[1][1].cost_score - best_ev.cost_score:.1f} vs 2nd best)."
        )

        assignment = apply_assignment(
            state=best_state,
            req=chosen_req,
            ev=best_ev,
            alternatives_count=len(candidates) - 1,
            strategy_note=scarcity_note,
        )
        assignments.append(assignment)
        remaining.remove(chosen_req)

    runtime_ms = (time.perf_counter() - t0) * 1000.0
    metrics = compute_metrics(technicians, requests, assignments, unassigned, runtime_ms, config)

    return AlgorithmResult(
        algorithm="regret",
        label="Regret-First (Custom Heuristic)",
        description=(
            "Ranks requests by scarcity and regret (cost gap between best and 2nd-best "
            "technician) so rare-skill jobs are protected from being stranded."
        ),
        assignments=assignments,
        unassigned=unassigned,
        metrics=metrics,
    )
