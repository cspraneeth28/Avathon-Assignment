from __future__ import annotations

from dataclasses import dataclass
from .geometry import estimate_travel_mins, format_minutes, haversine_km
from .models import ConstraintsConfig, Location, Priority, RepairRequest, Technician

PRIORITY_PENALTY: dict[Priority, float] = {
    "emergency": 3.0,
    "high": 2.0,
    "normal": 1.0,
}

# Used as priority bonus reduction when scoring feasible assignments
PRIORITY_URGENCY_MULTIPLIER: dict[Priority, float] = {
    "emergency": 3.0,
    "high": 1.8,
    "normal": 1.0,
}


@dataclass
class TechnicianState:
    technician: Technician
    current_location: Location
    available_from_min: int
    jobs_assigned: int = 0

    @classmethod
    def from_technician(cls, tech: Technician) -> "TechnicianState":
        # If technician is currently on a job, they free up 60 mins after shift start
        initial_avail = (
            tech.shift_start_min + 60
            if tech.status == "on_job"
            else tech.shift_start_min
        )
        return cls(
            technician=tech,
            current_location=tech.location,
            available_from_min=initial_avail,
            jobs_assigned=0,
        )


@dataclass
class FeasibilityEvaluation:
    feasible: bool
    rejection_reason: str | None
    travel_km: float
    travel_mins: int
    scheduled_start_min: int
    scheduled_end_min: int
    cost_score: float
    fuel_cost_inr: float = 0.0
    labor_cost_inr: float = 0.0
    estimated_cost_inr: float = 0.0


def has_required_skills(tech: Technician, req: RepairRequest) -> bool:
    tech_skills = {s.strip().lower() for s in tech.skills}
    req_skills = {s.strip().lower() for s in req.required_skills}
    return req_skills.issubset(tech_skills)


