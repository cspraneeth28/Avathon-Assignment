import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Pencil,
  Trash2,
  Plus,
  Check,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
  Clock,
  Phone,
  MapPin,
  Star,
  User,
  MessageSquare,
  Bot,
} from "lucide-react";
import { formatMinutes } from "../api";
import AnchoredPopover from "./AnchoredPopover";
import PartnerPopover from "./PartnerPopover";
import PaginationBar, { PAGE_SIZE } from "./PaginationBar";

const ALL_SKILLS = ["HVAC", "Electrical", "Plumbing", "Networking", "General"];

const PRIORITY_OPTIONS = [
  { value: "emergency", label: "Emergency" },
  { value: "high", label: "High" },
  { value: "normal", label: "Normal" },
];

const ORDER_STATUS_OPTIONS = [
  { value: "new", label: "New" },
  { value: "in_progress", label: "In Progress" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

const ORDER_STATUS_LABELS = {
  new: "New",
  in_progress: "In Progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

const PRIORITY_RANK = {
  emergency: 3,
  high: 2,
  normal: 1,
};

const BENGALURU_AREAS = [
  { label: "MG Road / UB City", lat: 12.9716, lng: 77.596 },
  { label: "Indiranagar", lat: 12.9784, lng: 77.6408 },
  { label: "Koramangala", lat: 12.9352, lng: 77.6245 },
  { label: "Whitefield", lat: 12.9855, lng: 77.7365 },
  { label: "Hebbal / Manyata", lat: 13.0458, lng: 77.6203 },
  { label: "Jayanagar / JP Nagar", lat: 12.9063, lng: 77.5857 },
  { label: "Marathahalli / Bellandur", lat: 12.9279, lng: 77.6762 },
  { label: "Electronic City", lat: 12.8505, lng: 77.663 },
  { label: "HSR Layout", lat: 12.9081, lng: 77.6476 },
  { label: "Rajajinagar / Malleswaram", lat: 13.011, lng: 77.555 },
];

function getAreaIndex(location) {
  let bestIdx = 0;
  let bestDist = Infinity;
  BENGALURU_AREAS.forEach((a, idx) => {
    const d = (a.lat - location.lat) ** 2 + (a.lng - location.lng) ** 2;
    if (d < bestDist) {
      bestDist = d;
      bestIdx = idx;
    }
  });
  return bestIdx;
}

function getAreaLabel(location) {
  return BENGALURU_AREAS[getAreaIndex(location)].label;
}

function getOrderCustomerDetails(req, areaLabel) {
  const hash = req.id
    .split("")
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const names = [
    "Rajesh Sharma",
    "Sneha Iyer",
    "Arvind Nair",
    "Kavita Reddy",
    "Manoj Verma",
    "Deepika Hegde",
    "Nikhil Joshi",
    "Pooja Kulkarni",
  ];
  const phoneSuffix = String(10000 + (hash * 137) % 89999);
  const contactName = names[hash % names.length];
  const phone = `+91 98450 ${phoneSuffix}`;
  const address = `${12 + (hash % 85)}, 2nd Main, ${req.customer}, ${areaLabel}, Bengaluru 5600${10 + (hash % 85)}`;
  const description = `Customer reported "${req.title}" at ${req.customer}. Requires ${req.required_skills.join(" & ")} specialist with diagnostic tools (est. ${req.duration_mins} mins).`;

  const status = req.status || "new";
  let rating = null;
  let feedback = "Service not yet completed — rating will appear after completion.";
  if (status === "completed") {
    rating = (4.4 + (hash % 6) * 0.1).toFixed(1);
    feedback =
      "Partner arrived on time, diagnosed the issue quickly, and left the workspace clean.";
  } else if (status === "in_progress") {
    rating = (4.5 + (hash % 5) * 0.1).toFixed(1);
    feedback = "Work currently underway; customer confirmed initial inspection.";
  } else if (status === "cancelled") {
    feedback = "Order was cancelled by the customer prior to dispatch.";
  }

  return { contactName, phone, address, description, rating, feedback };
}
function getInitials(name) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function OrdersManager({
  requests,
  technicians,
  activeResult,
  savedAssignments,
  showAssignments,
  onOpenCopilot,
  onAddRequest,
  onUpdateRequest,
  onDeleteRequest,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [skillFilter, setSkillFilter] = useState("ALL");
  const [areaFilter, setAreaFilter] = useState("ALL");
  const [sortConfig, setSortConfig] = useState({ key: "priority", dir: "desc" });
  const [currentPage, setCurrentPage] = useState(1);

  const [selectedOrderPop, setSelectedOrderPop] = useState(null);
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
    closeTimerRef.current = setTimeout(() => {
      setSelectedOrderPop(null);
      setSelectedPartnerPop(null);
    }, 180);
  };

  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState(null);

  const [newTitle, setNewTitle] = useState("");
  const [newCustomer, setNewCustomer] = useState("");
  const [newAreaIdx, setNewAreaIdx] = useState(0);
  const [newSkills, setNewSkills] = useState(["HVAC"]);
  const [newPriority, setNewPriority] = useState("high");
  const [newStatus, setNewStatus] = useState("new");
  const [newDuration, setNewDuration] = useState(60);

  const toggleSkill = (list, setList, skill) => {
    if (list.includes(skill)) {
      if (list.length === 1) return;
      setList(list.filter((s) => s !== skill));
    } else {
      setList([...list, skill]);
    }
  };

  const handleSort = (key) => {
    setSortConfig((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" }
    );
  };

  const assignmentMap = useMemo(() => {
    const map = {};
    if (!activeResult) return map;
    activeResult.assignments.forEach((a) => {
      map[a.request_id] = { status: "assigned", data: a };
    });
    activeResult.unassigned.forEach((u) => {
      // Preserve the partner who completed a finished order
      const req = requests.find((r) => r.id === u.request_id);
      if (req?.status === "completed" && savedAssignments?.[u.request_id]) {
        map[u.request_id] = {
          status: "completed_by",
          data: savedAssignments[u.request_id],
        };
      } else if (req?.status === "completed") {
        map[u.request_id] = { status: "completed_no_record", data: u };
      } else if (req?.status === "cancelled") {
        map[u.request_id] = { status: "cancelled", data: u };
      } else {
        map[u.request_id] = { status: "unassigned", data: u };
      }
    });
    return map;
  }, [activeResult, requests, savedAssignments]);

  const handleAssignClick = async () => {
    if (isAssigning) return;
    setIsAssigning(true);
    setAssignBanner("");
    const minDelay = new Promise((resolve) => setTimeout(resolve, 1100));
    try {
      const [res] = await Promise.all([onAutoAssign(selectedAlgo), minDelay]);
      const chosen =
        res?.results?.find((r) => r.algorithm === selectedAlgo) || activeResult;
      if (chosen) {
        setAssignBanner(
          `Assigned ${chosen.metrics.assigned_count} of ${chosen.metrics.total_requests} orders (${chosen.metrics.total_travel_km} km total drive)`
        );
      }
    } finally {
      setIsAssigning(false);
    }
  };

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = requests.filter((r) => {
      const areaName = getAreaLabel(r.location);
      const orderStatus = r.status || "new";
      const matchesSearch =
        !q ||
        r.title.toLowerCase().includes(q) ||
        r.customer.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        areaName.toLowerCase().includes(q);
      const matchesPriority =
        priorityFilter === "ALL" || r.priority === priorityFilter;
      const matchesStatus =
        statusFilter === "ALL" || orderStatus === statusFilter;
      const matchesSkill =
        skillFilter === "ALL" ||
        r.required_skills.some(
          (s) => s.toLowerCase() === skillFilter.toLowerCase()
        );
      const matchesArea = areaFilter === "ALL" || areaName === areaFilter;
      return (
        matchesSearch &&
        matchesPriority &&
        matchesStatus &&
        matchesSkill &&
        matchesArea
      );
    });

    const dirMult = sortConfig.dir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortConfig.key) {
        case "id":
          return a.id.localeCompare(b.id) * dirMult;
        case "title":
          return a.title.localeCompare(b.title) * dirMult;
        case "area":
          return (
            getAreaLabel(a.location).localeCompare(getAreaLabel(b.location)) *
            dirMult
          );
        case "status":
          return (
            (a.status || "new").localeCompare(b.status || "new") * dirMult
          );
        case "skills":
          return (
            (a.required_skills.length - b.required_skills.length ||
              a.required_skills
                .join(",")
                .localeCompare(b.required_skills.join(","))) * dirMult
          );
        case "window":
          return (a.window_start_min - b.window_start_min) * dirMult;
        case "priority":
          return (
            (PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]) * dirMult
          );
        case "assigned": {
          const nameA = assignmentMap[a.id]?.data?.technician_name || "zzz";
          const nameB = assignmentMap[b.id]?.data?.technician_name || "zzz";
          return nameA.localeCompare(nameB) * dirMult;
        }
        default:
          return 0;
      }
    });
  }, [
    requests,
    searchQuery,
    priorityFilter,
    statusFilter,
    skillFilter,
    areaFilter,
    sortConfig,
    assignmentMap,
  ]);

  const renderSortIcon = (key) => {
    if (sortConfig.key !== key) {
      return <ArrowUpDown size={13} className="sort-icon-muted" />;
    }
    return sortConfig.dir === "asc" ? (
      <ArrowUp size={13} />
    ) : (
      <ArrowDown size={13} />
    );
  };

  const handleAdd = (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const area = BENGALURU_AREAS[newAreaIdx] || BENGALURU_AREAS[0];
    onAddRequest({
      id: `AWB-${Math.floor(100000 + Math.random() * 900000)}`,
      title: newTitle.trim(),
      customer: newCustomer.trim() || area.label,
      location: { lat: area.lat, lng: area.lng },
      required_skills: newSkills,
      window_start_min: 500,
      window_end_min: 720,
      duration_mins: 60 * newSkills.length,
      priority: newPriority,
      status: newStatus,
    });
    setNewTitle("");
    setNewCustomer("");
    setNewStatus("new");
    setShowAddForm(false);
  };

  const startEdit = (req) => {
    setEditingId(req.id);
    setEditDraft({ ...req, required_skills: [...req.required_skills] });
  };

  const saveEdit = () => {
    if (!editDraft || !editDraft.title.trim()) return;
    onUpdateRequest({
      ...editDraft,
      duration_mins: 60 * editDraft.required_skills.length,
    });
    setEditingId(null);
    setEditDraft(null);
  };

  const hasFilters =
    searchQuery.trim() !== "" ||
    priorityFilter !== "ALL" ||
    statusFilter !== "ALL" ||
    skillFilter !== "ALL" ||
    areaFilter !== "ALL";

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, priorityFilter, statusFilter, skillFilter, areaFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = filteredAndSorted.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  return (
    <div className="card team-table-card">
      <div className="card-header">
        <div>
          <h2>Customer Service Orders ({requests.length})</h2>
          <p className="muted small">
            Filter by priority, skill, or Bengaluru area. Click any column
            header to sort, or add/edit orders.
          </p>
        </div>
        <button
          type="button"
          className="btn-primary"
          onClick={() => setShowAddForm((v) => !v)}
        >
          <Plus size={15} />
          <span>{showAddForm ? "Close Form" : "Add Order"}</span>
        </button>
      </div>

      {showAddForm && (
        <form className="add-partner-box" onSubmit={handleAdd}>
          <div className="form-fields">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Service Issue (e.g. AC Gas Refill)"
              required
            />
            <input
              type="text"
              value={newCustomer}
              onChange={(e) => setNewCustomer(e.target.value)}
              placeholder="Customer / Address"
              required
            />
            <select
              value={newAreaIdx}
              onChange={(e) => setNewAreaIdx(Number(e.target.value))}
            >
              {BENGALURU_AREAS.map((a, idx) => (
                <option key={a.label} value={idx}>
                  Area: {a.label}
                </option>
              ))}
            </select>
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value)}
            >
              {PRIORITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Priority: {opt.label}
                </option>
              ))}
            </select>
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value)}
            >
              {ORDER_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Status: {opt.label}
                </option>
              ))}
            </select>
            <select
              value={newDuration}
              onChange={(e) => setNewDuration(Number(e.target.value))}
            >
              <option value={45}>45 mins</option>
              <option value={60}>60 mins</option>
              <option value={75}>75 mins</option>
              <option value={90}>90 mins</option>
            </select>
            <div className="skill-toggle-row">
              {ALL_SKILLS.map((sk) => {
                const active = newSkills.includes(sk);
                return (
                  <button
                    type="button"
                    key={sk}
                    className={`skill-pill ${active ? "skill-active" : ""}`}
                    onClick={() => toggleSkill(newSkills, setNewSkills, sk)}
                  >
                    {sk}
                  </button>
                );
              })}
            </div>
            <button type="submit" className="btn-primary">
              Save Order
            </button>
          </div>
        </form>
      )}

      <div className="table-filter-bar">
        <div className="search-input-wrap">
          <Search size={14} className="search-icon" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search order, customer, or ID..."
          />
        </div>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="filter-select"
        >
          <option value="ALL">All Priorities</option>
          {PRIORITY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              Priority: {opt.label}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="filter-select"
        >
          <option value="ALL">All Statuses</option>
          {ORDER_STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              Status: {opt.label}
            </option>
          ))}
        </select>

        <select
          value={skillFilter}
          onChange={(e) => setSkillFilter(e.target.value)}
          className="filter-select"
        >
          <option value="ALL">All Skills</option>
          {ALL_SKILLS.map((sk) => (
            <option key={sk} value={sk}>
              Skill: {sk}
            </option>
          ))}
        </select>

        <select
          value={areaFilter}
          onChange={(e) => setAreaFilter(e.target.value)}
          className="filter-select"
        >
          <option value="ALL">All Areas</option>
          {BENGALURU_AREAS.map((a) => (
            <option key={a.label} value={a.label}>
              Area: {a.label}
            </option>
          ))}
        </select>

        <div className="filter-meta">
          <span className="muted small">
            Showing {filteredAndSorted.length} of {requests.length}
          </span>
          {hasFilters && (
            <button
              type="button"
              className="btn-outline btn-xs"
              onClick={() => {
                setSearchQuery("");
                setPriorityFilter("ALL");
                setStatusFilter("ALL");
                setSkillFilter("ALL");
                setAreaFilter("ALL");
              }}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="table-scroll">
        <table className="partner-table">
          <thead>
            <tr>
              <th>
                <button
                  type="button"
                  className="sort-th-btn"
                  onClick={() => handleSort("id")}
                >
                  <span>ID</span>
                  {renderSortIcon("id")}
                </button>
              </th>
              <th>
                <button
                  type="button"
                  className="sort-th-btn"
                  onClick={() => handleSort("title")}
                >
                  <span>Service Order</span>
                  {renderSortIcon("title")}
                </button>
              </th>
              <th>
                <button
                  type="button"
                  className="sort-th-btn"
                  onClick={() => handleSort("area")}
                >
                  <span>Area</span>
                  {renderSortIcon("area")}
                </button>
              </th>
              <th>
                <button
                  type="button"
                  className="sort-th-btn"
                  onClick={() => handleSort("priority")}
                >
                  <span>Priority</span>
                  {renderSortIcon("priority")}
                </button>
              </th>
              <th>
                <button
                  type="button"
                  className="sort-th-btn"
                  onClick={() => handleSort("status")}
                >
                  <span>Status</span>
                  {renderSortIcon("status")}
                </button>
              </th>
              <th>
                <button
                  type="button"
                  className="sort-th-btn"
                  onClick={() => handleSort("skills")}
                >
                  <span>Required Skills</span>
                  {renderSortIcon("skills")}
                </button>
              </th>
              <th>
                <button
                  type="button"
                  className="sort-th-btn"
                  onClick={() => handleSort("window")}
                >
                  <span>Time Window</span>
                  {renderSortIcon("window")}
                </button>
              </th>
              <th>
                <button
                  type="button"
                  className="sort-th-btn"
                  onClick={() => handleSort("assigned")}
                >
                  <span>Assigned Partner</span>
                  {renderSortIcon("assigned")}
                </button>
              </th>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginatedRows.length === 0 ? (
              <tr>
                <td colSpan={9} className="empty-table-cell">
                  No service orders match the selected filters.
                </td>
              </tr>
            ) : (
              paginatedRows.map((req) => {
                const isEditing = editingId === req.id;

                if (isEditing && editDraft) {
                  return (
                    <tr key={req.id} className="row-editing">
                      <td className="muted small">{req.id}</td>
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                          <input
                            type="text"
                            className="table-edit-input"
                            value={editDraft.title}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                title: e.target.value,
                              })
                            }
                            placeholder="Issue Title"
                          />
                          <input
                            type="text"
                            className="table-edit-input"
                            value={editDraft.customer}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                customer: e.target.value,
                              })
                            }
                            placeholder="Customer"
                          />
                        </div>
                      </td>
                      <td>
                        <select
                          className="table-edit-input"
                          value={getAreaIndex(editDraft.location)}
                          onChange={(e) => {
                            const a = BENGALURU_AREAS[Number(e.target.value)];
                            setEditDraft({
                              ...editDraft,
                              location: { lat: a.lat, lng: a.lng },
                            });
                          }}
                        >
                          {BENGALURU_AREAS.map((a, idx) => (
                            <option key={a.label} value={idx}>
                              {a.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          className="table-edit-input"
                          value={editDraft.priority}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              priority: e.target.value,
                            })
                          }
                        >
                          {PRIORITY_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          className="table-edit-input"
                          value={editDraft.status || "new"}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              status: e.target.value,
                            })
                          }
                        >
                          {ORDER_STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <div className="skill-toggle-row">
                          {ALL_SKILLS.map((sk) => {
                            const active = editDraft.required_skills.includes(
                              sk
                            );
                            return (
                              <button
                                type="button"
                                key={sk}
                                className={`skill-pill ${
                                  active ? "skill-active" : ""
                                }`}
                                onClick={() =>
                                  toggleSkill(
                                    editDraft.required_skills,
                                    (next) =>
                                      setEditDraft({
                                        ...editDraft,
                                        required_skills: next,
                                      }),
                                    sk
                                  )
                                }
                              >
                                {sk}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="small muted">
                        {formatMinutes(req.window_start_min)} –{" "}
                        {formatMinutes(req.window_end_min)} ({req.duration_mins}
                        m)
                      </td>
                      <td className="small muted">—</td>
                      <td style={{ textAlign: "right" }}>
                        <div className="table-actions-right">
                          <button
                            type="button"
                            className="btn-primary btn-xs"
                            onClick={saveEdit}
                          >
                            <Check size={13} /> Save
                          </button>
                          <button
                            type="button"
                            className="btn-outline btn-xs"
                            onClick={() => {
                              setEditingId(null);
                              setEditDraft(null);
                            }}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr key={req.id}>
                    <td className="muted small">{req.id}</td>
                    <td>
                      <div
                        className="row-link-btn"
                        onMouseEnter={(e) => {
                          cancelClose();
                          setSelectedPartnerPop(null);
                          setSelectedOrderPop({
                            req,
                            rect: e.currentTarget.getBoundingClientRect(),
                          });
                        }}
                        onMouseLeave={scheduleClose}
                      >
                        <strong>{req.title}</strong>
                        <div className="muted small">{req.customer}</div>
                      </div>
                    </td>
                    <td className="small">{getAreaLabel(req.location)}</td>
                    <td>
                      <span className={`prio-tag prio-${req.priority}`}>
                        {req.priority}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`status-pill order-status-${
                          req.status || "new"
                        }`}
                      >
                        {ORDER_STATUS_LABELS[req.status || "new"]}
                      </span>
                    </td>
                    <td>
                      <div className="tech-skill-badges">
                        {req.required_skills.map((sk) => (
                          <span key={sk} className="tech-skill-badge">
                            {sk}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="small">
                      <div>
                        {formatMinutes(req.window_start_min)} –{" "}
                        {formatMinutes(req.window_end_min)}
                      </div>
                      <div className="muted small">
                        Est. {req.duration_mins} mins
                      </div>
                    </td>
                    <td>
                      {!showAssignments ? (
                        <span className="pending-assign-pill">
                          Assign in Overview
                        </span>
                      ) : assignmentMap[req.id]?.status === "assigned" ||
                        assignmentMap[req.id]?.status === "completed_by" ? (
                        <div className="assigned-partner-cell">
                          <div
                            className="row-link-btn"
                            onMouseEnter={(e) => {
                              const tech = technicians.find(
                                (t) =>
                                  t.id ===
                                  assignmentMap[req.id].data.technician_id
                              );
                              if (tech) {
                                cancelClose();
                                setSelectedOrderPop(null);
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
                                {getInitials(
                                  assignmentMap[req.id].data.technician_name
                                )}
                              </span>
                              <div>
                                <strong>
                                  {assignmentMap[req.id].data.technician_name}
                                </strong>
                                <div className="muted small">
                                  <Clock
                                    size={10}
                                    style={{ verticalAlign: "middle" }}
                                  />{" "}
                                  {formatMinutes(
                                    assignmentMap[req.id].data
                                      .scheduled_start_min
                                  )}{" "}
                                  •{" "}
                                  {
                                    assignmentMap[req.id].data
                                      .travel_distance_km
                                  }{" "}
                                  km • ₹
                                  {Math.round(
                                    assignmentMap[req.id].data
                                      .estimated_cost_inr || 0
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : assignmentMap[req.id]?.status === "completed_no_record" ? (
                        <span className="pending-assign-pill">Completed</span>
                      ) : assignmentMap[req.id]?.status === "cancelled" ? (
                        <span className="muted small">—</span>
                      ) : (
                        <span
                          className="unassigned-pill"
                          title={
                            assignmentMap[req.id]?.data?.reason ||
                            "No eligible partner"
                          }
                        >
                          Unassigned
                        </span>
                      )}
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <div className="table-actions-right">
                        <button
                          type="button"
                          className="icon-btn-sm icon-btn-copilot"
                          onClick={() =>
                            onOpenCopilot({
                              entityType: "order",
                              entityId: req.id,
                              label: req.title,
                            })
                          }
                          title={`Ask Copilot about ${req.id}`}
                        >
                          <Bot size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn-sm"
                          onClick={() => startEdit(req)}
                          title="Edit order"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn-sm icon-btn-danger"
                          onClick={() => onDeleteRequest(req.id)}
                          disabled={requests.length <= 1}
                          title={
                            requests.length <= 1
                              ? "Keep at least 1 order"
                              : "Remove order"
                          }
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <PaginationBar
        currentPage={safePage}
        totalItems={filteredAndSorted.length}
        onPageChange={setCurrentPage}
      />
      {selectedOrderPop && (() => {
        const { req, rect } = selectedOrderPop;
        const area = getAreaLabel(req.location);
        const details = getOrderCustomerDetails(req, area);
        return (
          <AnchoredPopover
            anchorRect={rect}
            onClose={() => setSelectedOrderPop(null)}
            onMouseEnter={cancelClose}
            onMouseLeave={scheduleClose}
            title={req.title}
            subtitle={`${req.id} • ${ORDER_STATUS_LABELS[req.status || "new"]}`}
          >
            <div className="pop-detail-list">
              <div className="pop-detail-item">
                <User size={14} className="pop-icon" />
                <div>
                  <span className="pop-lbl">Customer Name</span>
                  <strong>{details.contactName}</strong>
                </div>
              </div>
              <div className="pop-detail-item">
                <Phone size={14} className="pop-icon" />
                <div>
                  <span className="pop-lbl">Contact Number</span>
                  <strong>{details.phone}</strong>
                </div>
              </div>
              <div className="pop-detail-item">
                <MapPin size={14} className="pop-icon" />
                <div>
                  <span className="pop-lbl">Address</span>
                  <span>{details.address}</span>
                </div>
              </div>
              <div className="pop-desc-box">
                <span className="pop-lbl">Problem Description</span>
                <p>{details.description}</p>
              </div>
              <div className="pop-rating-box">
                <div className="pop-rating-head">
                  <span className="pop-lbl">Service Rating & Feedback</span>
                  {details.rating ? (
                    <span className="rating-badge">
                      <Star size={12} fill="#f59e0b" color="#f59e0b" />
                      {details.rating} / 5.0
                    </span>
                  ) : (
                    <span className="muted small">Pending</span>
                  )}
                </div>
                <div className="pop-feedback">
                  <MessageSquare size={13} className="pop-icon" />
                  <span>{details.feedback}</span>
                </div>
              </div>
            </div>
          </AnchoredPopover>
        );
      })()}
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
