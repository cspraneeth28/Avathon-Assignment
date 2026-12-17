import React, { useRef, useState } from "react";
import { Clock, MapPin, AlertCircle, ChevronDown, ChevronUp } from "lucide-react";
import { formatMinutes } from "../api";
import PartnerPopover from "./PartnerPopover";

function getInitials(name) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function DispatchSchedule({
  activeResult,
  technicians,
  requests,
}) {
  const [expandedId, setExpandedId] = useState(null);
  const [selectedPartnerPop, setSelectedPartnerPop] = useState(null);
  const closeTimerRef = useRef(null);

  const cancelClose = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleClose = () => {
    cancelClose();
    closeTimerRef.current = setTimeout(() => setSelectedPartnerPop(null), 180);
  };

  if (!activeResult) return null;

  const activeUnassigned = activeResult.unassigned.filter((u) => {
    const req = requests?.find((r) => r.id === u.request_id);
    return !req || (req.status !== "completed" && req.status !== "cancelled");
  });

  const sortedAssignments = [...activeResult.assignments].sort(
    (a, b) => a.scheduled_start_min - b.scheduled_start_min
  );

  return (
    <div className="schedule-panel">
      {activeUnassigned.length > 0 && (
        <div className="unassigned-alert-box">
          <div className="unassigned-alert-head">
            <AlertCircle size={16} />
            <strong>
              {activeUnassigned.length} Unassigned Booking
              {activeUnassigned.length > 1 ? "s" : ""} (Needs Partner)
            </strong>
          </div>
          <div className="unassigned-list">
            {activeUnassigned.map((u) => (
              <div key={u.request_id} className="unassigned-row">
                <div className="unassigned-title">
                  <span className={`prio-tag prio-${u.priority}`}>
                    {u.priority}
                  </span>
                  <strong>{u.request_title}</strong>
                </div>
                <div className="muted small">{u.reason}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="schedule-list">
        {sortedAssignments.map((a) => {
          const isExpanded = expandedId === a.request_id;
          return (
            <div key={a.request_id} className="job-card">
              <div className="job-card-top">
                <div className="job-title-group">
                  <span className={`prio-tag prio-${a.priority}`}>
                    {a.priority}
                  </span>
                  <div>
                    <div className="job-name">{a.request_title}</div>
                    <div className="muted small">{a.customer}</div>
                  </div>
                </div>
                <div className="job-time-pill">
                  <Clock size={12} />
                  <span>
                    {formatMinutes(a.scheduled_start_min)} –{" "}
                    {formatMinutes(a.scheduled_end_min)}
                  </span>
                </div>
              </div>

              <div className="job-partner-bar">
                <div
                  className="row-link-btn"
                  style={{ width: "auto" }}
                  onMouseEnter={(e) => {
                    const tech = technicians?.find(
                      (t) => t.id === a.technician_id
                    );
                    if (tech) {
                      cancelClose();
                      setSelectedPartnerPop({
                        tech,
                        rect: e.currentTarget.getBoundingClientRect(),
                      });
                    }
                  }}
                  onMouseLeave={scheduleClose}
                >
                  <div className="partner-inline">
                    <span className="avatar-sm">
                      {getInitials(a.technician_name)}
                    </span>
                    <strong className="partner-name">
                      {a.technician_name}
                    </strong>
                  </div>
                </div>
                <div className="partner-right">
                  <span className="dist-chip">
                    <MapPin size={12} />
                    {a.travel_distance_km} km • ₹
                    {Math.round(a.estimated_cost_inr || 0)}
                  </span>
                  <button
                    type="button"
                    className="why-btn"
                    onClick={() =>
                      setExpandedId(isExpanded ? null : a.request_id)
                    }
                  >
                    <span>Why?</span>
                    {isExpanded ? (
                      <ChevronUp size={13} />
                    ) : (
                      <ChevronDown size={13} />
                    )}
                  </button>
                </div>
              </div>

              {isExpanded && <div className="job-reason">{a.explanation}</div>}
            </div>
          );
        })}
      </div>

      {selectedPartnerPop && (
        <PartnerPopover
          tech={selectedPartnerPop.tech}
          anchorRect={selectedPartnerPop.rect}
          activeResult={activeResult}
          onClose={() => setSelectedPartnerPop(null)}
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
        />
      )}
    </div>
  );
}
