import React, { useState } from "react";
import {
  SlidersHorizontal,
  Plus,
  RotateCcw,
  ShieldCheck,
  Gauge,
  Users,
} from "lucide-react";
import TeamManager from "./TeamManager";

const ALL_SKILLS = ["HVAC", "Electrical", "Plumbing", "Networking"];

export default function ScenarioControls({
  scenarios,
  selectedScenarioId,
  onSelectScenario,
  config,
  onChangeConfig,
  technicians,
  onAddTechnician,
  onUpdateTechnician,
  onDeleteTechnician,
  onAddRequest,
  onResetScenario,
  loading,
}) {
  const [showTeam, setShowTeam] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);

  const [title, setTitle] = useState("Emergency Panel Reset");
  const [customer, setCustomer] = useState("UB City Tower");
  const [priority, setPriority] = useState("emergency");
  const [skill, setSkill] = useState("Electrical");
  const [lat, setLat] = useState("12.9716");
  const [lng, setLng] = useState("77.5946");

  const handleSubmit = (e) => {
    e.preventDefault();
    onAddRequest({
      id: `R-${Date.now().toString().slice(-4)}`,
      title: title.trim() || "Custom Repair",
      customer: customer.trim() || "Bengaluru Site",
      location: {
        lat: parseFloat(lat) || 12.9716,
        lng: parseFloat(lng) || 77.5946,
      },
      required_skills: [skill],
      window_start_min: 500,
      window_end_min: 720,
      duration_mins: 60,
      priority,
    });
    setShowAddForm(false);
  };

  return (
    <div className="toolbar-wrapper">
      <div className="toolbar-bar">
        <div className="toolbar-left">
          <div className="select-wrap">
            <label htmlFor="scenario-select">Dispatch Scenario</label>
            <select
              id="scenario-select"
              value={selectedScenarioId}
              onChange={(e) => onSelectScenario(e.target.value)}
              disabled={loading}
            >
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="toolbar-actions">
          <button
            className={`btn-outline ${showTeam ? "btn-active" : ""}`}
            onClick={() => {
              setShowTeam((v) => !v);
              setShowRules(false);
              setShowAddForm(false);
            }}
          >
            <Users size={15} />
            <span>Team ({technicians.length})</span>
          </button>

          <button
            className={`btn-outline ${showRules ? "btn-active" : ""}`}
            onClick={() => {
              setShowRules((v) => !v);
              setShowTeam(false);
              setShowAddForm(false);
            }}
          >
            <SlidersHorizontal size={15} />
            <span>Dispatch Rules</span>
          </button>

          <button
            className={`btn-primary ${showAddForm ? "btn-active-primary" : ""}`}
            onClick={() => {
              setShowAddForm((v) => !v);
              setShowTeam(false);
              setShowRules(false);
            }}
          >
            <Plus size={15} />
            <span>New Repair Job</span>
          </button>

          <button
            className="btn-icon"
            onClick={onResetScenario}
            title="Reset scenario & rules"
          >
            <RotateCcw size={15} />
          </button>
        </div>
      </div>

      {showTeam && (
        <TeamManager
          technicians={technicians}
          onAddTechnician={onAddTechnician}
          onUpdateTechnician={onUpdateTechnician}
          onDeleteTechnician={onDeleteTechnician}
        />
      )}

      {showRules && (
        <div className="drawer-panel">
          <div className="rules-grid">
            <div className="rules-section">
              <div className="rules-title">
                <ShieldCheck size={16} className="icon-green" />
                <strong>Must-Follow Rules (Hard Constraints)</strong>
              </div>
              <p className="muted small">
                Every assignment must satisfy all four rules—no exceptions.
              </p>
              <div className="hard-chips">
                <span className="hard-chip">✓ Exact Skill Match</span>
                <span className="hard-chip">✓ Customer Time Window</span>
                <span className="hard-chip">✓ Technician Shift Hours</span>
                <span className="hard-chip">✓ Daily Job Capacity</span>
                <span className="hard-chip">
                  ✓ Max {config.max_travel_km} km / Trip
                </span>
              </div>
            </div>

            <div className="rules-section">
              <div className="rules-title">
                <Gauge size={16} className="icon-blue" />
                <strong>Supervisor Priorities (Soft Constraints)</strong>
              </div>
              <div className="sliders-grid">
                <div className="slider-item">
                  <div className="slider-head">
                    <span>Minimize Driving</span>
                    <strong>{config.travel_weight}x</strong>
                  </div>
                  <input
                    type="range"
                    min="0.2"
                    max="5"
                    step="0.2"
                    value={config.travel_weight}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        travel_weight: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>

                <div className="slider-item">
                  <div className="slider-head">
                    <span>Emergency Urgency</span>
                    <strong>{config.priority_weight}x</strong>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="30"
                    step="1"
                    value={config.priority_weight}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        priority_weight: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>

                <div className="slider-item">
                  <div className="slider-head">
                    <span>Fair Team Balance</span>
                    <strong>{config.balance_weight}x</strong>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    step="0.5"
                    value={config.balance_weight}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        balance_weight: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>

                <div className="slider-item">
                  <div className="slider-head">
                    <span>Max Trip Distance</span>
                    <strong>{config.max_travel_km} km</strong>
                  </div>
                  <input
                    type="range"
                    min="5"
                    max="60"
                    step="5"
                    value={config.max_travel_km}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        max_travel_km: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>

                <div className="slider-item">
                  <div className="slider-head">
                    <span>City Avg Speed</span>
                    <strong>{config.speed_kmh} km/h</strong>
                  </div>
                  <input
                    type="range"
                    min="15"
                    max="60"
                    step="5"
                    value={config.speed_kmh}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        speed_kmh: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {showAddForm && (
        <form className="drawer-panel add-job-form" onSubmit={handleSubmit}>
          <div className="form-title">Add Incoming Repair Job (Bengaluru)</div>
          <div className="form-fields">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Issue / Job Title"
              required
            />
            <input
              type="text"
              value={customer}
              onChange={(e) => setCustomer(e.target.value)}
              placeholder="Location / Customer"
              required
            />
            <select value={skill} onChange={(e) => setSkill(e.target.value)}>
              {ALL_SKILLS.map((sk) => (
                <option key={sk} value={sk}>
                  Skill: {sk}
                </option>
              ))}
            </select>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            >
              <option value="emergency">Priority: Emergency</option>
              <option value="high">Priority: High</option>
              <option value="normal">Priority: Normal</option>
            </select>
            <input
              type="number"
              step="0.001"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              placeholder="Latitude"
              title="Latitude"
            />
            <input
              type="number"
              step="0.001"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              placeholder="Longitude"
              title="Longitude"
            />
            <button type="submit" className="btn-primary">
              Dispatch Job
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
