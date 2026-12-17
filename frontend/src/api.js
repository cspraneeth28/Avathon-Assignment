export async function fetchScenarios() {
  const res = await fetch("/api/scenarios");
  if (!res.ok) throw new Error(`Failed to fetch scenarios: ${res.status}`);
  return res.json();
}

export async function fetchScenarioState(scenarioId) {
  const res = await fetch(`/api/scenarios/${scenarioId}/state`);
  if (!res.ok) throw new Error(`Failed to load scenario state: ${res.status}`);
  return res.json();
}

export async function compareAllocations(technicians, requests, config) {
  const res = await fetch("/api/allocate/compare", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ technicians, requests, config }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Comparison failed (${res.status}): ${text}`);
  }
  return res.json();
}

export async function createPartnerApi(scenarioId, tech) {
  const res = await fetch(`/api/scenarios/${scenarioId}/partners`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(tech),
  });
  if (!res.ok) throw new Error(`Failed to add partner: ${res.status}`);
  return res.json();
}

export async function updatePartnerApi(partnerId, tech) {
  const res = await fetch(`/api/partners/${partnerId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(tech),
  });
  if (!res.ok) throw new Error(`Failed to update partner: ${res.status}`);
  return res.json();
}

export async function deletePartnerApi(partnerId) {
  const res = await fetch(`/api/partners/${partnerId}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Failed to delete partner: ${res.status}`);
  return res.json();
}

export async function createOrderApi(scenarioId, req) {
  const res = await fetch(`/api/scenarios/${scenarioId}/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  if (!res.ok) throw new Error(`Failed to add order: ${res.status}`);
  return res.json();
}

export async function updateOrderApi(orderId, req) {
  const res = await fetch(`/api/orders/${orderId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  if (!res.ok) throw new Error(`Failed to update order: ${res.status}`);
  return res.json();
}

export async function deleteOrderApi(orderId) {
  const res = await fetch(`/api/orders/${orderId}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Failed to delete order: ${res.status}`);
  return res.json();
}

export async function updateConfigApi(scenarioId, config) {
  const res = await fetch(`/api/scenarios/${scenarioId}/config`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(config),
  });
  if (!res.ok) throw new Error(`Failed to save config: ${res.status}`);
  return res.json();
}

export async function assignScenarioApi(scenarioId, algorithm) {
  const res = await fetch(
    `/api/scenarios/${scenarioId}/assign?algorithm=${encodeURIComponent(
      algorithm
    )}`,
    { method: "POST" }
  );
  if (!res.ok) throw new Error(`Assign failed: ${res.status}`);
  return res.json();
}

export async function syncScenarioApi(scenarioId) {
  const res = await fetch(`/api/scenarios/${scenarioId}/sync`, {
    method: "POST",
  });
  if (!res.ok) throw new Error(`Sync failed: ${res.status}`);
  return res.json();
}

export async function resetScenarioApi(scenarioId) {
  const res = await fetch(`/api/scenarios/${scenarioId}/reset`, {
    method: "POST",
  });
  if (!res.ok) throw new Error(`Reset failed: ${res.status}`);
  return res.json();
}

export async function createCopilotSessionApi(
  scenarioId,
  entityType,
  entityId,
  forceNew = false,
  previousSessionId = null
) {
  const res = await fetch("/api/copilot/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      scenario_id: scenarioId,
      entity_type: entityType,
      entity_id: entityId,
      force_new: forceNew,
      previous_session_id: previousSessionId,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Copilot session failed (${res.status}): ${text}`);
  }
  return res.json();
}

export async function listCopilotSessionsApi(scenarioId, entityType, entityId) {
  const params = new URLSearchParams({
    scenario_id: scenarioId,
    entity_type: entityType,
    entity_id: entityId,
  });
  const res = await fetch(`/api/copilot/sessions?${params.toString()}`);
  if (!res.ok) throw new Error(`Failed to load history: ${res.status}`);
  return res.json();
}

export async function getCopilotSessionApi(sessionId) {
  const res = await fetch(`/api/copilot/sessions/${sessionId}`);
  if (!res.ok) throw new Error(`Failed to load session: ${res.status}`);
  return res.json();
}

export async function fetchRuleAuditsApi(scenarioId) {
  const res = await fetch(`/api/scenarios/${scenarioId}/rules/audit`);
  if (!res.ok) throw new Error(`Failed to load rule audits: ${res.status}`);
  return res.json();
}

export async function applySuggestedRulesApi(scenarioId, payload) {
  const res = await fetch(`/api/scenarios/${scenarioId}/rules/apply`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Failed to apply rules: ${res.status}`);
  return res.json();
}

export async function fetchStrategyInsightApi(scenarioId, payload) {
  const res = await fetch(`/api/scenarios/${scenarioId}/insights`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Insight failed (${res.status}): ${text}`);
  }
  return res.json();
}

export async function askCopilotApi(sessionId, question) {
  const res = await fetch(`/api/copilot/sessions/${sessionId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Copilot error (${res.status}): ${text}`);
  }
  return res.json();
}

export function formatMinutes(mins) {
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}
