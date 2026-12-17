from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field

Priority = Literal["emergency", "high", "normal"]
TechStatus = Literal["available", "on_job", "not_available"]
OrderStatus = Literal["new", "in_progress", "completed", "cancelled"]


class Location(BaseModel):
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)


class Technician(BaseModel):
    id: str
    name: str
    location: Location
    skills: list[str]
    shift_start_min: int = Field(480, ge=0, le=1440, description="Minutes from midnight (e.g. 480 = 08:00)")
    shift_end_min: int = Field(1020, ge=0, le=1440, description="Minutes from midnight (e.g. 1020 = 17:00)")
    max_jobs: int = Field(4, ge=1, le=20)
    status: TechStatus = "available"


class RepairRequest(BaseModel):
    id: str
    title: str
    customer: str
    location: Location
    required_skills: list[str]
    window_start_min: int = Field(..., ge=0, le=1440)
    window_end_min: int = Field(..., ge=0, le=1440)
    duration_mins: int = Field(..., ge=5, le=480)
    priority: Priority = "normal"
    status: OrderStatus = "new"


class ConstraintsConfig(BaseModel):
    travel_weight: float = Field(1.0, ge=0.0, le=20.0)
    priority_weight: float = Field(10.0, ge=0.0, le=50.0)
    balance_weight: float = Field(2.0, ge=0.0, le=20.0)
    speed_kmh: float = Field(40.0, gt=1.0, le=120.0)
    max_travel_km: float = Field(50.0, gt=0.5, le=500.0)
    fuel_rate_per_km: float = Field(5.0, ge=0.0, le=100.0)
    base_hourly_rate: float = Field(250.0, ge=0.0, le=5000.0)
    skill_premium_per_skill: float = Field(100.0, ge=0.0, le=2000.0)
    emergency_bonus_inr: float = Field(300.0, ge=0.0, le=5000.0)
    consumables_per_job_inr: float = Field(100.0, ge=0.0, le=2000.0)
    sla_penalty_emergency_inr: float = Field(2500.0, ge=0.0, le=20000.0)
    sla_penalty_high_inr: float = Field(1000.0, ge=0.0, le=20000.0)
    sla_penalty_normal_inr: float = Field(400.0, ge=0.0, le=20000.0)


class Assignment(BaseModel):
    request_id: str
    request_title: str
    customer: str
    priority: Priority
    technician_id: str
    technician_name: str
    scheduled_start_min: int
    scheduled_end_min: int
    travel_distance_km: float
    travel_time_mins: int
    from_location: Location
    to_location: Location
    cost_score: float
    fuel_cost_inr: float = 0.0
    labor_cost_inr: float = 0.0
    estimated_cost_inr: float = 0.0
    explanation: str


class UnassignedRequest(BaseModel):
    request_id: str
    request_title: str
    priority: Priority
    reason: str


class AllocationMetrics(BaseModel):
    total_requests: int
    assigned_count: int
    unassigned_count: int
    fulfillment_rate_pct: float
    emergency_fulfilled: int
    emergency_total: int
    total_travel_km: float
    avg_travel_km: float
    total_cost_score: float
    fuel_cost_inr: float = 0.0
    labor_cost_inr: float = 0.0
    total_operating_cost_inr: float = 0.0
    sla_penalty_inr: float = 0.0
    total_cost_with_sla_inr: float = 0.0
    total_revenue_inr: float = 0.0
    net_profit_inr: float = 0.0
    profit_margin_pct: float = 0.0
    technician_utilization_pct: float
    workload_std_dev: float
    runtime_ms: float


class AlgorithmResult(BaseModel):
    algorithm: str
    label: str
    description: str
    assignments: list[Assignment]
    unassigned: list[UnassignedRequest]
    metrics: AllocationMetrics


class Scenario(BaseModel):
    id: str
    name: str
    description: str
    technicians: list[Technician]
    requests: list[RepairRequest]


class CompareRequest(BaseModel):
    technicians: list[Technician]
    requests: list[RepairRequest]
    config: ConstraintsConfig = Field(default_factory=ConstraintsConfig)


class CompareResponse(BaseModel):
    results: list[AlgorithmResult]
    summary: dict[str, str]


class SyncRequest(BaseModel):
    technicians: list[Technician]
    requests: list[RepairRequest]


class SyncResponse(BaseModel):
    technicians: list[Technician]
    requests: list[RepairRequest]
    message: str


class CopilotSessionCreate(BaseModel):
    scenario_id: str
    entity_type: Literal["partner", "order", "rules"]
    entity_id: str
    force_new: bool = False
    previous_session_id: str | None = None


class CopilotMessageRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000)


class RuleAuditApplyRequest(BaseModel):
    recommended_strategy: Literal["hungarian", "regret", "greedy"]
    config: ConstraintsConfig
    why_description: str
    session_id: str | None = None
    conversation_id: str | None = None
    updated_by: str = "Supervisor"


class StrategyInsightRequest(BaseModel):
    algorithm: Literal["hungarian", "regret", "greedy"]
    is_recommended: bool = False
    metrics: dict[str, Any]
    comparison_summary: list[dict[str, Any]] = []
