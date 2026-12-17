from __future__ import annotations

import json
from typing import Any

from mcp.server.mcpserver import MCPServer

from .db import (
    build_entity_context_from_db,
    get_config_db,
    get_scenario_from_db,
)
from .geometry import estimate_travel_mins

mcp = MCPServer("urbandispatch-copilot")


@mcp.tool()
def get_partner_details(scenario_id: str, partner_id: str) -> str:
    """
    Fetch a field partner's full profile, skills, hourly rate (INR),
    today's assigned orders, and past order performance notes from SQLite.
    """
    ctx = build_entity_context_from_db(scenario_id, "partner", partner_id)
    if not ctx:
        return json.dumps({"error": f"Partner '{partner_id}' not found in '{scenario_id}'"})
    return json.dumps(ctx, indent=2)


@mcp.tool()
def get_service_order_details(scenario_id: str, order_id: str) -> str:
    """
    Fetch a customer service order's full details, customer contact info,
    address, rating/feedback, assigned partner, and estimated INR cost from SQLite.
    """
    ctx = build_entity_context_from_db(scenario_id, "order", order_id)
    if not ctx:
        return json.dumps({"error": f"Order '{order_id}' not found in '{scenario_id}'"})
    return json.dumps(ctx, indent=2)


@mcp.tool()
def list_available_partners(
    scenario_id: str, required_skill: str | None = None
) -> str:
    """
    List field partners in a scenario from SQLite, optionally filtered by
    a required skill (e.g., HVAC, Electrical, Plumbing, Networking).
    """
    scenario = get_scenario_from_db(scenario_id)
    if not scenario:
        return json.dumps({"error": f"Scenario '{scenario_id}' not found"})

    partners_out = []
    for t in scenario.technicians:
        if required_skill:
            if not any(s.lower() == required_skill.strip().lower() for s in t.skills):
                continue
        partners_out.append(
            {
                "id": t.id,
                "name": t.name,
                "status": t.status,
                "skills": t.skills,
                "max_jobs": t.max_jobs,
                "shift_start_min": t.shift_start_min,
                "shift_end_min": t.shift_end_min,
            }
        )
    return json.dumps({"scenario_id": scenario_id, "partners": partners_out}, indent=2)


@mcp.tool()
def calculate_dispatch_cost_inr(
    distance_km: float,
    duration_mins: int,
    skill_count: int,
    priority: str = "normal",
    scenario_id: str = "morning_dispatch",
) -> str:
    """
    Calculate the estimated INR (₹) operating cost breakdown (fuel, skill-based labor,
    emergency bonus, and consumables) using the scenario's saved DB cost config.
    """
    cfg = get_config_db(scenario_id)
    travel_mins = estimate_travel_mins(distance_km, cfg.speed_kmh)
    hourly_rate = cfg.base_hourly_rate + skill_count * cfg.skill_premium_per_skill
    fuel_cost = round(distance_km * cfg.fuel_rate_per_km, 2)
    labor_cost = round(((duration_mins + travel_mins) / 60.0) * hourly_rate, 2)
    emergency_bonus = cfg.emergency_bonus_inr if priority == "emergency" else 0.0
    total_inr = round(
        fuel_cost + labor_cost + emergency_bonus + cfg.consumables_per_job_inr, 2
    )
    return json.dumps(
        {
            "fuel_cost_inr": fuel_cost,
            "labor_cost_inr": labor_cost,
            "emergency_bonus_inr": emergency_bonus,
            "consumables_inr": cfg.consumables_per_job_inr,
            "total_estimated_cost_inr": total_inr,
        },
        indent=2,
    )


async def get_ollama_tool_schemas() -> list[dict[str, Any]]:
    """Convert registered MCPServer tools into Ollama /api/chat tool schemas."""
    tools = await mcp.list_tools()
    schemas = []
    for t in tools:
        schemas.append(
            {
                "type": "function",
                "function": {
                    "name": t.name,
                    "description": t.description or "",
                    "parameters": t.input_schema,
                },
            }
        )
    return schemas


async def execute_mcp_tool(name: str, arguments: dict[str, Any]) -> str:
    """Invoke a registered tool on the MCPServer and return its text result."""
    result = await mcp.call_tool(name, arguments)
    if isinstance(result, tuple):
        content_blocks = result[0]
    elif hasattr(result, "content"):
        content_blocks = result.content
    else:
        content_blocks = result

    texts = []
    if isinstance(content_blocks, list):
        for block in content_blocks:
            if hasattr(block, "text"):
                texts.append(block.text)
            else:
                texts.append(str(block))
    else:
        texts.append(str(content_blocks))
    return "\n".join(texts)


if __name__ == "__main__":
    mcp.run()