def evaluate_assignment(
    state: TechnicianState,
    req: RepairRequest,
    config: ConstraintsConfig,
) -> FeasibilityEvaluation:
    """
    Evaluate hard constraints and compute soft-constraint cost for pairing
    a technician (in their current schedule state) with a repair request.
    """
    tech = state.technician

    # Hard constraint -1: Order status
    if req.status in ("completed", "cancelled"):
        label = "Completed" if req.status == "completed" else "Cancelled"
        return FeasibilityEvaluation(
            feasible=False,
            rejection_reason=f"Order already {label} (no dispatch needed)",
            travel_km=0.0,
            travel_mins=0,
            scheduled_start_min=0,
            scheduled_end_min=0,
            cost_score=float("inf"),
        )

    # Hard constraint 0: Availability status
    if tech.status == "not_available":
        return FeasibilityEvaluation(
            feasible=False,
            rejection_reason=f"{tech.name} is marked Not Available",
            travel_km=0.0,
            travel_mins=0,
            scheduled_start_min=0,
            scheduled_end_min=0,
            cost_score=float("inf"),
        )

    # Hard constraint 1: Capacity
    if state.jobs_assigned >= tech.max_jobs:
        return FeasibilityEvaluation(
            feasible=False,
            rejection_reason=f"{tech.name} reached max daily jobs ({tech.max_jobs})",
            travel_km=0.0,
            travel_mins=0,
            scheduled_start_min=0,
            scheduled_end_min=0,
            cost_score=float("inf"),
        )

    # Hard constraint 2: Required skills
    if not has_required_skills(tech, req):
        missing = sorted(
            {s.lower() for s in req.required_skills} - {s.lower() for s in tech.skills}
        )
        return FeasibilityEvaluation(
            feasible=False,
            rejection_reason=f"Missing skill(s): {', '.join(missing)}",
            travel_km=0.0,
            travel_mins=0,
            scheduled_start_min=0,
            scheduled_end_min=0,
            cost_score=float("inf"),
        )

    # Travel calculation from technician's current location
    travel_km = haversine_km(state.current_location, req.location)
    if travel_km > config.max_travel_km:
        return FeasibilityEvaluation(
            feasible=False,
            rejection_reason=f"Distance {travel_km:.1f} km exceeds max {config.max_travel_km:.1f} km",
            travel_km=travel_km,
            travel_mins=0,
            scheduled_start_min=0,
            scheduled_end_min=0,
            cost_score=float("inf"),
        )

    travel_mins = estimate_travel_mins(travel_km, config.speed_kmh)
    arrival_min = state.available_from_min + travel_mins
    scheduled_start = max(arrival_min, req.window_start_min)
    scheduled_end = scheduled_start + req.duration_mins

    # Hard constraint 3: Request time window & technician shift end
    if scheduled_start > req.window_end_min:
        return FeasibilityEvaluation(
            feasible=False,
            rejection_reason=(
                f"Cannot arrive before window closes ({format_minutes(req.window_end_min)}; "
                f"earliest arrival {format_minutes(arrival_min)})"
            ),
            travel_km=travel_km,
            travel_mins=travel_mins,
            scheduled_start_min=scheduled_start,
            scheduled_end_min=scheduled_end,
            cost_score=float("inf"),
        )

    if scheduled_end > tech.shift_end_min:
        return FeasibilityEvaluation(
            feasible=False,
            rejection_reason=(
                f"Job finishes at {format_minutes(scheduled_end)}, past shift end "
                f"{format_minutes(tech.shift_end_min)}"
            ),
            travel_km=travel_km,
            travel_mins=travel_mins,
            scheduled_start_min=scheduled_start,
            scheduled_end_min=scheduled_end,
            cost_score=float("inf"),
        )

    # Soft constraints: INR operating cost + travel + wait + workload balance
    partner_hourly_rate = (
        config.base_hourly_rate
        + len(tech.skills) * config.skill_premium_per_skill
    )
    wait_mins = max(0, req.window_start_min - arrival_min)
    fuel_cost_inr = round(travel_km * config.fuel_rate_per_km, 2)
    labor_cost_inr = round(
        ((req.duration_mins + travel_mins + wait_mins) / 60.0)
        * partner_hourly_rate,
        2,
    )
    emergency_bonus = (
        config.emergency_bonus_inr if req.priority == "emergency" else 0.0
    )
    estimated_cost_inr = round(
        fuel_cost_inr
        + labor_cost_inr
        + emergency_bonus
        + config.consumables_per_job_inr,
        2,
    )

    travel_cost = config.travel_weight * travel_km
    wait_cost = 0.05 * wait_mins
    balance_cost = config.balance_weight * state.jobs_assigned
    inr_cost_term = estimated_cost_inr / 100.0

    cost_score = round(travel_cost + wait_cost + balance_cost + inr_cost_term, 3)

    return FeasibilityEvaluation(
        feasible=True,
        rejection_reason=None,
        travel_km=round(travel_km, 2),
        travel_mins=travel_mins,
        scheduled_start_min=scheduled_start,
        scheduled_end_min=scheduled_end,
        cost_score=cost_score,
        fuel_cost_inr=fuel_cost_inr,
        labor_cost_inr=labor_cost_inr,
        estimated_cost_inr=estimated_cost_inr,
    )


def build_explanation(
    tech: Technician,
    req: RepairRequest,
    ev: FeasibilityEvaluation,
    alternatives_count: int,
    strategy_note: str,
) -> str:
    skills_str = ", ".join(req.required_skills)
    time_str = f"{format_minutes(ev.scheduled_start_min)}–{format_minutes(ev.scheduled_end_min)}"
    return (
        f"Assigned to {tech.name} ({skills_str} match, {ev.travel_km:.1f} km / "
        f"{ev.travel_mins}m travel, slot {time_str}, est. ₹{ev.estimated_cost_inr:.0f}). "
        f"{alternatives_count} other qualified tech(s) available. {strategy_note}"
    )


def summarize_unassigned_reason(
    req: RepairRequest,
    states: list[TechnicianState],
    config: ConstraintsConfig,
) -> str:
    reasons: list[str] = []
    for st in states:
        ev = evaluate_assignment(st, req, config)
        if not ev.feasible and ev.rejection_reason:
            reasons.append(f"{st.technician.name}: {ev.rejection_reason}")
    if not reasons:
        return "Outbid by higher-priority or globally lower-cost assignments"
    return "; ".join(reasons[:3])
