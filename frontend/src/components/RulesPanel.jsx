import React from "react";
import {
  ShieldCheck,
  Gauge,
  RotateCcw,
  IndianRupee,
  Info,
  Bot,
  History,
} from "lucide-react";

const STRATEGY_NAMES = {
  hungarian: "Smart Batch (Hungarian)",
  regret: "Specialist-First (Regret)",
  greedy: "Quick Nearest (Greedy)",
};

function formatAuditTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function HelpTip({ text }) {
  return (
    <span className="tip-wrap" tabIndex={0} aria-label={text}>
      <Info size={13} className="tip-icon" />
      <span className="tip-bubble">{text}</span>
    </span>
  );
}

export default function RulesPanel({
  config,
  onChangeConfig,
  onReset,
  scenarioId,
  ruleAudits,
  onOpenCopilot,
}) {
  return (
    <div className="card rules-page-card">
      <div className="card-header">
        <div>
          <h2>Dispatch Rules & Priorities</h2>
          <p className="muted small">
            Hard constraints are strictly enforced. Adjust soft-constraint
            weights or ask Copilot to tune rules for your goal.
          </p>
        </div>
        <div className="rules-header-actions">
          <button
            type="button"
            className="btn-primary"
            onClick={() =>
              onOpenCopilot({
                entityType: "rules",
                entityId: scenarioId,
                label: "Dispatch Rules Optimizer",
              })
            }
          >
            <Bot size={15} />
            <span>Ask Copilot</span>
          </button>
          <button type="button" className="btn-outline" onClick={onReset}>
            <RotateCcw size={14} />
            <span>Reset Defaults</span>
          </button>
        </div>
      </div>

      <div className="rules-grid">
        <div className="rules-section">
          <div className="rules-title">
            <ShieldCheck size={17} className="icon-green" />
            <strong>Must-Follow Rules (Hard Constraints)</strong>
          </div>
          <p className="muted small">
            Every assignment must satisfy all five rules—no exceptions.
          </p>
          <div className="hard-chips">
            <span className="hard-chip">
              ✓ Exact Skill Match
              <HelpTip text="Partner must hold every skill required by the service order (e.g., HVAC + Electrical)." />
            </span>
            <span className="hard-chip">
              ✓ Customer Time Window
              <HelpTip text="Partner must travel and arrive before the customer's requested booking window closes." />
            </span>
            <span className="hard-chip">
              ✓ Technician Shift Hours
              <HelpTip text="The entire service duration must finish before the partner's shift end time." />
            </span>
            <span className="hard-chip">
              ✓ Daily Job Capacity
              <HelpTip text="Stops assigning once a partner hits their maximum allowed jobs per day." />
            </span>
            <span className="hard-chip">
              ✓ Max {config.max_travel_km} km / Trip
              <HelpTip text="Blocks any single trip longer than the Max Trip Distance limit." />
            </span>
          </div>
        </div>

        <div className="rules-section">
          <div className="rules-title">
            <Gauge size={17} className="icon-blue" />
            <strong>Supervisor Priorities (Soft Constraints)</strong>
          </div>
          <div className="sliders-grid">
            <div className="slider-item">
              <div className="slider-head">
                <span className="slider-lbl-row">
                  Minimize Driving
                  <HelpTip text="Higher weight strongly favors closer partners to reduce travel distance and fuel use." />
                </span>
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
                <span className="slider-lbl-row">
                  Emergency Urgency
                  <HelpTip text="Controls how aggressively Emergency & High priority orders are prioritized over Normal ones." />
                </span>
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
                <span className="slider-lbl-row">
                  Fair Team Balance
                  <HelpTip text="Penalizes overloading one partner so jobs are spread evenly across the available team." />
                </span>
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
                <span className="slider-lbl-row">
                  Max Trip Distance
                  <HelpTip text="Hard limit (in km) for a single dispatch trip; partners farther away are excluded." />
                </span>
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
                <span className="slider-lbl-row">
                  City Avg Speed
                  <HelpTip text="Estimated Bengaluru road speed used to convert trip distance (km) into arrival minutes." />
                </span>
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

      <div className="rules-cost-section">
        <div className="rules-title">
          <IndianRupee size={17} className="icon-purple" />
          <strong>Operating Cost Parameters (INR ₹)</strong>
        </div>
        <p className="muted small" style={{ margin: "0 0 10px" }}>
          All 3 algorithms optimize total operating cost (Petrol + Skill-based
          Labor + Kit + SLA Penalties) in Indian Rupees.
        </p>
        <div className="sliders-grid">
          <div className="slider-item">
            <div className="slider-head">
              <span className="slider-lbl-row">
                Petrol / Travel
                <HelpTip text="Fuel & vehicle wear cost per kilometer traveled (added to total INR operating cost)." />
              </span>
              <strong>₹{config.fuel_rate_per_km} / km</strong>
            </div>
            <input
              type="range"
              min="2"
              max="20"
              step="0.5"
              value={config.fuel_rate_per_km}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  fuel_rate_per_km: parseFloat(e.target.value),
                })
              }
            />
          </div>

          <div className="slider-item">
            <div className="slider-head">
              <span className="slider-lbl-row">
                Base Partner Rate
                <HelpTip text="Base hourly payout in ₹ for a partner's service, transit, and wait time." />
              </span>
              <strong>₹{config.base_hourly_rate} / hr</strong>
            </div>
            <input
              type="range"
              min="100"
              max="600"
              step="25"
              value={config.base_hourly_rate}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  base_hourly_rate: parseFloat(e.target.value),
                })
              }
            />
          </div>

          <div className="slider-item">
            <div className="slider-head">
              <span className="slider-lbl-row">
                Skill Premium
                <HelpTip text="Extra ₹/hour paid per certified skill; encourages saving multi-skilled specialists for complex jobs." />
              </span>
              <strong>+₹{config.skill_premium_per_skill} / skill/hr</strong>
            </div>
            <input
              type="range"
              min="0"
              max="300"
              step="25"
              value={config.skill_premium_per_skill}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  skill_premium_per_skill: parseFloat(e.target.value),
                })
              }
            />
          </div>

          <div className="slider-item">
            <div className="slider-head">
              <span className="slider-lbl-row">
                Emergency Bonus
                <HelpTip text="Fixed incentive (₹) paid to the partner for attending an Emergency-priority order." />
              </span>
              <strong>₹{config.emergency_bonus_inr} / job</strong>
            </div>
            <input
              type="range"
              min="0"
              max="1000"
              step="50"
              value={config.emergency_bonus_inr}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  emergency_bonus_inr: parseFloat(e.target.value),
                })
              }
            />
          </div>

          <div className="slider-item">
            <div className="slider-head">
              <span className="slider-lbl-row">
                Consumables & Kit
                <HelpTip text="Fixed per-visit overhead (₹) for spares, safety gear, and diagnostic consumables." />
              </span>
              <strong>₹{config.consumables_per_job_inr} / job</strong>
            </div>
            <input
              type="range"
              min="0"
              max="500"
              step="25"
              value={config.consumables_per_job_inr}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  consumables_per_job_inr: parseFloat(e.target.value),
                })
              }
            />
          </div>

          <div className="slider-item">
            <div className="slider-head">
              <span className="slider-lbl-row">
                Emergency SLA Penalty
                <HelpTip text="Estimated business loss (₹) if an Emergency order goes unassigned." />
              </span>
              <strong>₹{config.sla_penalty_emergency_inr}</strong>
            </div>
            <input
              type="range"
              min="500"
              max="5000"
              step="250"
              value={config.sla_penalty_emergency_inr}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  sla_penalty_emergency_inr: parseFloat(e.target.value),
                })
              }
            />
          </div>
        </div>
      </div>

      <div className="rules-cost-section">
        <div className="rules-title">
          <History size={17} className="icon-blue" />
          <strong>Rule Change Audit Log (What • When • Who • Why)</strong>
        </div>
        {!ruleAudits || ruleAudits.length === 0 ? (
          <p className="muted small" style={{ margin: "6px 0 0" }}>
            No Copilot rule updates applied yet. Click <strong>Ask Copilot</strong> above to get tailored parameter suggestions.
          </p>
        ) : (
          <div className="audit-log-list">
            {ruleAudits.map((a) => (
              <div key={a.audit_id} className="audit-log-card">
                <div className="audit-log-top">
                  <div className="audit-who-when">
                    <span className="badge badge-blue">
                      {STRATEGY_NAMES[a.recommended_strategy] ||
                        a.recommended_strategy}
                    </span>
                    <strong>{a.updated_by}</strong>
                    <span className="muted small">
                      • {formatAuditTime(a.updated_at)}
                    </span>
                  </div>
                </div>
                <div className="audit-why">{a.why_description}</div>
                <div className="audit-what muted small">
                  Travel: {a.new_config.travel_weight}x • Urgency:{" "}
                  {a.new_config.priority_weight}x • Balance:{" "}
                  {a.new_config.balance_weight}x • Max:{" "}
                  {a.new_config.max_travel_km} km • Petrol: ₹
                  {a.new_config.fuel_rate_per_km}/km • Base: ₹
                  {a.new_config.base_hourly_rate}/hr
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
