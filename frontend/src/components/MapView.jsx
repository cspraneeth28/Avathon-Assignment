import React, { useMemo } from "react";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Marker,
  Polyline,
  Popup,
  Tooltip,
} from "react-leaflet";
import L from "leaflet";
import { formatMinutes } from "../api";

function createTechTriangleIcon(color) {
  return L.divIcon({
    className: "tech-triangle-marker",
    html: `<svg width="22" height="20" viewBox="0 0 22 20" style="display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.35));"><polygon points="11,2 20,18 2,18" fill="${color}" stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round"/></svg>`,
    iconSize: [22, 20],
    iconAnchor: [11, 11],
    popupAnchor: [0, -10],
  });
}

const TECH_COLORS = [
  "#2563eb",
  "#7c3aed",
  "#059669",
  "#d97706",
  "#db2777",
  "#0891b2",
];

const PRIORITY_COLORS = {
  emergency: "#dc2626",
  high: "#ea580c",
  normal: "#0d9488",
};

export default function MapView({
  technicians,
  requests,
  activeResult,
  results,
  selectedAlgo,
  onSelectAlgo,
}) {
  const techColorMap = useMemo(() => {
    const map = {};
    technicians.forEach((t, idx) => {
      map[t.id] = TECH_COLORS[idx % TECH_COLORS.length];
    });
    return map;
  }, [technicians]);

  const unassignedIds = useMemo(() => {
    if (!activeResult) return new Set();
    return new Set(activeResult.unassigned.map((u) => u.request_id));
  }, [activeResult]);

  const center = useMemo(() => {
    const pts = [
      ...technicians.map((t) => t.location),
      ...requests.map((r) => r.location),
    ];
    if (pts.length === 0) return [12.9716, 77.5946];
    const avgLat = pts.reduce((s, p) => s + p.lat, 0) / pts.length;
    const avgLng = pts.reduce((s, p) => s + p.lng, 0) / pts.length;
    return [avgLat, avgLng];
  }, [technicians, requests]);

  return (
    <div className="card map-card">
      <div className="card-header">
        <div>
          <h2>Bengaluru Dispatch Map</h2>
          <p className="muted small">
            Triangles = Technicians • Dots = Customer Requests (click any pin for details)
          </p>
        </div>
        <div className="algo-pills">
          {results.map((r) => (
            <button
              key={r.algorithm}
              className={`pill-btn ${
                selectedAlgo === r.algorithm ? "active" : ""
              }`}
              onClick={() => onSelectAlgo(r.algorithm)}
            >
              {r.algorithm === "hungarian"
                ? "Smart Batch"
                : r.algorithm === "regret"
                ? "Specialist-First"
                : "Quick Nearest"}
            </button>
          ))}
        </div>
      </div>

      <div className="map-wrapper">
        <MapContainer
          center={center}
          zoom={12}
          style={{ height: "490px", width: "100%", borderRadius: "10px" }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {/* Assignment routes */}
          {activeResult?.assignments.map((a) => {
            const color = techColorMap[a.technician_id] || "#2563eb";
            return (
              <Polyline
                key={`${a.technician_id}-${a.request_id}`}
                positions={[
                  [a.from_location.lat, a.from_location.lng],
                  [a.to_location.lat, a.to_location.lng],
                ]}
                pathOptions={{ color, weight: 3.5, opacity: 0.85 }}
              >
                <Tooltip sticky>
                  <div>
                    <strong>{a.technician_name}</strong> →{" "}
                    <strong>{a.request_title}</strong>
                    <br />
                    {a.travel_distance_km} km ({a.travel_time_mins} min) •{" "}
                    {formatMinutes(a.scheduled_start_min)}–
                    {formatMinutes(a.scheduled_end_min)}
                  </div>
                </Tooltip>
              </Polyline>
            );
          })}

          {/* Technician starting hubs */}
          {technicians.map((t) => {
            const color = techColorMap[t.id] || "#2563eb";
            return (
              <Marker
                key={t.id}
                position={[t.location.lat, t.location.lng]}
                icon={createTechTriangleIcon(color)}
                zIndexOffset={500}
              >
                <Popup>
                  <div className="map-popup">
                    <strong>Tech: {t.name}</strong> ({t.id})
                    <br />
                    Skills: {t.skills.join(", ")}
                    <br />
                    Shift: {formatMinutes(t.shift_start_min)}–
                    {formatMinutes(t.shift_end_min)} (max {t.max_jobs} jobs)
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {/* Repair requests */}
          {requests.map((r) => {
            const isUnassigned = unassignedIds.has(r.id);
            const pColor = PRIORITY_COLORS[r.priority] || "#0d9488";
            return (
              <CircleMarker
                key={r.id}
                center={[r.location.lat, r.location.lng]}
                radius={7}
                pathOptions={{
                  color: isUnassigned ? "#111827" : "#ffffff",
                  weight: isUnassigned ? 2.5 : 2,
                  dashArray: isUnassigned ? "3 3" : undefined,
                  fillColor: pColor,
                  fillOpacity: isUnassigned ? 0.45 : 0.95,
                }}
              >
                <Popup>
                  <div className="map-popup">
                    <strong>{r.title}</strong> ({r.id})
                    <br />
                    Customer: {r.customer}
                    <br />
                    Priority:{" "}
                    <span style={{ textTransform: "uppercase", color: pColor }}>
                      {r.priority}
                    </span>
                    <br />
                    Skills: {r.required_skills.join(", ")}
                    <br />
                    Window: {formatMinutes(r.window_start_min)}–
                    {formatMinutes(r.window_end_min)} ({r.duration_mins}m)
                    <br />
                    Status: {isUnassigned ? "UNASSIGNED" : "Assigned"}
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}
        </MapContainer>
      </div>

      <div className="map-legend">
        <span>
          <svg
            width="12"
            height="11"
            viewBox="0 0 12 11"
            style={{ verticalAlign: "middle", marginRight: "5px" }}
            aria-hidden="true"
          >
            <polygon points="6,1 11,10 1,10" fill="#2563eb" />
          </svg>
          Technician
        </span>
        <span>
          <span className="dot" style={{ background: "#dc2626" }} /> Emergency
          Request
        </span>
        <span>
          <span className="dot" style={{ background: "#ea580c" }} /> High
          Priority
        </span>
        <span>
          <span className="dot" style={{ background: "#0d9488" }} /> Normal
          Priority
        </span>
        <span>
          <span
            className="dot"
            style={{
              background: "transparent",
              border: "2px dashed #111827",
            }}
          />{" "}
          Unassigned
        </span>
      </div>
    </div>
  );
}
