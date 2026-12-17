import React from "react";
import { Users, ClipboardList, ArrowRight } from "lucide-react";
import { SpeedometerGauge } from "./MetricsPanel";

export default function OverviewSummaryCards({
  technicians,
  requests,
  activeResult,
  onNavigate,
}) {
  const totalPartners = technicians.length;
  const availableCount = technicians.filter(
    (t) => (t.status || "available") === "available"
  ).length;
  const onJobCount = technicians.filter((t) => t.status === "on_job").length;
  const notAvailCount = technicians.filter(
    (t) => t.status === "not_available"
  ).length;

  const partnerActivePct = totalPartners
    ? Math.round(((availableCount + onJobCount) / totalPartners) * 100)
    : 0;
  const partnerColor =
    partnerActivePct >= 80
      ? "#10b981"
      : partnerActivePct >= 50
      ? "#f59e0b"
      : "#ef4444";
  const partnerLabel =
    partnerActivePct >= 80
      ? "Fleet Ready"
      : partnerActivePct >= 50
      ? "Partial Fleet"
      : "Low Fleet";

  const totalOrders = requests.length;
  const newCount = requests.filter(
    (r) => (r.status || "new") === "new"
  ).length;
  const inProgCount = requests.filter((r) => r.status === "in_progress").length;
  const completedCount = requests.filter(
    (r) => r.status === "completed"
  ).length;
  const cancelledCount = requests.filter(
    (r) => r.status === "cancelled"
  ).length;

  const assignedActiveCount = activeResult?.assignments?.length || 0;
  const handledOrders = completedCount + assignedActiveCount;
  const nonCancelled = Math.max(1, totalOrders - cancelledCount);
  const orderHandledPct = Math.min(
    100,
    Math.round((handledOrders / nonCancelled) * 100)
  );
  const orderColor =
    orderHandledPct >= 85
      ? "#10b981"
      : orderHandledPct >= 60
      ? "#f59e0b"
      : "#ef4444";
  const orderLabel =
    orderHandledPct >= 85
      ? "On Track"
      : orderHandledPct >= 60
      ? "In Progress"
      : "Needs Attention";

  return (
    <div className="overview-entity-grid">
      <div
        className="entity-summary-card"
        onClick={() => onNavigate("team")}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === "Enter" && onNavigate("team")}
      >
        <div className="entity-card-left">
          <div className="entity-card-head">
            <div className="entity-icon-box entity-icon-blue">
              <Users size={18} />
            </div>
            <div>
              <h3>Partners ({totalPartners})</h3>
              <span className="muted small">Bengaluru Field Fleet</span>
            </div>
          </div>

          <div className="entity-pills-row">
            <span className="status-pill status-available">
              {availableCount} Available
            </span>
            <span className="status-pill status-on_job">
              {onJobCount} On Job
            </span>
            {notAvailCount > 0 && (
              <span className="status-pill status-not_available">
                {notAvailCount} Unavailable
              </span>
            )}
          </div>

          <div className="entity-link-hint">
            <span>Manage Partners</span>
            <ArrowRight size={14} />
          </div>
        </div>

        <div className="entity-card-gauge">
          <SpeedometerGauge
            needlePct={partnerActivePct}
            displayValue={`${partnerActivePct}%`}
            subLabel={partnerLabel}
            zoneColor={partnerColor}
            ariaLabel={`Partner fleet readiness ${partnerActivePct}%`}
          />
        </div>
      </div>

      <div
        className="entity-summary-card"
        onClick={() => onNavigate("orders")}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === "Enter" && onNavigate("orders")}
      >
        <div className="entity-card-left">
          <div className="entity-card-head">
            <div className="entity-icon-box entity-icon-purple">
              <ClipboardList size={18} />
            </div>
            <div>
              <h3>Orders ({totalOrders})</h3>
              <span className="muted small">Customer Service Bookings</span>
            </div>
          </div>

          <div className="entity-pills-row">
            <span className="status-pill order-status-new">{newCount} New</span>
            <span className="status-pill order-status-in_progress">
              {inProgCount} In Progress
            </span>
            <span className="status-pill order-status-completed">
              {completedCount} Completed
            </span>
            {cancelledCount > 0 && (
              <span className="status-pill order-status-cancelled">
                {cancelledCount} Cancelled
              </span>
            )}
          </div>

          <div className="entity-link-hint">
            <span>Manage Orders</span>
            <ArrowRight size={14} />
          </div>
        </div>

        <div className="entity-card-gauge">
          <SpeedometerGauge
            needlePct={orderHandledPct}
            displayValue={`${orderHandledPct}%`}
            subLabel={orderLabel}
            zoneColor={orderColor}
            ariaLabel={`Orders handled ${orderHandledPct}%`}
          />
        </div>
      </div>
    </div>
  );
}
