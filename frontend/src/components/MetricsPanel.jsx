import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Navigation,
  AlertTriangle,
  IndianRupee,
  Info,
  Loader2,
  Sparkles,
  Radar,
} from "lucide-react";
import { fetchStrategyInsightApi } from "../api";
import AnchoredPopover from "./AnchoredPopover";

const FRIENDLY_NAMES = {
  hungarian: {
    title: "Smart Batch Plan",
    subtitle: "Hungarian Optimization",
  },
  regret: {
    title: "Specialist-First Plan",
    subtitle: "Regret-First Heuristic",
  },
  greedy: {
    title: "Quick Nearest Plan",
    subtitle: "Greedy Sequential",
  },
};

export function SpeedometerGauge({
  needlePct,
  displayValue,
  subLabel,
  zoneColor,
  ariaLabel,
}) {
  const clamped = Math.max(0, Math.min(100, needlePct || 0));
  const angleDeg = -90 + (clamped / 100) * 180;

  return (
    <div className="speedo-wrap">
      <svg viewBox="0 0 180 102" className="speedo-svg-sm" aria-label={ariaLabel}>
        <path
          d="M 18 90 A 72 72 0 0 1 90 18"
          fill="none"
          stroke="#fecaca"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d="M 90 18 A 72 72 0 0 1 154.1 57.3"
          fill="none"
          stroke="#fde68a"
          strokeWidth="14"
        />
        <path
          d="M 154.1 57.3 A 72 72 0 0 1 162 90"
          fill="none"
          stroke="#a7f3d0"
          strokeWidth="14"
          strokeLinecap="round"
        />

        <path
          d="M 18 90 A 72 72 0 0 1 162 90"
          fill="none"
          stroke={zoneColor}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray="226.2"
          strokeDashoffset={226.2 - (clamped / 100) * 226.2}
          style={{ transition: "stroke-dashoffset 0.5s ease, stroke 0.3s ease" }}
        />

        <g
          transform={`translate(90, 90) rotate(${angleDeg})`}
          style={{ transition: "transform 0.5s cubic-bezier(0.22, 1, 0.36, 1)" }}
        >
          <polygon points="-3.5,0 3.5,0 0,-56" fill="#0f172a" />
          <circle cx="0" cy="0" r="7" fill="#0f172a" />
          <circle cx="0" cy="0" r="3" fill="#ffffff" />
        </g>
      </svg>

      <div className="speedo-readout-col">
        <span className="speedo-pct-sm" style={{ color: zoneColor }}>
          {displayValue}
        </span>
        <span className="speedo-status" style={{ color: zoneColor }}>
          {subLabel}
        </span>
      </div>
    </div>
  );
}

