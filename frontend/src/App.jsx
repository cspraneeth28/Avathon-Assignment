import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, SlidersHorizontal, X } from "lucide-react";
import {
  applySuggestedRulesApi,
  assignScenarioApi,
  compareAllocations,
  createOrderApi,
  createPartnerApi,
  deleteOrderApi,
  deletePartnerApi,
  fetchRuleAuditsApi,
  fetchScenarios,
  fetchScenarioState,
  resetScenarioApi,
  syncScenarioApi,
  updateConfigApi,
  updateOrderApi,
  updatePartnerApi,
} from "./api";
import BookServiceDrawer from "./components/BookServiceDrawer";
import CopilotDrawer from "./components/CopilotDrawer";
import DispatchSchedule from "./components/DispatchSchedule";
import MapView from "./components/MapView";
import MetricsPanel from "./components/MetricsPanel";
import OrdersManager from "./components/OrdersManager";
import OverviewSummaryCards from "./components/OverviewSummaryCards";
import RulesPanel from "./components/RulesPanel";
import Sidebar from "./components/Sidebar";
import TeamManager from "./components/TeamManager";

const DEFAULT_CONFIG = {
  travel_weight: 1.0,
  priority_weight: 10.0,
  balance_weight: 2.0,
  speed_kmh: 40.0,
  max_travel_km: 50.0,
  fuel_rate_per_km: 5.0,
  base_hourly_rate: 250.0,
  skill_premium_per_skill: 100.0,
  emergency_bonus_inr: 300.0,
  consumables_per_job_inr: 100.0,
  sla_penalty_emergency_inr: 2500.0,
  sla_penalty_high_inr: 1000.0,
  sla_penalty_normal_inr: 400.0,
};

