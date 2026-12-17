PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS scenarios (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS partners (
    id TEXT PRIMARY KEY,
    scenario_id TEXT NOT NULL,
    name TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    skills TEXT NOT NULL,
    shift_start_min INTEGER NOT NULL,
    shift_end_min INTEGER NOT NULL,
    max_jobs INTEGER NOT NULL DEFAULT 4,
    status TEXT NOT NULL DEFAULT 'available'
        CHECK (status IN ('available', 'on_job', 'not_available')),
    FOREIGN KEY (scenario_id) REFERENCES scenarios(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS service_orders (
    id TEXT PRIMARY KEY,
    scenario_id TEXT NOT NULL,
    title TEXT NOT NULL,
    customer TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    required_skills TEXT NOT NULL,
    window_start_min INTEGER NOT NULL,
    window_end_min INTEGER NOT NULL,
    duration_mins INTEGER NOT NULL,
    priority TEXT NOT NULL DEFAULT 'normal'
        CHECK (priority IN ('emergency', 'high', 'normal')),
    status TEXT NOT NULL DEFAULT 'new'
        CHECK (status IN ('new', 'in_progress', 'completed', 'cancelled')),
    assigned_partner_id TEXT,
    scheduled_start_min INTEGER,
    scheduled_end_min INTEGER,
    travel_distance_km REAL,
    estimated_cost_inr REAL,
    FOREIGN KEY (scenario_id) REFERENCES scenarios(id) ON DELETE CASCADE,
    FOREIGN KEY (assigned_partner_id) REFERENCES partners(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS dispatch_configs (
    scenario_id TEXT PRIMARY KEY,
    travel_weight REAL NOT NULL DEFAULT 1.0,
    priority_weight REAL NOT NULL DEFAULT 10.0,
    balance_weight REAL NOT NULL DEFAULT 2.0,
    speed_kmh REAL NOT NULL DEFAULT 40.0,
    max_travel_km REAL NOT NULL DEFAULT 50.0,
    fuel_rate_per_km REAL NOT NULL DEFAULT 5.0,
    base_hourly_rate REAL NOT NULL DEFAULT 250.0,
    skill_premium_per_skill REAL NOT NULL DEFAULT 100.0,
    emergency_bonus_inr REAL NOT NULL DEFAULT 300.0,
    consumables_per_job_inr REAL NOT NULL DEFAULT 100.0,
    sla_penalty_emergency_inr REAL NOT NULL DEFAULT 2500.0,
    sla_penalty_high_inr REAL NOT NULL DEFAULT 1000.0,
    sla_penalty_normal_inr REAL NOT NULL DEFAULT 400.0,
    FOREIGN KEY (scenario_id) REFERENCES scenarios(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS copilot_sessions (
    session_id TEXT PRIMARY KEY,
    scenario_id TEXT NOT NULL,
    entity_type TEXT NOT NULL CHECK (entity_type IN ('partner', 'order', 'rules')),
    entity_id TEXT NOT NULL,
    context_snapshot TEXT NOT NULL,
    summary TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (scenario_id) REFERENCES scenarios(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS copilot_conversations (
    conversation_id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    model TEXT NOT NULL DEFAULT 'llama3.2',
    created_at TEXT NOT NULL,
    FOREIGN KEY (session_id) REFERENCES copilot_sessions(session_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS dispatch_rule_audit (
    audit_id TEXT PRIMARY KEY,
    scenario_id TEXT NOT NULL,
    session_id TEXT,
    conversation_id TEXT,
    updated_by TEXT NOT NULL DEFAULT 'Supervisor',
    updated_at TEXT NOT NULL,
    recommended_strategy TEXT NOT NULL,
    previous_config TEXT NOT NULL,
    new_config TEXT NOT NULL,
    why_description TEXT NOT NULL,
    FOREIGN KEY (scenario_id) REFERENCES scenarios(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS partner_job_history (
    id TEXT PRIMARY KEY,
    partner_id TEXT NOT NULL,
    order_id TEXT NOT NULL,
    service_title TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    area TEXT NOT NULL,
    completed_date TEXT NOT NULL,
    rating REAL NOT NULL,
    on_time INTEGER NOT NULL DEFAULT 1,
    supervisor_note TEXT NOT NULL,
    earnings_inr REAL NOT NULL,
    FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS strategy_insights (
    insight_id TEXT PRIMARY KEY,
    scenario_id TEXT NOT NULL,
    algorithm TEXT NOT NULL CHECK (algorithm IN ('greedy', 'hungarian', 'regret')),
    is_recommended INTEGER NOT NULL DEFAULT 0,
    config_snapshot TEXT NOT NULL,
    metrics_snapshot TEXT NOT NULL,
    bullet_points TEXT NOT NULL,
    model TEXT NOT NULL DEFAULT 'llama3.2',
    created_at TEXT NOT NULL,
    FOREIGN KEY (scenario_id) REFERENCES scenarios(id) ON DELETE CASCADE
);
