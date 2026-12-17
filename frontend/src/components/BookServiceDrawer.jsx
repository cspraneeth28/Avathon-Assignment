import React, { useState } from "react";
import { X } from "lucide-react";

const ALL_SKILLS = ["HVAC", "Electrical", "Plumbing", "Networking"];

const BENGALURU_AREAS = [
  { label: "MG Road / UB City", lat: 12.9716, lng: 77.5946 },
  { label: "Indiranagar", lat: 12.9784, lng: 77.6408 },
  { label: "Koramangala", lat: 12.9352, lng: 77.6245 },
  { label: "Whitefield", lat: 12.9698, lng: 77.75 },
  { label: "Hebbal", lat: 13.0358, lng: 77.597 },
  { label: "Jayanagar", lat: 12.9308, lng: 77.5838 },
  { label: "HSR Layout", lat: 12.9121, lng: 77.6446 },
  { label: "Marathahalli", lat: 12.9591, lng: 77.6974 },
  { label: "Electronic City", lat: 12.8452, lng: 77.6602 },
];

export default function BookServiceDrawer({ isOpen, onClose, onAddRequest }) {
  const [title, setTitle] = useState("AC Cooling Issue");
  const [customer, setCustomer] = useState("Indiranagar 100ft Rd");
  const [skill, setSkill] = useState("HVAC");
  const [priority, setPriority] = useState("emergency");
  const [areaIdx, setAreaIdx] = useState(1);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const area = BENGALURU_AREAS[areaIdx] || BENGALURU_AREAS[0];
    onAddRequest({
      id: `AWB-${Math.floor(100000 + Math.random() * 900000)}`,
      title: title.trim() || "Service Booking",
      customer: customer.trim() || area.label,
      location: { lat: area.lat, lng: area.lng },
      required_skills: [skill],
      window_start_min: 500,
      window_end_min: 720,
      duration_mins: 60,
      priority,
    });
    onClose();
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div
        className="side-drawer"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Book Service"
      >
        <div className="side-drawer-header">
          <div>
            <h3>Book New Service</h3>
            <p className="muted small" style={{ margin: 0 }}>
              Add a customer booking and immediately recalculate all 3 plans.
            </p>
          </div>
          <button
            type="button"
            className="icon-btn-sm"
            onClick={onClose}
            aria-label="Close drawer"
          >
            <X size={16} />
          </button>
        </div>

        <form className="side-drawer-form" onSubmit={handleSubmit}>
          <div className="field-group">
            <label>Service Issue</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. AC Cooling Issue"
              required
            />
          </div>

          <div className="field-group">
            <label>Customer / Landmark</label>
            <input
              type="text"
              value={customer}
              onChange={(e) => setCustomer(e.target.value)}
              placeholder="e.g. UB City Tower"
              required
            />
          </div>

          <div className="field-group">
            <label>Bengaluru Area</label>
            <select
              value={areaIdx}
              onChange={(e) => setAreaIdx(Number(e.target.value))}
            >
              {BENGALURU_AREAS.map((a, idx) => (
                <option key={a.label} value={idx}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label>Required Skill</label>
            <select value={skill} onChange={(e) => setSkill(e.target.value)}>
              {ALL_SKILLS.map((sk) => (
                <option key={sk} value={sk}>
                  {sk}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label>Urgency</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            >
              <option value="emergency">Emergency</option>
              <option value="high">High Priority</option>
              <option value="normal">Normal</option>
            </select>
          </div>

          <div className="side-drawer-actions">
            <button type="button" className="btn-outline" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Add & Dispatch
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
