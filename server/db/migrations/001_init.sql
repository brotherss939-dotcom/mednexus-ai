-- MEDNEXUS AI schema (SQLite / zero-budget MVP). PostgreSQL port notes live in docs/ARCHITECTURE.md.
PRAGMA foreign_keys = ON;

CREATE TABLE organizations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  country_code TEXT NOT NULL DEFAULT 'AE',
  currency TEXT NOT NULL DEFAULT 'AED',
  timezone TEXT NOT NULL DEFAULT 'Asia/Dubai',
  date_format TEXT NOT NULL DEFAULT 'DD/MM/YYYY',
  data_region TEXT NOT NULL DEFAULT 'local',
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE hospitals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  city TEXT NOT NULL,
  country_code TEXT NOT NULL,
  beds_total INTEGER NOT NULL DEFAULT 0 CHECK (beds_total >= 0),
  beds_occupied INTEGER NOT NULL DEFAULT 0 CHECK (beds_occupied >= 0),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_hospitals_org ON hospitals(org_id);

CREATE TABLE departments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  hospital_id INTEGER NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  specialty_en TEXT NOT NULL,
  specialty_ar TEXT NOT NULL,
  head_name TEXT NOT NULL DEFAULT '',
  beds INTEGER NOT NULL DEFAULT 0,
  staff_count INTEGER NOT NULL DEFAULT 0,
  budget_usd INTEGER NOT NULL DEFAULT 0,
  kpi_score INTEGER NOT NULL DEFAULT 0,
  occupancy_pct INTEGER NOT NULL DEFAULT 0,
  wait_minutes INTEGER NOT NULL DEFAULT 0,
  satisfaction_pct INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_departments_org ON departments(org_id, hospital_id);

CREATE TABLE staff (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  hospital_id INTEGER NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  role_en TEXT NOT NULL,
  role_ar TEXT NOT NULL,
  email TEXT NOT NULL,
  shift TEXT NOT NULL DEFAULT 'day',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_staff_org ON staff(org_id);

CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','operations','clinician','viewer')),
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_users_org ON users(org_id);

CREATE TABLE patients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  is_synthetic INTEGER NOT NULL DEFAULT 1 CHECK (is_synthetic = 1),
  mrn TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  gender TEXT NOT NULL,
  birth_year INTEGER NOT NULL,
  nationality TEXT NOT NULL DEFAULT 'Synthetic',
  phone TEXT NOT NULL DEFAULT '',
  preferred_language TEXT NOT NULL DEFAULT 'en',
  consent_status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(org_id, mrn)
);

CREATE TABLE appointments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  hospital_id INTEGER NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
  patient_name TEXT NOT NULL,
  mrn TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL,
  department_ar TEXT NOT NULL DEFAULT '',
  appointment_date TEXT NOT NULL,
  appointment_time TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'consultation',
  channel TEXT NOT NULL DEFAULT 'demo_portal',
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','confirmed','completed','cancelled')),
  locale TEXT NOT NULL DEFAULT 'en',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_appointments_org_date ON appointments(org_id, appointment_date);

CREATE TABLE tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  hospital_id INTEGER NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  department TEXT NOT NULL,
  title_en TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'administrative',
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','done')),
  assignee TEXT NOT NULL DEFAULT '',
  due_date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_tasks_org_status ON tasks(org_id, status);

CREATE TABLE inventory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  hospital_id INTEGER NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  item_code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  category TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity >= 0),
  reorder_level INTEGER NOT NULL CHECK (reorder_level >= 0),
  unit TEXT NOT NULL DEFAULT 'units',
  expiry_date TEXT,
  supplier TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(org_id, item_code)
);

CREATE TABLE equipment (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  hospital_id INTEGER NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  category TEXT NOT NULL,
  serial TEXT NOT NULL,
  department TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'operational' CHECK (status IN ('operational','maintenance','offline')),
  utilization_pct INTEGER NOT NULL DEFAULT 0 CHECK (utilization_pct BETWEEN 0 AND 100),
  last_maintenance TEXT NOT NULL
);
CREATE INDEX idx_equipment_org ON equipment(org_id);

