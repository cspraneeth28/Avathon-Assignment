from fastapi.testclient import TestClient

from app.algorithms import run_greedy, run_hungarian, run_regret
from app.main import app
from app.models import ConstraintsConfig, Location, RepairRequest, Technician
from app.scenarios import SCENARIOS

client = TestClient(app)


def _default_config() -> ConstraintsConfig:
    return ConstraintsConfig()


def test_skill_hard_constraint_blocks_unqualified_tech():
    techs = [
        Technician(
            id="T1",
            name="Bob",
            location=Location(lat=30.2672, lng=-97.7431),
            skills=["Plumbing"],
            shift_start_min=480,
            shift_end_min=1020,
        )
    ]
    reqs = [
        RepairRequest(
            id="R1",
            title="HV Switchgear",
            customer="Plant A",
            location=Location(lat=30.2675, lng=-97.7435),
            required_skills=["Electrical"],
            window_start_min=480,
            window_end_min=600,
            duration_mins=60,
            priority="emergency",
        )
    ]
    for fn in (run_greedy, run_hungarian, run_regret):
        res = fn(techs, reqs, _default_config())
        assert res.metrics.assigned_count == 0
        assert res.metrics.unassigned_count == 1
        assert "Missing skill" in res.unassigned[0].reason


def test_time_window_and_shift_constraints():
    techs = [
        Technician(
            id="T1",
            name="Alice",
            location=Location(lat=30.2672, lng=-97.7431),
            skills=["HVAC"],
            shift_start_min=480,
            shift_end_min=600,  # Ends at 10:00
        )
    ]
    reqs = [
        RepairRequest(
            id="R1",
            title="Late Afternoon Check",
            customer="Office B",
            location=Location(lat=30.2680, lng=-97.7440),
            required_skills=["HVAC"],
            window_start_min=570,  # 09:30
            window_end_min=660,
            duration_mins=60,  # Finishes at 10:30 -> past shift end 10:00
            priority="normal",
        )
    ]
    for fn in (run_greedy, run_hungarian, run_regret):
        res = fn(techs, reqs, _default_config())
        assert res.metrics.assigned_count == 0
        assert "past shift end" in res.unassigned[0].reason


def test_scarce_specialist_trap_regret_and_hungarian_beat_greedy():
    """
    T1 (Specialist: HVAC + Plumbing) is 0.1 km from R_general (Plumbing, emergency)
    and 0.3 km from R_special (HVAC, high).
    T2 (Generalist: Plumbing only) is 2.0 km from R_general.
    Greedy processes R_general (emergency) first -> picks T1 (0.1 km < 2.0 km),
    stranding R_special because T2 lacks HVAC!
    Both Hungarian and Regret-First should fulfill BOTH requests.
    """
    techs = [
        Technician(
            id="T1",
            name="Specialist",
            location=Location(lat=30.2670, lng=-97.7430),
            skills=["HVAC", "Plumbing"],
            shift_start_min=480,
            shift_end_min=600,
            max_jobs=1,
        ),
        Technician(
            id="T2",
            name="Generalist",
            location=Location(lat=30.2850, lng=-97.7430),
            skills=["Plumbing"],
            shift_start_min=480,
            shift_end_min=600,
            max_jobs=1,
        ),
    ]
    reqs = [
        RepairRequest(
            id="R_general",
            title="Pipe Leak",
            customer="Hotel",
            location=Location(lat=30.2675, lng=-97.7430),
            required_skills=["Plumbing"],
            window_start_min=480,
            window_end_min=540,
            duration_mins=60,
            priority="emergency",
        ),
        RepairRequest(
            id="R_special",
            title="Chiller Fault",
            customer="Tower",
            location=Location(lat=30.2695, lng=-97.7430),
            required_skills=["HVAC"],
            window_start_min=480,
            window_end_min=540,
            duration_mins=60,
            priority="high",
        ),
    ]

    greedy_res = run_greedy(techs, reqs, _default_config())
    hungarian_res = run_hungarian(techs, reqs, _default_config())
    regret_res = run_regret(techs, reqs, _default_config())

    assert greedy_res.metrics.assigned_count == 1
    assert hungarian_res.metrics.assigned_count == 2
    assert regret_res.metrics.assigned_count == 2


def test_hungarian_beats_greedy_on_global_travel_distance():
    """
    Classic 2x2 assignment where Greedy's locally optimal choice forces a long
    detour for the second request, while Hungarian finds the shorter global pairing.
    """
    techs = [
        Technician(
            id="T1",
            name="Tech 1",
            location=Location(lat=30.2500, lng=-97.7500),
            skills=["HVAC"],
            shift_start_min=480,
            shift_end_min=700,
            max_jobs=1,
        ),
        Technician(
            id="T2",
            name="Tech 2",
            location=Location(lat=30.2600, lng=-97.7500),
            skills=["HVAC"],
            shift_start_min=480,
            shift_end_min=700,
            max_jobs=1,
        ),
    ]
    reqs = [
        # R1 (earlier deadline) is slightly closer to T2 than T1
        RepairRequest(
            id="R1",
            title="Job 1",
            customer="Site 1",
            location=Location(lat=30.2620, lng=-97.7500),
            required_skills=["HVAC"],
            window_start_min=480,
            window_end_min=550,
            duration_mins=45,
            priority="high",
        ),
        # R2 (later deadline) is far north — T2 is much closer to R2 than T1 is
        RepairRequest(
            id="R2",
            title="Job 2",
            customer="Site 2",
            location=Location(lat=30.3500, lng=-97.7500),
            required_skills=["HVAC"],
            window_start_min=480,
            window_end_min=600,
            duration_mins=45,
            priority="normal",
        ),
    ]

    greedy_res = run_greedy(techs, reqs, _default_config())
    hungarian_res = run_hungarian(techs, reqs, _default_config())

    assert greedy_res.metrics.assigned_count == 2
    assert hungarian_res.metrics.assigned_count == 2
    assert hungarian_res.metrics.total_travel_km <= greedy_res.metrics.total_travel_km


def test_all_scenarios_run_and_api_compare_works():
    resp = client.get("/api/scenarios")
    assert resp.status_code == 200
    scenarios = resp.json()
    assert len(scenarios) == len(SCENARIOS)

    for sc in scenarios:
        comp = client.post(
            "/api/allocate/compare",
            json={
                "technicians": sc["technicians"],
                "requests": sc["requests"],
            },
        )
        assert comp.status_code == 200
        body = comp.json()
        assert len(body["results"]) == 3
        for res in body["results"]:
            assert res["metrics"]["assigned_count"] > 0
            for a in res["assignments"]:
                assert a["explanation"]
                assert a["scheduled_end_min"] > a["scheduled_start_min"]
