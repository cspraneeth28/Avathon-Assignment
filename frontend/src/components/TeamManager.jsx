import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Pencil,
  Trash2,
  UserPlus,
  Check,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
  Bot,
} from "lucide-react";
import { formatMinutes } from "../api";
import PartnerPopover, {
  BENGALURU_HUBS,
  STATUS_LABELS,
  getHubIndex,
  getHubLabel,
} from "./PartnerPopover";
import PaginationBar, { PAGE_SIZE } from "./PaginationBar";

const ALL_SKILLS = ["HVAC", "Electrical", "Plumbing", "Networking", "General"];

const STATUS_OPTIONS = [
  { value: "available", label: "Available" },
  { value: "on_job", label: "On Job" },
  { value: "not_available", label: "Not Available" },
];

export default function TeamManager({
  technicians,
  activeResult,
  onOpenCopilot,
  onAddTechnician,
  onUpdateTechnician,
  onDeleteTechnician,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [skillFilter, setSkillFilter] = useState("ALL");
  const [hubFilter, setHubFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [minJobsFilter, setMinJobsFilter] = useState(0);
  const [sortConfig, setSortConfig] = useState({ key: "name", dir: "asc" });
  const [currentPage, setCurrentPage] = useState(1);

  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState(null);
  const [selectedTechPop, setSelectedTechPop] = useState(null);
  const closeTimerRef = useRef(null);

  const cancelClose = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleClose = () => {
    cancelClose();
    closeTimerRef.current = setTimeout(() => setSelectedTechPop(null), 180);
  };

  const [newName, setNewName] = useState("");
  const [newHubIdx, setNewHubIdx] = useState(0);
  const [newSkills, setNewSkills] = useState(["HVAC", "Electrical"]);
  const [newMaxJobs, setNewMaxJobs] = useState(3);
  const [newStatus, setNewStatus] = useState("available");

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

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = technicians.filter((t) => {
      const hubName = getHubLabel(t.location);
      const techStatus = t.status || "available";
      const matchesSearch =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q) ||
        hubName.toLowerCase().includes(q);
      const matchesSkill =
        skillFilter === "ALL" ||
        t.skills.some((s) => s.toLowerCase() === skillFilter.toLowerCase());
      const matchesHub = hubFilter === "ALL" || hubName === hubFilter;
      const matchesStatus =
        statusFilter === "ALL" || techStatus === statusFilter;
      const matchesJobs = t.max_jobs >= minJobsFilter;
      return (
        matchesSearch &&
        matchesSkill &&
        matchesHub &&
        matchesStatus &&
        matchesJobs
      );
    });

    const dirMult = sortConfig.dir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortConfig.key) {
        case "id":
          return a.id.localeCompare(b.id) * dirMult;
        case "name":
          return a.name.localeCompare(b.name) * dirMult;
        case "hub":
          return (
            getHubLabel(a.location).localeCompare(getHubLabel(b.location)) *
            dirMult
          );
        case "status":
          return (
            (a.status || "available").localeCompare(b.status || "available") *
            dirMult
          );
        case "skills":
          return (
            (a.skills.length - b.skills.length ||
              a.skills.join(",").localeCompare(b.skills.join(","))) * dirMult
          );
        case "shift":
          return (a.shift_start_min - b.shift_start_min) * dirMult;
        case "max_jobs":
          return (a.max_jobs - b.max_jobs) * dirMult;
        default:
          return 0;
      }
    });
  }, [
    technicians,
    searchQuery,
    skillFilter,
    hubFilter,
    statusFilter,
    minJobsFilter,
    sortConfig,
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
    if (!newName.trim()) return;
    const hub = BENGALURU_HUBS[newHubIdx] || BENGALURU_HUBS[0];
    onAddTechnician({
      id: `T-${Date.now().toString().slice(-4)}`,
      name: newName.trim(),
      location: { lat: hub.lat, lng: hub.lng },
      skills: newSkills,
      shift_start_min: 480,
      shift_end_min: 1020,
      max_jobs: Number(newMaxJobs) || 3,
      status: newStatus,
    });
    setNewName("");
    setNewStatus("available");
    setShowAddForm(false);
  };

  const startEdit = (tech) => {
    setEditingId(tech.id);
    setEditDraft({ ...tech, skills: [...tech.skills] });
  };

  const saveEdit = () => {
    if (!editDraft || !editDraft.name.trim()) return;
    onUpdateTechnician(editDraft);
    setEditingId(null);
    setEditDraft(null);
  };

  const hasFilters =
    searchQuery.trim() !== "" ||
    skillFilter !== "ALL" ||
    hubFilter !== "ALL" ||
    statusFilter !== "ALL" ||
    minJobsFilter > 0;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, skillFilter, hubFilter, statusFilter, minJobsFilter]);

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
          <h2>Field Partners ({technicians.length})</h2>
          <p className="muted small">
            Filter by skill or capacity, click any column header to sort, or
            add/edit partners.
          </p>
        </div>
        <button
          type="button"
          className="btn-primary"
          onClick={() => setShowAddForm((v) => !v)}
        >
          <UserPlus size={15} />
          <span>{showAddForm ? "Close Form" : "Add Partner"}</span>
        </button>
      </div>

      {showAddForm && (
        <form className="add-partner-box" onSubmit={handleAdd}>
          <div className="form-fields">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Partner Full Name"
              required
            />
            <select
              value={newHubIdx}
              onChange={(e) => setNewHubIdx(Number(e.target.value))}
            >
              {BENGALURU_HUBS.map((h, idx) => (
                <option key={h.label} value={idx}>
                  Hub: {h.label}
                </option>
              ))}
            </select>
            <select
              value={newMaxJobs}
              onChange={(e) => setNewMaxJobs(Number(e.target.value))}
            >
              <option value={2}>Max 2 jobs/day</option>
              <option value={3}>Max 3 jobs/day</option>
              <option value={4}>Max 4 jobs/day</option>
              <option value={5}>Max 5 jobs/day</option>
            </select>
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value)}
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Status: {opt.label}
                </option>
              ))}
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
              Save Partner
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
            placeholder="Search partner name or ID..."
          />
        </div>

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
          value={hubFilter}
          onChange={(e) => setHubFilter(e.target.value)}
          className="filter-select"
        >
          <option value="ALL">All Hubs</option>
          {BENGALURU_HUBS.map((h) => (
            <option key={h.label} value={h.label}>
              Hub: {h.label}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="filter-select"
        >
          <option value="ALL">All Statuses</option>
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              Status: {opt.label}
            </option>
          ))}
        </select>

        <select
          value={minJobsFilter}
          onChange={(e) => setMinJobsFilter(Number(e.target.value))}
          className="filter-select"
        >
          <option value={0}>All Capacities</option>
          <option value={2}>Max Jobs ≥ 2</option>
          <option value={3}>Max Jobs ≥ 3</option>
          <option value={4}>Max Jobs ≥ 4</option>
        </select>

        <div className="filter-meta">
          <span className="muted small">
            Showing {filteredAndSorted.length} of {technicians.length}
          </span>
          {hasFilters && (
            <button
              type="button"
              className="btn-outline btn-xs"
              onClick={() => {
                setSearchQuery("");
                setSkillFilter("ALL");
                setHubFilter("ALL");
                setStatusFilter("ALL");
                setMinJobsFilter(0);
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
                  onClick={() => handleSort("name")}
                >
                  <span>Partner</span>
                  {renderSortIcon("name")}
                </button>
              </th>
              <th>
                <button
                  type="button"
                  className="sort-th-btn"
                  onClick={() => handleSort("hub")}
                >
                  <span>Hub</span>
                  {renderSortIcon("hub")}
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
                  <span>Skills</span>
                  {renderSortIcon("skills")}
                </button>
              </th>
              <th>
                <button
                  type="button"
                  className="sort-th-btn"
                  onClick={() => handleSort("shift")}
                >
                  <span>Shift Hours</span>
                  {renderSortIcon("shift")}
                </button>
              </th>
              <th>
                <button
                  type="button"
                  className="sort-th-btn"
                  onClick={() => handleSort("max_jobs")}
                >
                  <span>Max Jobs</span>
                  {renderSortIcon("max_jobs")}
                </button>
              </th>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginatedRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="empty-table-cell">
                  No partners match the selected filters.
                </td>
              </tr>
            ) : (
              paginatedRows.map((tech) => {
                const isEditing = editingId === tech.id;

                if (isEditing && editDraft) {
                  return (
                    <tr key={tech.id} className="row-editing">
                      <td className="muted small">{tech.id}</td>
                      <td>
                        <input
                          type="text"
                          className="table-edit-input"
                          value={editDraft.name}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, name: e.target.value })
                          }
                        />
                      </td>
                      <td>
                        <select
                          className="table-edit-input"
                          value={getHubIndex(editDraft.location)}
                          onChange={(e) => {
                            const h = BENGALURU_HUBS[Number(e.target.value)];
                            setEditDraft({
                              ...editDraft,
                              location: { lat: h.lat, lng: h.lng },
                            });
                          }}
                        >
                          {BENGALURU_HUBS.map((h, idx) => (
                            <option key={h.label} value={idx}>
                              {h.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          className="table-edit-input"
                          value={editDraft.status || "available"}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              status: e.target.value,
                            })
                          }
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <div className="skill-toggle-row">
                          {ALL_SKILLS.map((sk) => {
                            const active = editDraft.skills.includes(sk);
                            return (
                              <button
                                type="button"
                                key={sk}
                                className={`skill-pill ${
                                  active ? "skill-active" : ""
                                }`}
                                onClick={() =>
                                  toggleSkill(
                                    editDraft.skills,
                                    (next) =>
                                      setEditDraft({
                                        ...editDraft,
                                        skills: next,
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
                      <td className="muted small">
                        {formatMinutes(tech.shift_start_min)} –{" "}
                        {formatMinutes(tech.shift_end_min)}
                      </td>
                      <td>
                        <input
                          type="number"
                          min="1"
                          max="10"
                          className="table-edit-num"
                          value={editDraft.max_jobs}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              max_jobs: Math.max(
                                1,
                                Number(e.target.value) || 1
                              ),
                            })
                          }
                        />
                      </td>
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
                  <tr key={tech.id}>
                    <td className="muted small">{tech.id}</td>
                    <td>
                      <div
                        className="row-link-btn"
                        onMouseEnter={(e) => {
                          cancelClose();
                          setSelectedTechPop({
                            tech,
                            rect: e.currentTarget.getBoundingClientRect(),
                          });
                        }}
                        onMouseLeave={scheduleClose}
                      >
                        <div className="partner-inline">
                          <span className="avatar-sm">
                            {tech.name
                              .split(" ")
                              .map((n) => n[0])
                              .join("")
                              .slice(0, 2)
                              .toUpperCase()}
                          </span>
                          <strong>{tech.name}</strong>
                        </div>
                      </div>
                    </td>
                    <td className="small">{getHubLabel(tech.location)}</td>
                    <td>
                      <span
                        className={`status-pill status-${
                          tech.status || "available"
                        }`}
                      >
                        {STATUS_LABELS[tech.status || "available"]}
                      </span>
                    </td>
                    <td>
                      <div className="tech-skill-badges">
                        {tech.skills.map((sk) => (
                          <span key={sk} className="tech-skill-badge">
                            {sk}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="small">
                      {formatMinutes(tech.shift_start_min)} –{" "}
                      {formatMinutes(tech.shift_end_min)}
                    </td>
                    <td>
                      <span className="cap-pill">{tech.max_jobs} / day</span>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <div className="table-actions-right">
                        <button
                          type="button"
                          className="icon-btn-sm icon-btn-copilot"
                          onClick={() =>
                            onOpenCopilot({
                              entityType: "partner",
                              entityId: tech.id,
                              label: tech.name,
                            })
                          }
                          title={`Ask Copilot about ${tech.name}`}
                        >
                          <Bot size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn-sm"
                          onClick={() => startEdit(tech)}
                          title="Edit partner"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn-sm icon-btn-danger"
                          onClick={() => onDeleteTechnician(tech.id)}
                          disabled={technicians.length <= 1}
                          title={
                            technicians.length <= 1
                              ? "Keep at least 1 partner"
                              : "Remove partner"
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
      {selectedTechPop && (
        <PartnerPopover
          tech={selectedTechPop.tech}
          anchorRect={selectedTechPop.rect}
          activeResult={activeResult}
          onClose={() => setSelectedTechPop(null)}
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
        />
      )}
    </div>
  );
}
