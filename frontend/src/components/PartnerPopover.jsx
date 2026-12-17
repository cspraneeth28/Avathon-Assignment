import React from "react";
import { Award, Star, TrendingUp } from "lucide-react";
import AnchoredPopover from "./AnchoredPopover";

export const BENGALURU_HUBS = [
  { label: "MG Road (Central)", lat: 12.9756, lng: 77.6066 },
  { label: "Indiranagar", lat: 12.9784, lng: 77.6408 },
  { label: "Koramangala", lat: 12.9352, lng: 77.6245 },
  { label: "Whitefield", lat: 12.9698, lng: 77.75 },
  { label: "Hebbal", lat: 13.0358, lng: 77.597 },
  { label: "Jayanagar", lat: 12.9308, lng: 77.5838 },
  { label: "Marathahalli", lat: 12.9591, lng: 77.6974 },
  { label: "Electronic City", lat: 12.8452, lng: 77.6602 },
  { label: "HSR Layout", lat: 12.9121, lng: 77.6446 },
  { label: "Rajajinagar", lat: 12.9982, lng: 77.553 },
];

export const STATUS_LABELS = {
  available: "Available",
  on_job: "On Job",
  not_available: "Not Available",
};

export function getHubIndex(location) {
  let bestIdx = 0;
  let bestDist = Infinity;
  BENGALURU_HUBS.forEach((h, idx) => {
    const d = (h.lat - location.lat) ** 2 + (h.lng - location.lng) ** 2;
    if (d < bestDist) {
      bestDist = d;
      bestIdx = idx;
    }
  });
  return bestIdx;
}

export function getHubLabel(location) {
  return BENGALURU_HUBS[getHubIndex(location)].label;
}

function getPartnerStats(tech, activeResult) {
  const todayAssigned = activeResult
    ? activeResult.assignments.filter((a) => a.technician_id === tech.id).length
    : 0;

  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const isNewPartner = !tech.id.startsWith("BLR-");

  if (isNewPartner) {
    return {
      isNewPartner: true,
      totalCompleted: 0,
      rating: "New",
      onTimePct: "—",
      todayAssigned,
      weekly: days.map((day) => ({ day, jobs: 0 })),
      maxWeekly: 1,
    };
  }

  const hash = tech.id
    .split("")
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const totalCompleted = 48 + (hash % 75);
  const rating = `${(4.5 + (hash % 5) * 0.1).toFixed(1)} ★`;
  const onTimePct = `${91 + (hash % 8)}%`;

  const weekly = days.map((day, idx) => ({
    day,
    jobs: 1 + ((hash + idx * 3) % Math.max(2, tech.max_jobs)),
  }));
  const maxWeekly = Math.max(...weekly.map((d) => d.jobs), 1);

  return {
    isNewPartner: false,
    totalCompleted,
    rating,
    onTimePct,
    todayAssigned,
    weekly,
    maxWeekly,
  };
}

function getSlotIndicator(tech, todayAssigned) {
  if (tech.status === "not_available" || todayAssigned >= tech.max_jobs) {
    return {
      colorClass: "slot-dot-red",
      label: "Done for the day",
    };
  }
  if (todayAssigned > 0) {
    return {
      colorClass: "slot-dot-yellow",
      label: `Assigned (${tech.max_jobs - todayAssigned} slot${
        tech.max_jobs - todayAssigned > 1 ? "s" : ""
      } left)`,
    };
  }
  return {
    colorClass: "slot-dot-green",
    label: `Slots available (${tech.max_jobs} open)`,
  };
}

export default function PartnerPopover({
  tech,
  anchorRect,
  activeResult,
  onClose,
  onMouseEnter,
  onMouseLeave,
}) {
  if (!tech || !anchorRect) return null;
  const stats = getPartnerStats(tech, activeResult);
  const slotInfo = getSlotIndicator(tech, stats.todayAssigned);
  const statusKey = tech.status || "available";

  return (
    <AnchoredPopover
      anchorRect={anchorRect}
      onClose={onClose}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      title={tech.name}
      subtitle={`${tech.id} • ${getHubLabel(tech.location)}`}
    >
      <div className="pop-detail-list">
        <div className="pop-status-banner">
          <span className={`status-pill status-${statusKey}`}>
            {STATUS_LABELS[statusKey]}
          </span>
          <span className="slot-indicator">
            <span className={`slot-dot ${slotInfo.colorClass}`} />
            <span>{slotInfo.label}</span>
          </span>
        </div>
        <div className="pop-stats-grid">
          <div className="pop-stat-box">
            <Award size={14} className="icon-blue" />
            <div>
              <div className="pop-stat-val">{stats.totalCompleted}</div>
              <div className="pop-stat-lbl">Jobs Done</div>
            </div>
          </div>
          <div className="pop-stat-box">
            <Star size={14} fill="#f59e0b" color="#f59e0b" />
            <div>
              <div className="pop-stat-val">{stats.rating}</div>
              <div className="pop-stat-lbl">Avg Rating</div>
            </div>
          </div>
          <div className="pop-stat-box">
            <TrendingUp size={14} className="icon-green" />
            <div>
              <div className="pop-stat-val">{stats.onTimePct}</div>
              <div className="pop-stat-lbl">On-Time</div>
            </div>
          </div>
          <div className="pop-stat-box">
            <div>
              <div className="pop-stat-val">
                {stats.todayAssigned}/{tech.max_jobs}
              </div>
              <div className="pop-stat-lbl">Today's Load</div>
            </div>
          </div>
        </div>

        <div className="pop-chart-box">
          <span className="pop-lbl">Jobs Completed (Last 7 Days)</span>
          {stats.isNewPartner ? (
            <p className="muted small" style={{ margin: "10px 0 2px" }}>
              No completed job history yet for this newly added partner.
            </p>
          ) : (
            <div className="mini-bar-chart">
              {stats.weekly.map((d) => (
                <div key={d.day} className="mini-bar-col">
                  <span className="mini-bar-num">{d.jobs}</span>
                  <div className="mini-bar-track">
                    <div
                      className="mini-bar-fill"
                      style={{
                        height: `${Math.round(
                          (d.jobs / stats.maxWeekly) * 100
                        )}%`,
                      }}
                    />
                  </div>
                  <span className="mini-bar-day">{d.day}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <span className="pop-lbl">Certified Skills</span>
          <div className="tech-skill-badges" style={{ marginTop: "6px" }}>
            {tech.skills.map((sk) => (
              <span key={sk} className="tech-skill-badge">
                {sk}
              </span>
            ))}
          </div>
        </div>
      </div>
    </AnchoredPopover>
  );
}