export default function MetricsPanel({
  results,
  selectedAlgo,
  onSelectAlgo,
  onAutoAssign,
  assignedAlgo,
  scenarioId,
}) {
  const [hoverInsight, setHoverInsight] = useState(null);
  const [insightCache, setInsightCache] = useState({});
  const [loadingKey, setLoadingKey] = useState("");
  const [insightError, setInsightError] = useState("");
  const [isAssigning, setIsAssigning] = useState(false);
  const [assigningAlgoName, setAssigningAlgoName] = useState("");
  const closeTimerRef = useRef(null);

  const recommendedAlgoForEffect = results?.length
    ? [...results].sort((a, b) => {
        if (b.metrics.fulfillment_rate_pct !== a.metrics.fulfillment_rate_pct) {
          return b.metrics.fulfillment_rate_pct - a.metrics.fulfillment_rate_pct;
        }
        return (
          (a.metrics.total_cost_with_sla_inr || 0) -
          (b.metrics.total_cost_with_sla_inr || 0)
        );
      })[0]?.algorithm
    : "";

  // Proactively generate & persist insights for all 3 cards whenever results update
  useEffect(() => {
    if (!scenarioId || !results || results.length === 0) return;
    let cancelled = false;
    const summary = results.map((r) => ({
      algorithm: r.algorithm,
      fulfillment_pct: r.metrics.fulfillment_rate_pct,
      total_travel_km: r.metrics.total_travel_km,
      total_cost_with_sla_inr: r.metrics.total_cost_with_sla_inr,
      net_profit_inr: r.metrics.net_profit_inr,
    }));

    const runPrefetch = async () => {
      for (const res of results) {
        if (cancelled) break;
        const isRec = res.algorithm === recommendedAlgoForEffect;
        const cacheKey = `${scenarioId}:${res.algorithm}:${isRec}:${res.metrics.fulfillment_rate_pct}:${res.metrics.total_cost_with_sla_inr}`;
        if (insightCache[cacheKey]) continue;

        try {
          const data = await fetchStrategyInsightApi(scenarioId, {
            algorithm: res.algorithm,
            is_recommended: isRec,
            metrics: res.metrics,
            comparison_summary: summary,
          });
          if (!cancelled && data?.bullet_points) {
            setInsightCache((prev) => ({
              ...prev,
              [cacheKey]: data.bullet_points,
            }));
          }
        } catch {
          // Hover handler will retry and show error if needed
        }
      }
    };

    runPrefetch();

    return () => {
      cancelled = true;
    };
  }, [scenarioId, results, recommendedAlgoForEffect]);

  if (!results || results.length === 0) return null;

  const cancelClose = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleClose = () => {
    cancelClose();
    closeTimerRef.current = setTimeout(() => setHoverInsight(null), 180);
  };

  const handleCardAutoAssign = async (e, algo, friendlyTitle) => {
    e.stopPropagation();
    if (isAssigning || !onAutoAssign) return;
    setIsAssigning(true);
    setAssigningAlgoName(friendlyTitle);
    const minDelay = new Promise((resolve) => setTimeout(resolve, 1100));
    try {
      await Promise.all([onAutoAssign(algo), minDelay]);
    } finally {
      setIsAssigning(false);
      setAssigningAlgoName("");
    }
  };

  const minInrCost = Math.min(
    ...results.map((r) => r.metrics.total_cost_with_sla_inr || 0)
  );

  const recommendedAlgo = [...results].sort((a, b) => {
    if (b.metrics.fulfillment_rate_pct !== a.metrics.fulfillment_rate_pct) {
      return b.metrics.fulfillment_rate_pct - a.metrics.fulfillment_rate_pct;
    }
    return (
      (a.metrics.total_cost_with_sla_inr || 0) -
      (b.metrics.total_cost_with_sla_inr || 0)
    );
  })[0]?.algorithm;

  const comparisonSummary = results.map((r) => ({
    algorithm: r.algorithm,
    fulfillment_pct: r.metrics.fulfillment_rate_pct,
    total_travel_km: r.metrics.total_travel_km,
    total_cost_with_sla_inr: r.metrics.total_cost_with_sla_inr,
    net_profit_inr: r.metrics.net_profit_inr,
  }));

  const handleOpenInsight = async (res, isRec, rect) => {
    cancelClose();
    const cacheKey = `${scenarioId}:${res.algorithm}:${isRec}:${res.metrics.fulfillment_rate_pct}:${res.metrics.total_cost_with_sla_inr}`;
    const friendly = FRIENDLY_NAMES[res.algorithm] || {
      title: res.label,
      subtitle: res.algorithm,
    };
    setHoverInsight({
      algorithm: res.algorithm,
      title: friendly.title,
      isRecommended: isRec,
      res,
      cacheKey,
      rect,
    });
    setInsightError("");

    if (insightCache[cacheKey] || !scenarioId) return;

    setLoadingKey(cacheKey);
    try {
      const data = await fetchStrategyInsightApi(scenarioId, {
        algorithm: res.algorithm,
        is_recommended: isRec,
        metrics: res.metrics,
        comparison_summary: comparisonSummary,
      });
      setInsightCache((prev) => ({
        ...prev,
        [cacheKey]: data.bullet_points || [],
      }));
    } catch (err) {
      setInsightError(err.message);
    } finally {
      setLoadingKey("");
    }
  };

  return (
    <>
      <div className="strategy-grid">
      {results.map((res) => {
        const m = res.metrics;
        const friendly = FRIENDLY_NAMES[res.algorithm] || {
          title: res.label,
          subtitle: res.algorithm,
        };
        const isRecommended = res.algorithm === recommendedAlgo;
        const isLowestCost =
          (m.total_cost_with_sla_inr || 0) === minInrCost;
        const isSelected = selectedAlgo === res.algorithm;

        const covPct = m.fulfillment_rate_pct || 0;
        const covColor =
          covPct >= 85 ? "#10b981" : covPct >= 60 ? "#f59e0b" : "#ef4444";
        const covLabel =
          covPct >= 85
            ? "Coverage Optimal"
            : covPct >= 60
            ? "Coverage Moderate"
            : "Coverage Low";

        const profitInr = Math.round(m.net_profit_inr || 0);
        const marginPct = m.profit_margin_pct || 0;
        // Map profit margin (-10%..60%) onto 0..100 gauge needle
        const profitNeedle = Math.max(0, Math.min(100, (marginPct / 50) * 100));
        const profitColor =
          profitInr <= 0 || marginPct < 10
            ? "#ef4444"
            : marginPct < 25
            ? "#f59e0b"
            : "#10b981";
        const profitLabel =
          profitInr < 0
            ? "Net Loss"
            : marginPct >= 25
            ? `Profit (${marginPct}%)`
            : `Tight (${marginPct}%)`;
        const profitDisplay =
          profitInr < 0
            ? `-₹${Math.abs(profitInr).toLocaleString("en-IN")}`
            : `₹${profitInr.toLocaleString("en-IN")}`;

        return (
          <div
            key={res.algorithm}
            className={`strategy-card ${isSelected ? "strategy-selected" : ""}`}
            onClick={() => onSelectAlgo(res.algorithm)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === "Enter" && onSelectAlgo(res.algorithm)}
          >
            <div className="strategy-head">
              <div>
                <div className="strategy-title-row">
                  <h3>{friendly.title}</h3>
                  <span
                    className="insight-trigger"
                    tabIndex={0}
                    aria-label={`AI insight for ${friendly.title}`}
                    onClick={(e) => e.stopPropagation()}
                    onMouseEnter={(e) =>
                      handleOpenInsight(
                        res,
                        isRecommended,
                        e.currentTarget.getBoundingClientRect()
                      )
                    }
                    onMouseLeave={scheduleClose}
                  >
                    <Info size={14} />
                  </span>
                </div>
                <span className="strategy-sub">{friendly.subtitle}</span>
              </div>
              <div className="badges">
                {isRecommended && (
                  <span className="badge badge-green">Recommended</span>
                )}
                {isLowestCost && !isRecommended && (
                  <span className="badge badge-blue">Lowest Cost (₹)</span>
                )}
              </div>
            </div>

            <div className="dual-speedo-row">
              <SpeedometerGauge
                needlePct={covPct}
                displayValue={`${covPct}%`}
                subLabel={covLabel}
                zoneColor={covColor}
                ariaLabel={`Coverage ${covPct}%`}
              />
              <SpeedometerGauge
                needlePct={profitNeedle}
                displayValue={profitDisplay}
                subLabel={profitLabel}
                zoneColor={profitColor}
                ariaLabel={`Profit ${profitDisplay}`}
              />
            </div>

            <div className="stat-grid">
              <div className="stat-item">
                <CheckCircle2 size={15} className="icon-green" />
                <div>
                  <div className="stat-val">
                    {m.assigned_count}/{m.total_requests}
                  </div>
                  <div className="stat-lbl">Jobs Covered</div>
                </div>
              </div>

              <div className="stat-item">
                <Navigation size={15} className="icon-blue" />
                <div>
                  <div className="stat-val">{m.total_travel_km} km</div>
                  <div className="stat-lbl">
                    Drive (avg {m.avg_travel_km} km)
                  </div>
                </div>
              </div>

              <div className="stat-item">
                <AlertTriangle
                  size={15}
                  className={
                    m.emergency_fulfilled === m.emergency_total
                      ? "icon-green"
                      : "icon-amber"
                  }
                />
                <div>
                  <div className="stat-val">
                    {m.emergency_fulfilled}/{m.emergency_total}
                  </div>
                  <div className="stat-lbl">Emergencies</div>
                </div>
              </div>

              <div className="stat-item">
                <IndianRupee size={15} className="icon-purple" />
                <div>
                  <div className="stat-val">
                    ₹
                    {Math.round(m.total_cost_with_sla_inr || 0).toLocaleString(
                      "en-IN"
                    )}
                  </div>
                  <div className="stat-lbl">
                    Rev ₹
                    {Math.round(m.total_revenue_inr || 0).toLocaleString(
                      "en-IN"
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="card-assign-footer">
              <button
                type="button"
                className="btn-assign-glow btn-assign-card"
                disabled={isAssigning}
                onClick={(e) =>
                  handleCardAutoAssign(e, res.algorithm, friendly.title)
                }
              >
                <Sparkles size={15} className="assign-sparkle-icon" />
                <span>
                  {assignedAlgo === res.algorithm
                    ? "Assigned (Re-Assign)"
                    : "Auto-Assign Partners"}
                </span>
              </button>
            </div>
          </div>
        );
      })}
      </div>

      {isAssigning && (
        <div className="assign-overlay">
          <div className="assign-modal">
            <div className="radar-wrapper">
              <div className="radar-ring radar-ring-1" />
              <div className="radar-ring radar-ring-2" />
              <div className="radar-core">
                <Radar size={28} className="spin-icon" />
              </div>
            </div>
            <h3>Assigning via {assigningAlgoName}...</h3>
            <p className="muted small">
              Matching Bengaluru partners, saving schedules & updating database
            </p>
            <div className="assign-progress-track">
              <div className="assign-progress-bar" />
            </div>
          </div>
        </div>
      )}

      {hoverInsight && (
        <AnchoredPopover
          anchorRect={hoverInsight.rect}
          onClose={() => setHoverInsight(null)}
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
          title={hoverInsight.title}
          subtitle={
            hoverInsight.isRecommended
              ? "Why this plan is Recommended"
              : "Why this plan was not Recommended"
          }
        >
          {loadingKey === hoverInsight.cacheKey ? (
            <div className="copilot-loading">
              <Loader2 size={16} className="spin-icon" />
              <span>Analyzing rules, partners & orders with llama3.2...</span>
            </div>
          ) : insightError ? (
            <div className="error-banner">{insightError}</div>
          ) : (
            <ul className="insight-bullets">
              {(insightCache[hoverInsight.cacheKey] || []).map((pt, idx) => (
                <li key={idx}>{pt}</li>
              ))}
            </ul>
          )}
        </AnchoredPopover>
      )}
    </>
  );
}
