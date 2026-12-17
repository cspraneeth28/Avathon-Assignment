import React, { useEffect, useRef, useState } from "react";
import {
  Bot,
  Send,
  X,
  Loader2,
  History,
  MessageSquarePlus,
  MessageSquare,
  CheckCircle2,
} from "lucide-react";
import {
  askCopilotApi,
  createCopilotSessionApi,
  getCopilotSessionApi,
  listCopilotSessionsApi,
} from "../api";

function formatTimestamp(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const STRATEGY_LABELS = {
  hungarian: "Smart Batch (Hungarian)",
  regret: "Specialist-First (Regret)",
  greedy: "Quick Nearest (Greedy)",
};

export default function CopilotDrawer({
  target,
  scenarioId,
  onClose,
  onApplyRules,
}) {
  const [appliedConvIds, setAppliedConvIds] = useState({});
  const [session, setSession] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [pendingTurn, setPendingTurn] = useState(null);
  const [initializing, setInitializing] = useState(false);
  const [sending, setSending] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historyList, setHistoryList] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);

  useEffect(() => {
    if (!target || !scenarioId) return;
    let cancelled = false;
    setInitializing(true);
    setError("");
    setShowHistory(false);
    setPendingTurn(null);

    createCopilotSessionApi(scenarioId, target.entityType, target.entityId, false)
      .then((res) => {
        if (!cancelled) {
          setSession(res);
          setMessages(res.conversations || []);
          setInitializing(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message);
          setInitializing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [target, scenarioId]);

  useEffect(() => {
    if (!showHistory) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, sending, pendingTurn, showHistory]);

  if (!target) return null;

  const suggestions =
    target.entityType === "rules"
      ? [
          "Minimize petrol and driving distance as much as possible.",
          "Maximize profit and avoid wasting multi-skilled specialists.",
          "Force Quick Nearest (Greedy) and prioritize emergencies.",
        ]
      : target.entityType === "partner"
      ? [
          "What are their skills, status & hourly rate?",
          "Which service orders are assigned to them?",
          "Tell me about their past job performance & notes.",
        ]
      : [
          "Who is assigned and what is the estimated ₹ cost?",
          "What skills, priority & time window are required?",
          "What is the current status and customer details?",
        ];

  const handleNewSession = async () => {
    if (initializing || sending) return;
    setInitializing(true);
    setShowHistory(false);
    setPendingTurn(null);
    setError("");
    try {
      const res = await createCopilotSessionApi(
        scenarioId,
        target.entityType,
        target.entityId,
        true,
        session?.session_id || null
      );
      setSession(res);
      setMessages(res.conversations || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setInitializing(false);
    }
  };

  const handleToggleHistory = async () => {
    const next = !showHistory;
    setShowHistory(next);
    if (next) {
      setLoadingHistory(true);
      setError("");
      try {
        const list = await listCopilotSessionsApi(
          scenarioId,
          target.entityType,
          target.entityId
        );
        setHistoryList(list);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoadingHistory(false);
      }
    }
  };

  const handleSelectHistorySession = async (sessionId) => {
    setInitializing(true);
    setShowHistory(false);
    setError("");
    try {
      const res = await getCopilotSessionApi(sessionId);
      setSession(res);
      setMessages(res.conversations || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setInitializing(false);
    }
  };

  const handleSend = async (textToAsk) => {
    const q = (textToAsk ?? input).trim();
    if (!q || !session || sending) return;
    if (!textToAsk) setInput("");
    setPendingTurn({
      question: q,
      created_at: new Date().toISOString(),
    });
    setSending(true);
    setError("");

    try {
      const turn = await askCopilotApi(session.session_id, q);
      setMessages((prev) => [...prev, turn]);
    } catch (err) {
      setError(err.message);
    } finally {
      setPendingTurn(null);
      setSending(false);
    }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div
        className="side-drawer copilot-drawer"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Copilot Assistant"
      >
        <div className="side-drawer-header">
          <div className="copilot-head-left">
            <div className="copilot-avatar">
              <Bot size={18} />
            </div>
            <div>
              <div className="copilot-title-row">
                <h3>Gotcha! Copilot</h3>
                <span className="copilot-model-pill">llama3.2</span>
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                {target.label} ({target.entityId})
              </p>
            </div>
          </div>
          <div className="copilot-header-actions">
            <button
              type="button"
              className="icon-btn-sm"
              onClick={handleNewSession}
              disabled={initializing || sending}
              title="New Session"
            >
              <MessageSquarePlus size={15} />
            </button>
            <button
              type="button"
              className={`icon-btn-sm ${showHistory ? "icon-btn-active" : ""}`}
              onClick={handleToggleHistory}
              disabled={initializing}
              title="Chat History"
            >
              <History size={15} />
            </button>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={onClose}
              aria-label="Close copilot"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {showHistory ? (
          <div className="copilot-chat-body">
            <div className="history-header-lbl">Past Chat Sessions</div>
            {loadingHistory ? (
              <div className="copilot-loading">
                <Loader2 size={16} className="spin-icon" />
                <span>Loading history...</span>
              </div>
            ) : historyList.length === 0 ? (
              <p className="muted small">No past chat sessions yet.</p>
            ) : (
              <div className="history-list">
                {historyList.map((item) => {
                  const isCurrent = session?.session_id === item.session_id;
                  return (
                    <button
                      key={item.session_id}
                      type="button"
                      className={`history-row-btn ${
                        isCurrent ? "history-row-active" : ""
                      }`}
                      onClick={() =>
                        handleSelectHistorySession(item.session_id)
                      }
                    >
                      <div className="history-row-top">
                        <MessageSquare size={13} />
                        <strong className="history-summary">
                          {item.summary}
                        </strong>
                      </div>
                      <div className="history-row-meta">
                        <span>{formatTimestamp(item.created_at)}</span>
                        <span>{item.message_count} messages</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="copilot-chat-body">
              {initializing && (
                <div className="copilot-loading">
                  <Loader2 size={18} className="spin-icon" />
                  <span>Starting Copilot...</span>
                </div>
              )}

              {!initializing &&
                messages.length === 0 &&
                !pendingTurn &&
                session && (
                  <div className="copilot-empty">
                    <p className="muted small">
                      Ask anything about <strong>{target.label}</strong>:
                    </p>
                    <div className="copilot-suggestions">
                      {suggestions.map((s) => (
                        <button
                          key={s}
                          type="button"
                          className="suggestion-chip"
                          onClick={() => handleSend(s)}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

              {messages.map((m) => (
                <div key={m.conversation_id} className="copilot-turn">
                  <div className="user-msg-wrap">
                    <div className="chat-bubble chat-user">{m.question}</div>
                    <span className="msg-timestamp">
                      {formatTimestamp(m.created_at)}
                    </span>
                  </div>
                  <div className="chat-bubble chat-bot">
                    <div>{m.answer}</div>
                    {m.suggested_plan && (
                      <div className="suggested-rules-box">
                        <div className="suggested-rules-head">
                          <strong>
                            Recommended:{" "}
                            {STRATEGY_LABELS[
                              m.suggested_plan.recommended_strategy
                            ] || m.suggested_plan.recommended_strategy}
                          </strong>
                        </div>
                        <div className="suggested-rules-params muted small">
                          Travel {m.suggested_plan.config.travel_weight}x •
                          Urgency {m.suggested_plan.config.priority_weight}x •
                          Balance {m.suggested_plan.config.balance_weight}x •
                          Max {m.suggested_plan.config.max_travel_km}km • Petrol
                          ₹{m.suggested_plan.config.fuel_rate_per_km}/km
                        </div>
                        <button
                          type="button"
                          className="btn-primary btn-xs"
                          disabled={!!appliedConvIds[m.conversation_id]}
                          onClick={async () => {
                            await onApplyRules(
                              m.suggested_plan,
                              session.session_id,
                              m.conversation_id
                            );
                            setAppliedConvIds((prev) => ({
                              ...prev,
                              [m.conversation_id]: true,
                            }));
                          }}
                        >
                          <CheckCircle2 size={13} />
                          <span>
                            {appliedConvIds[m.conversation_id]
                              ? "Applied to Dispatch Rules"
                              : "Apply Suggested Rules"}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {sending && pendingTurn && (
                <div className="copilot-turn">
                  <div className="user-msg-wrap">
                    <div className="chat-bubble chat-user">
                      {pendingTurn.question}
                    </div>
                    <span className="msg-timestamp">
                      {formatTimestamp(pendingTurn.created_at)}
                    </span>
                  </div>
                  <div className="chat-bubble chat-bot chat-typing">
                    <Loader2 size={14} className="spin-icon" />
                    <span>Thinking with llama3.2...</span>
                  </div>
                </div>
              )}

              {error && <div className="error-banner">{error}</div>}
              <div ref={endRef} />
            </div>

            <form
              className="copilot-input-bar"
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Copilot about this record..."
                disabled={initializing || sending || !session}
              />
              <button
                type="submit"
                className="btn-primary"
                disabled={initializing || sending || !session || !input.trim()}
              >
                <Send size={14} />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
