import React, { useRef, useState } from "react";
import { formatMinutes } from "../api";
import PartnerPopover from "./PartnerPopover";

export default function ComparisonTable({ results, requests, technicians }) {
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

  if (!results || results.length === 0) return null;

  // Build lookup: algo -> request_id -> assignment | unassigned
  const lookup = {};
  results.forEach((res) => {
    const map = {};
    res.assignments.forEach((a) => {
      map[a.request_id] = { status: "assigned", data: a };
    });
    res.unassigned.forEach((u) => {
      map[u.request_id] = { status: "unassigned", data: u };
    });
    lookup[res.algorithm] = map;
  });

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2>Side-by-Side Assignment Comparison & Explanations</h2>
          <p className="muted">
            Compare which technician each algorithm selected for every request,
            along with decision rationale.
          </p>
        </div>
      </div>

      <div className="table-scroll">
        <table className="compare-table">
          <thead>
            <tr>
              <th>Request</th>
              <th>Req. Skills & Window</th>
              {results.map((r) => (
                <th key={r.algorithm}>{r.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {requests.map((req) => (
              <tr key={req.id}>
                <td>
                  <div className="req-cell">
                    <span className={`prio-tag prio-${req.priority}`}>
                      {req.priority}
                    </span>
                    <strong>
                      {req.id}: {req.title}
                    </strong>
                    <span className="muted small">{req.customer}</span>
                  </div>
                </td>
                <td>
                  <div className="small">
                    <div>{req.required_skills.join(", ")}</div>
                    <div className="muted">
                      {formatMinutes(req.window_start_min)}–
                      {formatMinutes(req.window_end_min)} ({req.duration_mins}m)
                    </div>
                  </div>
                </td>
                {results.map((res) => {
                  const entry = lookup[res.algorithm]?.[req.id];
                  if (!entry) return <td key={res.algorithm}>—</td>;

                  if (entry.status === "unassigned") {
                    return (
                      <td key={res.algorithm} className="cell-unassigned">
                        <div className="unassigned-pill">Unassigned</div>
                        <div className="explanation-text">
                          {entry.data.reason}
                        </div>
                      </td>
                    );
                  }

                  const a = entry.data;
                  return (
                    <td key={res.algorithm} className="cell-assigned">
                      <div className="assigned-header">
                        <div
                          className="row-link-btn"
                          onMouseEnter={(e) => {
                            const tech = technicians?.find(
                              (t) => t.id === a.technician_id
                            );
                            if (tech) {
                              cancelClose();
                              setSelectedPartnerPop({
                                tech,
                                res,
                                rect: e.currentTarget.getBoundingClientRect(),
                              });
                            }
                          }}
                          onMouseLeave={scheduleClose}
                        >
                          <strong>{a.technician_name}</strong>
                        </div>
                        <span className="muted small">
                          {a.travel_distance_km} km •{" "}
                          {formatMinutes(a.scheduled_start_min)}–
                          {formatMinutes(a.scheduled_end_min)}
                        </span>
                      </div>
                      <div className="explanation-text">{a.explanation}</div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedPartnerPop && (
        <PartnerPopover
          tech={selectedPartnerPop.tech}
          anchorRect={selectedPartnerPop.rect}
          activeResult={selectedPartnerPop.res}
          onClose={() => setSelectedPartnerPop(null)}
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
        />
      )}
    </div>
  );
}
