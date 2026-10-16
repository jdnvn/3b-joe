export const GATEKEEPER_SCHEMA = `
CREATE TABLE IF NOT EXISTS systems (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  criticality TEXT NOT NULL,
  owner TEXT NOT NULL,
  levels TEXT NOT NULL,
  max_hours INTEGER NOT NULL DEFAULT 24
);
CREATE TABLE IF NOT EXISTS requests (
  id TEXT PRIMARY KEY,
  requester TEXT NOT NULL,
  system_id TEXT NOT NULL,
  level TEXT NOT NULL,
  duration_hours INTEGER NOT NULL,
  justification TEXT NOT NULL,
  ticket TEXT,
  status TEXT NOT NULL,
  risk_score INTEGER,
  risk_band TEXT,
  risk_findings TEXT,
  recommended_hours INTEGER,
  ai_summary TEXT,
  created_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by TEXT,
  decision_note TEXT,
  expires_at TEXT
);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  detail TEXT
);
CREATE INDEX IF NOT EXISTS requests_status ON requests(status);
`;

export const ASSAY_SCHEMA = `
CREATE TABLE IF NOT EXISTS vendors (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT,
  category TEXT NOT NULL,
  owner TEXT NOT NULL,
  requested_by TEXT NOT NULL,
  data_classes TEXT NOT NULL,
  touches_pii INTEGER NOT NULL DEFAULT 0,
  touches_prod INTEGER NOT NULL DEFAULT 0,
  sso INTEGER NOT NULL DEFAULT 0,
  scim INTEGER NOT NULL DEFAULT 0,
  annual_cost INTEGER,
  evidence_text TEXT,
  stage TEXT NOT NULL,
  inherent_risk INTEGER,
  residual_risk INTEGER,
  tier TEXT,
  ai_summary TEXT,
  ai_findings TEXT,
  ai_questions TEXT,
  decision_note TEXT,
  decided_by TEXT,
  created_at TEXT NOT NULL,
  reviewed_at TEXT,
  next_review TEXT
);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  detail TEXT
);
CREATE INDEX IF NOT EXISTS vendors_stage ON vendors(stage);
`;

export const BEACON_SCHEMA = `
CREATE TABLE IF NOT EXISTS components (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL,
  monitor_url TEXT,
  position INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  component_id TEXT NOT NULL,
  at TEXT NOT NULL,
  ok INTEGER NOT NULL,
  latency_ms INTEGER,
  detail TEXT
);
CREATE TABLE IF NOT EXISTS incidents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  status TEXT NOT NULL,
  impact TEXT NOT NULL,
  components TEXT NOT NULL,
  started_at TEXT NOT NULL,
  resolved_at TEXT,
  created_by TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS incident_updates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  incident_id TEXT NOT NULL,
  at TEXT NOT NULL,
  status TEXT NOT NULL,
  body TEXT NOT NULL,
  author TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  detail TEXT
);
CREATE INDEX IF NOT EXISTS checks_component_at ON checks(component_id, at);
`;
