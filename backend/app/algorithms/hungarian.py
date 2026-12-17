from __future__ import annotations

import time
import numpy as np
from scipy.optimize import linear_sum_assignment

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

INFEASIBLE_COST = 1e6


def run_hungarian(
    technicians: list[Technician],
    requests: list[RepairRequest],
    config: ConstraintsConfig,
) -> AlgorithmResult:
    """
    Batch Optimal Hungarian (Kuhn-Munkres) allocator:
    Solves global minimum-cost bipartite matching across all remaining requests
    and technicians in waves (supporting multi-job technician shifts) using
    dummy 'unassigned' columns so infeasible or low-value pairs are never forced.
    """
    t0 = time.perf_counter()

    states = [TechnicianState.from_technician(tech) for tech in technicians]
    remaining = list(requests)
    assignments: list[Assignment] = []

    while remaining and states:
        n_req = len(remaining)
        n_tech = len(states)

        # Matrix columns: [0..n_tech-1] are real technicians; [n_tech..n_tech+n_req-1] are dummy unassigned slots
        cost_matrix = np.full((n_req, n_tech + n_req), INFEASIBLE_COST, dtype=float)
        eval_cache: dict[tuple[int, int], object] = {}
        feasible_counts = [0] * n_req

        for i, req in enumerate(remaining):
            for j, st in enumerate(states):
                ev = evaluate_assignment(st, req, config)
                eval_cache[(i, j)] = ev
                if ev.feasible:
                    cost_matrix[i, j] = ev.cost_score
                    feasible_counts[i] += 1

            # Diagonal dummy column for leaving request i unassigned in this wave
            sla_map = {
                "emergency": config.sla_penalty_emergency_inr,
                "high": config.sla_penalty_high_inr,
                "normal": config.sla_penalty_normal_inr,
            }
            unassigned_penalty = (
                200.0
                + (sla_map.get(req.priority, config.sla_penalty_normal_inr) / 10.0)
                * (config.priority_weight / 10.0)
            )
            cost_matrix[i, n_tech + i] = unassigned_penalty

        row_ind, col_ind = linear_sum_assignment(cost_matrix)

        matched_req_indices: set[int] = set()
        for r_idx, c_idx in zip(row_ind, col_ind):
            if c_idx < n_tech:
                ev = eval_cache[(r_idx, c_idx)]
                if ev.feasible:
                    req = remaining[r_idx]
                    st = states[c_idx]
                    assignment = apply_assignment(
                        state=st,
                        req=req,
                        ev=ev,
                        alternatives_count=max(0, feasible_counts[r_idx] - 1),
                        strategy_note="Selected via global Hungarian (Kuhn-Munkres) batch optimization.",
                    )
                    assignments.append(assignment)
                    matched_req_indices.add(r_idx)

        if not matched_req_indices:
            break

        remaining = [req for idx, req in enumerate(remaining) if idx not in matched_req_indices]

    unassigned = [
        UnassignedRequest(
            request_id=req.id,
            request_title=req.title,
            priority=req.priority,
            reason=summarize_unassigned_reason(req, states, config),
        )
        for req in remaining
    ]

    runtime_ms = (time.perf_counter() - t0) * 1000.0
    metrics = compute_metrics(technicians, requests, assignments, unassigned, runtime_ms, config)

    return AlgorithmResult(
        algorithm="hungarian",
        label="Hungarian (Global Batch)",
        description=(
            "Uses the Kuhn-Munkres algorithm to evaluate all technician-request pairings "
            "simultaneously and minimize global assignment cost."
        ),
        assignments=assignments,
        unassigned=unassigned,
        metrics=metrics,
    )