CREATE TABLE facilities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  hospital_id INTEGER NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  type TEXT NOT NULL,
  location TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'operational',
  area_sqm INTEGER NOT NULL DEFAULT 0,
  last_inspection TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  category TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT 'application/pdf',
  size_kb INTEGER NOT NULL DEFAULT 0,
  storage_ref TEXT NOT NULL,
  sensitivity TEXT NOT NULL DEFAULT 'confidential',
  status TEXT NOT NULL DEFAULT 'indexed',
  is_synthetic INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_documents_org_cat ON documents(org_id, category);

CREATE TABLE document_access (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  accessed_by TEXT NOT NULL,
  action TEXT NOT NULL,
  purpose TEXT NOT NULL,
  accessed_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_doc_access_doc ON document_access(document_id);

CREATE TABLE consents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  patient_id INTEGER NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('granted','withdrawn','pending')),
  granted_at TEXT,
  expires_at TEXT,
  notes TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
  kind TEXT NOT NULL DEFAULT 'soap' CHECK (kind IN ('soap','discharge')),
  title TEXT NOT NULL,
  encounter_ref TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','approved')),
  current_version INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL,
  approved_by TEXT,
  approved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_notes_org ON notes(org_id, updated_at);

CREATE TABLE note_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  content_json TEXT NOT NULL,
  change_reason TEXT NOT NULL DEFAULT 'draft_generated',
  created_by TEXT NOT NULL DEFAULT 'system',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(note_id, version)
);

CREATE TABLE operational_metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  hospital_id INTEGER NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  metric_date TEXT NOT NULL,
  metric_key TEXT NOT NULL,
  value REAL NOT NULL,
  synthetic INTEGER NOT NULL DEFAULT 1,
  UNIQUE(org_id, hospital_id, metric_date, metric_key)
);
CREATE INDEX idx_metrics_org_key_date ON operational_metrics(org_id, metric_key, metric_date);

CREATE TABLE enquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  patient_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en','ar')),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','escalated','resolved')),
  assigned_to TEXT NOT NULL DEFAULT '',
  is_synthetic INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_enquiries_org ON enquiries(org_id, status);

CREATE TABLE templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  template_key TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('sms','email','whatsapp_preview')),
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  subject_en TEXT NOT NULL DEFAULT '',
  subject_ar TEXT NOT NULL DEFAULT '',
  body_en TEXT NOT NULL,
  body_ar TEXT NOT NULL,
  UNIQUE(org_id, template_key)
);

CREATE TABLE reminders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  appointment_id INTEGER REFERENCES appointments(id) ON DELETE SET NULL,
  channel TEXT NOT NULL DEFAULT 'sms',
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en','ar')),
  template_key TEXT NOT NULL,
  audience TEXT NOT NULL DEFAULT 'patient',
  status TEXT NOT NULL DEFAULT 'outbox_preview' CHECK (status IN ('outbox_preview','discarded')),
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE agents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_key TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  description_en TEXT NOT NULL,
  description_ar TEXT NOT NULL,
  trigger_en TEXT NOT NULL,
  trigger_ar TEXT NOT NULL,
  permissions TEXT NOT NULL,
  requires_approval INTEGER NOT NULL DEFAULT 0 CHECK (requires_approval IN (0,1)),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(org_id, agent_key)
);

CREATE TABLE agent_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_id INTEGER NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  trigger_type TEXT NOT NULL,
  input_json TEXT NOT NULL DEFAULT '{}',
  output_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL CHECK (status IN ('success','failed','pending_approval','rejected')),
  validation TEXT NOT NULL DEFAULT 'passed',
  error TEXT NOT NULL DEFAULT '',
  requires_approval INTEGER NOT NULL DEFAULT 0,
  approved_by TEXT,
  approved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_agent_runs_org ON agent_runs(org_id, created_at);

CREATE TABLE research_references (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  citation_key TEXT NOT NULL,
  title TEXT NOT NULL,
  authors TEXT NOT NULL,
  source TEXT NOT NULL,
  year INTEGER NOT NULL,
  url TEXT NOT NULL,
  category TEXT NOT NULL,
  summary_en TEXT NOT NULL,
  summary_ar TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '',
  UNIQUE(org_id, citation_key)
);