export default function App() {
  const [scenarios, setScenarios] = useState([]);
  const [selectedScenarioId, setSelectedScenarioId] = useState("");
  const [technicians, setTechnicians] = useState([]);
  const [requests, setRequests] = useState([]);
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [comparison, setComparison] = useState(null);
  const [selectedAlgo, setSelectedAlgo] = useState("hungarian");
  const [activeView, setActiveView] = useState("overview");
  const [isBookOpen, setIsBookOpen] = useState(false);
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const [copilotTarget, setCopilotTarget] = useState(null);
  const [ordersAssigned, setOrdersAssigned] = useState(false);
  const [savedAssignments, setSavedAssignments] = useState({});
  const [ruleAudits, setRuleAudits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState("");
  const [error, setError] = useState("");

  const loadScenarioFromDb = async (scenarioId) => {
    const [state, audits] = await Promise.all([
      fetchScenarioState(scenarioId),
      fetchRuleAuditsApi(scenarioId),
    ]);
    setSelectedScenarioId(state.scenario.id);
    setTechnicians(state.scenario.technicians);
    setRequests(state.scenario.requests);
    setConfig(state.config || DEFAULT_CONFIG);
    setRuleAudits(audits || []);
    const saved = state.saved_assignments || {};
    setSavedAssignments(saved);
    setOrdersAssigned(Object.keys(saved).length > 0);
  };

  useEffect(() => {
    let cancelled = false;
    fetchScenarios()
      .then(async (data) => {
        if (cancelled) return;
        setScenarios(data);
        if (data.length > 0) {
          await loadScenarioFromDb(data[0].id);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (technicians.length === 0 || requests.length === 0) return;
    if (skipNextCompareRef.current) {
      skipNextCompareRef.current = false;
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    compareAllocations(technicians, requests, config)
      .then((res) => {
        if (!cancelled) {
          setComparison(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [technicians, requests, config]);

  const handleSelectScenario = (id) => {
    setSelectedScenarioId(id);
    setCopilotTarget(null);
    loadScenarioFromDb(id).catch((err) => setError(err.message));
  };

  const handleChangeConfig = (nextConfig) => {
    setConfig(nextConfig);
    if (selectedScenarioId) {
      updateConfigApi(selectedScenarioId, nextConfig).catch((err) =>
        setError(err.message)
      );
    }
  };

  const handleReset = async () => {
    if (!selectedScenarioId) return;
    try {
      const state = await resetScenarioApi(selectedScenarioId);
      setTechnicians(state.scenario.technicians);
      setRequests(state.scenario.requests);
      setConfig(state.config || DEFAULT_CONFIG);
      setSavedAssignments({});
      setOrdersAssigned(false);
      setSyncMessage("Scenario reset to defaults in database.");
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddRequest = async (newReq) => {
    setRequests((prev) => [newReq, ...prev]);
    if (selectedScenarioId) {
      createOrderApi(selectedScenarioId, newReq).catch((err) =>
        setError(err.message)
      );
    }
  };

  const handleUpdateRequest = async (updatedReq) => {
    setRequests((prev) =>
      prev.map((r) => (r.id === updatedReq.id ? updatedReq : r))
    );
    updateOrderApi(updatedReq.id, updatedReq).catch((err) =>
      setError(err.message)
    );
  };

  const handleDeleteRequest = async (reqId) => {
    if (requests.length <= 1) return;
    setRequests((prev) => prev.filter((r) => r.id !== reqId));
    deleteOrderApi(reqId).catch((err) => setError(err.message));
  };

  const handleAddTechnician = async (newTech) => {
    setTechnicians((prev) => [...prev, newTech]);
    if (selectedScenarioId) {
      createPartnerApi(selectedScenarioId, newTech).catch((err) =>
        setError(err.message)
      );
    }
  };

  const handleUpdateTechnician = async (updatedTech) => {
    setTechnicians((prev) =>
      prev.map((t) => (t.id === updatedTech.id ? updatedTech : t))
    );
    updatePartnerApi(updatedTech.id, updatedTech).catch((err) =>
      setError(err.message)
    );
  };

  const handleDeleteTechnician = async (techId) => {
    if (technicians.length <= 1) return;
    setTechnicians((prev) => prev.filter((t) => t.id !== techId));
    deletePartnerApi(techId).catch((err) => setError(err.message));
  };

  const syncingRef = useRef(false);
  const skipNextCompareRef = useRef(false);

  const handleSync = useCallback(async () => {
    if (syncingRef.current || !selectedScenarioId) return;
    syncingRef.current = true;
    setSyncing(true);
    setError("");
    try {
      const res = await syncScenarioApi(selectedScenarioId);
      setTechnicians(res.technicians);
      setRequests(res.requests);
      setLastSyncedAt(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    } catch (err) {
      setError(err.message);
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [selectedScenarioId]);

  useEffect(() => {
    if (!selectedScenarioId) return;
    let timerId = null;

    const scheduleMidnightSync = () => {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        0,
        0
      );
      const msUntilMidnight = nextMidnight.getTime() - now.getTime();
      timerId = setTimeout(() => {
        handleSync();
        scheduleMidnightSync();
      }, msUntilMidnight);
    };

    scheduleMidnightSync();
    return () => {
      if (timerId) clearTimeout(timerId);
    };
  }, [selectedScenarioId, handleSync]);

  const handleAutoAssign = async (algoId) => {
    const algo = algoId || selectedAlgo;
    setSelectedAlgo(algo);
    try {
      const res = await assignScenarioApi(selectedScenarioId, algo);
      setComparison(res);
      const chosen =
        res.results.find((r) => r.algorithm === algo) || res.results[0];
      if (chosen) {
        const assignedTechIds = new Set(
          chosen.assignments.map((a) => a.technician_id)
        );
        skipNextCompareRef.current = true;
        setTechnicians((prev) =>
          prev.map((t) =>
            assignedTechIds.has(t.id) && (t.status || "available") === "available"
              ? { ...t, status: "on_job" }
              : t
          )
        );
        setSavedAssignments((prev) => {
          const next = { ...prev };
          chosen.assignments.forEach((a) => {
            next[a.request_id] = a;
          });
          return next;
        });
      }
      setOrdersAssigned(true);
      return res;
    } catch (err) {
      setError(err.message);
      return null;
    }
  };

  const handleApplySuggestedRules = async (
    suggestedPlan,
    sessionId,
    conversationId
  ) => {
    if (!selectedScenarioId || !suggestedPlan) return;
    try {
      const res = await applySuggestedRulesApi(selectedScenarioId, {
        recommended_strategy: suggestedPlan.recommended_strategy,
        config: suggestedPlan.config,
        why_description: suggestedPlan.why_description,
        session_id: sessionId,
        conversation_id: conversationId,
        updated_by: "Supervisor",
      });
      setConfig(res.config);
      setSelectedAlgo(res.recommended_strategy);
      setRuleAudits((prev) => [res.audit, ...prev]);
      setSyncMessage(
        `Applied Copilot rules (${res.recommended_strategy}) and logged to audit history.`
      );
    } catch (err) {
      setError(err.message);
    }
  };

  const activeScenario = useMemo(
    () => scenarios.find((s) => s.id === selectedScenarioId),
    [scenarios, selectedScenarioId]
  );

  const activeResult = useMemo(() => {
    if (!comparison?.results) return null;
    return (
      comparison.results.find((r) => r.algorithm === selectedAlgo) ||
      comparison.results[0]
    );
  }, [comparison, selectedAlgo]);

  const recommendedAlgo = useMemo(() => {
    if (!comparison?.results?.length) return "hungarian";
    return [...comparison.results].sort((a, b) => {
      if (b.metrics.fulfillment_rate_pct !== a.metrics.fulfillment_rate_pct) {
        return b.metrics.fulfillment_rate_pct - a.metrics.fulfillment_rate_pct;
      }
      return (
        (a.metrics.total_cost_with_sla_inr || 0) -
        (b.metrics.total_cost_with_sla_inr || 0)
      );
    })[0].algorithm;
  }, [comparison]);

  return (
    <div className="dashboard-layout">
      <Sidebar
        scenarios={scenarios}
        selectedScenarioId={selectedScenarioId}
        onSelectScenario={handleSelectScenario}
        activeView={activeView}
        onSelectView={(view) => {
          setIsRulesOpen(false);
          setActiveView(view);
        }}
        isRulesOpen={isRulesOpen}
        onOpenRules={() => setIsRulesOpen(true)}
        technicianCount={technicians.length}
        requestCount={requests.length}
        onOpenBookDrawer={() => setIsBookOpen(true)}
        loading={loading}
      />

      <main className="dashboard-main">
        {activeScenario && (
          <div className="page-header-row">
            <div className="page-header">
              <h1>
                {activeView === "overview" && "Dispatch Overview"}
                {activeView === "team" && "Partner Roster"}
                {activeView === "orders" && "Customer Service Orders"}
              </h1>
            </div>

            <div className="sync-controls">
              {lastSyncedAt && (
                <span className="muted small">Last synced {lastSyncedAt}</span>
              )}
              <button
                type="button"
                className="btn-outline sync-btn"
                onClick={() => setIsRulesOpen(true)}
              >
                <SlidersHorizontal size={14} />
                <span>Dispatch Rules</span>
              </button>
              <button
                type="button"
                className="btn-outline sync-btn"
                onClick={handleSync}
                disabled={syncing || loading}
              >
                <RefreshCw
                  size={14}
                  className={syncing ? "spin-icon" : ""}
                />
                <span>{syncing ? "Syncing..." : "Sync"}</span>
              </button>
            </div>
          </div>
        )}

        {syncMessage && (
          <div className="sync-banner">
            <span>{syncMessage}</span>
            <button
              type="button"
              className="sync-dismiss"
              onClick={() => setSyncMessage("")}
            >
              ✕
            </button>
          </div>
        )}

        {error && <div className="error-banner">{error}</div>}

        {activeView === "overview" && comparison && (
          <div className="view-stack">
            <OverviewSummaryCards
              technicians={technicians}
              requests={requests}
              activeResult={activeResult}
              onNavigate={setActiveView}
            />

            <MetricsPanel
              results={comparison.results}
              selectedAlgo={selectedAlgo}
              onSelectAlgo={setSelectedAlgo}
              onAutoAssign={handleAutoAssign}
              assignedAlgo={ordersAssigned ? selectedAlgo : null}
              scenarioId={selectedScenarioId}
            />

            <div className="workspace-split">
              <div className="workspace-map">
                <MapView
                  technicians={technicians}
                  requests={requests}
                  activeResult={activeResult}
                  results={comparison.results}
                  selectedAlgo={selectedAlgo}
                  onSelectAlgo={setSelectedAlgo}
                />
              </div>

              <div className="card workspace-schedule">
                <div className="card-header" style={{ marginBottom: "10px" }}>
                  <div>
                    <h2>Service Schedule</h2>
                    <p className="muted small">
                      Chronological bookings for the selected plan
                    </p>
                  </div>
                </div>
                <DispatchSchedule
                  activeResult={activeResult}
                  technicians={technicians}
                  requests={requests}
                />
              </div>
            </div>
          </div>
        )}

        {activeView === "team" && (
          <TeamManager
            technicians={technicians}
            activeResult={activeResult}
            onOpenCopilot={setCopilotTarget}
            onAddTechnician={handleAddTechnician}
            onUpdateTechnician={handleUpdateTechnician}
            onDeleteTechnician={handleDeleteTechnician}
          />
        )}

        {activeView === "orders" && (
          <OrdersManager
            requests={requests}
            technicians={technicians}
            activeResult={activeResult}
            savedAssignments={savedAssignments}
            showAssignments={ordersAssigned}
            onOpenCopilot={setCopilotTarget}
            onAddRequest={handleAddRequest}
            onUpdateRequest={handleUpdateRequest}
            onDeleteRequest={handleDeleteRequest}
          />
        )}

      </main>

      {isRulesOpen && (
        <div className="drawer-backdrop" onClick={() => setIsRulesOpen(false)}>
          <div
            className="side-drawer rules-side-drawer"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Dispatch Rules"
          >
            <div className="rules-drawer-close-row">
              <button
                type="button"
                className="icon-btn-sm"
                onClick={() => setIsRulesOpen(false)}
                aria-label="Close Dispatch Rules"
              >
                <X size={16} />
              </button>
            </div>
            <RulesPanel
              config={config}
              onChangeConfig={handleChangeConfig}
              onReset={handleReset}
              scenarioId={selectedScenarioId}
              ruleAudits={ruleAudits}
              onOpenCopilot={(target) => {
                setCopilotTarget(target);
              }}
            />
          </div>
        </div>
      )}

      <BookServiceDrawer
        isOpen={isBookOpen}
        onClose={() => setIsBookOpen(false)}
        onAddRequest={handleAddRequest}
      />

      <CopilotDrawer
        target={copilotTarget}
        scenarioId={selectedScenarioId}
        onClose={() => setCopilotTarget(null)}
        onApplyRules={handleApplySuggestedRules}
      />
    </div>
  );
}
