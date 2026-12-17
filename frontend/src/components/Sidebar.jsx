import React from "react";
import {
  Map,
  Users,
  ClipboardList,
  SlidersHorizontal,
  Plus,
} from "lucide-react";

export default function Sidebar({
  scenarios,
  selectedScenarioId,
  onSelectScenario,
  activeView,
  onSelectView,
  isRulesOpen,
  onOpenRules,
  technicianCount,
  requestCount,
  onOpenBookDrawer,
  loading,
}) {
  const navItems = [
    { id: "overview", label: "Dispatch Overview", icon: Map },
    {
      id: "team",
      label: `Partners (${technicianCount})`,
      icon: Users,
    },
    {
      id: "orders",
      label: `Orders (${requestCount})`,
      icon: ClipboardList,
    },
  ];

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="uc-logo" aria-label="Gotcha! Delivery Scooter">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="5.5" cy="17.5" r="2.5" />
            <circle cx="18.5" cy="17.5" r="2.5" />
            <path d="M8 17.5h6l2-7h3" />
            <path d="M16 10.5l-1.5-4h-3" />
            <path d="M3 14.5h4.5l2-4H13" />
            <rect x="3" y="6.5" width="5" height="4" rx="1" />
          </svg>
        </div>
        <div>
          <div className="sidebar-title">Gotcha!</div>
          <div className="sidebar-sub">Bengaluru Ops</div>
        </div>
      </div>

      <div className="sidebar-section">
        <label htmlFor="sidebar-scenario" className="sidebar-label">
          Active Scenario
        </label>
        <select
          id="sidebar-scenario"
          className="sidebar-select"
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

      <nav className="sidebar-nav">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id && !isRulesOpen;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${isActive ? "nav-item-active" : ""}`}
              onClick={() => onSelectView(item.id)}
            >
              <Icon size={17} />
              <span>{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          className={`nav-item ${isRulesOpen ? "nav-item-active" : ""}`}
          onClick={onOpenRules}
        >
          <SlidersHorizontal size={17} />
          <span>Dispatch Rules</span>
        </button>
      </nav>

      <div className="sidebar-footer">
        <button
          type="button"
          className="btn-primary sidebar-cta"
          onClick={onOpenBookDrawer}
        >
          <Plus size={16} />
          <span>Book Service</span>
        </button>

        <div className="sidebar-status">
          <span className="live-dot" />
          <span>
            Supervisor • {technicianCount} Partners • {requestCount} Bookings
          </span>
        </div>
      </div>
    </aside>
  );
}