CREATE TABLE research_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  reference_id INTEGER REFERENCES research_references(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  notes TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'workspace' CHECK (status IN ('workspace','exported')),
  created_by TEXT NOT NULL DEFAULT 'Demo researcher',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE clinical_topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  topic_key TEXT NOT NULL,
  title_en TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  summary_en TEXT NOT NULL,
  summary_ar TEXT NOT NULL,
  reference_keys TEXT NOT NULL,
  restricted INTEGER NOT NULL DEFAULT 1,
  UNIQUE(org_id, topic_key)
);

CREATE TABLE clinical_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  topic_id INTEGER NOT NULL REFERENCES clinical_topics(id) ON DELETE CASCADE,
  reviewer TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','approved_research','returned')),
  restriction_ack INTEGER NOT NULL DEFAULT 0 CHECK (restriction_ack IN (0,1)),
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT
);

CREATE TABLE regulatory_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  country_code TEXT NOT NULL,
  country_en TEXT NOT NULL,
  country_ar TEXT NOT NULL,
  authorities_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'assessment' CHECK (status IN ('assessment','evidence_required','consultant_review','ready_to_submit')),
  intended_use TEXT NOT NULL DEFAULT '',
  classification TEXT NOT NULL DEFAULT '',
  local_representative TEXT NOT NULL DEFAULT '',
  open_questions TEXT NOT NULL DEFAULT '',
  consultant_name TEXT NOT NULL DEFAULT '',
  consultant_notes TEXT NOT NULL DEFAULT '',
  data_location TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(org_id, country_code)
);

CREATE TABLE regulatory_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  country_code TEXT NOT NULL,
  category TEXT NOT NULL,
  title_en TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_review','complete','not_applicable')),
  evidence_ref TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_reg_items_org_country ON regulatory_items(org_id, country_code);

CREATE TABLE regulatory_evidence (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  country_code TEXT NOT NULL,
  item_id INTEGER REFERENCES regulatory_items(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  reference TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  uploaded_by TEXT NOT NULL,
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
  verified INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0,1)),
  verified_by TEXT,
  verified_at TEXT
);

CREATE TABLE integrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('fhir','hl7v2','dicom','rest')),
  name TEXT NOT NULL,
  endpoint TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'not_connected' CHECK (status IN ('not_connected','configured_untested','connected')),
  last_tested_at TEXT,
  notes TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE security_controls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  control_key TEXT NOT NULL,
  title_en TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('implemented','pending','failed')),
  owner TEXT NOT NULL,
  last_test_date TEXT,
  evidence TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  UNIQUE(org_id, control_key)
);

CREATE TABLE security_incidents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('low','medium','high','critical')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','contained','resolved')),
  owner TEXT NOT NULL,
  description TEXT NOT NULL,
  opened_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT
);

CREATE TABLE investor_milestones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  title_en TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('actual','planned')),
  status TEXT NOT NULL CHECK (status IN ('done','in_progress','planned','not_started')),
  target_date TEXT NOT NULL DEFAULT '',
  notes_en TEXT NOT NULL DEFAULT '',
  notes_ar TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE accelerators (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  country_code TEXT NOT NULL,
  name TEXT NOT NULL,
  eligibility_note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started','preparing','ready_to_apply')),
  next_step TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE accelerator_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  accelerator_id INTEGER NOT NULL REFERENCES accelerators(id) ON DELETE CASCADE,
  title_en TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0,1)),
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE imaging_samples (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  sample_ref TEXT NOT NULL,
  modality TEXT NOT NULL,
  body_region TEXT NOT NULL,
  description TEXT NOT NULL,
  description_ar TEXT NOT NULL,
  file_ref TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  rows INTEGER NOT NULL DEFAULT 512,
  columns INTEGER NOT NULL DEFAULT 512,
  is_synthetic INTEGER NOT NULL DEFAULT 1 CHECK (is_synthetic = 1),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(org_id, sample_ref)
);

CREATE TABLE imaging_evaluations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  sample_id INTEGER NOT NULL REFERENCES imaging_samples(id) ON DELETE CASCADE,
  model_ref TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'protocol_ready' CHECK (status IN ('protocol_ready','returned_for_fix','closed')),
  checks_json TEXT NOT NULL DEFAULT '[]',
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE saved_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  period TEXT NOT NULL,
  data_json TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_saved_reports_org ON saved_reports(org_id, created_at);

CREATE TABLE audit_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  actor TEXT NOT NULL,
  actor_role TEXT NOT NULL DEFAULT 'demo',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_audit_org_created ON audit_events(org_id, created_at);
