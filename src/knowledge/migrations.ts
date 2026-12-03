import type { SqlPort } from '@/knowledge/types';

export const MIGRATION_1 = `
CREATE TABLE documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content_hash TEXT NOT NULL UNIQUE,
  is_synthetic INTEGER NOT NULL CHECK (is_synthetic IN (0, 1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE document_versions (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  content_hash TEXT NOT NULL,
  extracted_text TEXT NOT NULL,
  source_label TEXT,
  source_uri TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (document_id, version_number)
);

CREATE TABLE organisations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE record_links (
  id TEXT PRIMARY KEY,
  organisation_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  record_type TEXT NOT NULL,
  record_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (organisation_id, record_type, record_id)
);

CREATE TABLE explanation_sessions (
  id TEXT PRIMARY KEY,
  document_id TEXT REFERENCES documents(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('active', 'interrupted', 'completed')),
  card_index INTEGER NOT NULL,
  details_open INTEGER NOT NULL DEFAULT 0,
  evidence_open INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE cards (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES explanation_sessions(id) ON DELETE CASCADE,
  document_version_id TEXT REFERENCES document_versions(id) ON DELETE SET NULL,
  stable_key TEXT NOT NULL,
  category TEXT NOT NULL,
  heading TEXT NOT NULL,
  explanation TEXT NOT NULL,
  simplify_1 TEXT NOT NULL,
  simplify_2 TEXT NOT NULL,
  explanation_level INTEGER NOT NULL DEFAULT 0 CHECK (explanation_level IN (0, 1, 2)),
  review_status TEXT NOT NULL DEFAULT 'unreviewed' CHECK (review_status IN ('unreviewed', 'reviewed')),
  resolution_status TEXT NOT NULL DEFAULT 'unresolved' CHECK (resolution_status IN ('unresolved', 'resolved')),
  sort_order INTEGER NOT NULL,
  warnings_json TEXT NOT NULL DEFAULT '[]',
  UNIQUE (session_id, stable_key)
);

CREATE TABLE evidence_references (
  id TEXT PRIMARY KEY,
  card_id TEXT REFERENCES cards(id) ON DELETE CASCADE,
  document_version_id TEXT REFERENCES document_versions(id) ON DELETE SET NULL,
  label TEXT NOT NULL,
  detail TEXT NOT NULL,
  source_missing INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE facts (
  id TEXT PRIMARY KEY,
  document_version_id TEXT REFERENCES document_versions(id) ON DELETE CASCADE,
  card_stable_key TEXT,
  fact_type TEXT NOT NULL CHECK (fact_type IN ('price', 'date', 'obligation', 'condition')),
  value_text TEXT NOT NULL,
  previous_value_text TEXT,
  value_json TEXT,
  user_corrected INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE bookmarks (
  id TEXT PRIMARY KEY,
  card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  stale INTEGER NOT NULL DEFAULT 0,
  UNIQUE (card_id)
);

CREATE TABLE reminders (
  id TEXT PRIMARY KEY,
  card_id TEXT REFERENCES cards(id) ON DELETE SET NULL,
  document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
  due_at INTEGER NOT NULL,
  note TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE decisions (
  id TEXT PRIMARY KEY,
  card_id TEXT REFERENCES cards(id) ON DELETE SET NULL,
  document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
  statement TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE outcomes (
  id TEXT PRIMARY KEY,
  decision_id TEXT NOT NULL REFERENCES decisions(id) ON DELETE CASCADE,
  result TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE storage_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

INSERT INTO storage_meta (key, value) VALUES ('encryption_applied', '0');

CREATE INDEX idx_versions_document ON document_versions(document_id, version_number);
CREATE INDEX idx_cards_session ON cards(session_id);
CREATE INDEX idx_facts_version ON facts(document_version_id);
`;

export type Migration = {
  version: number;
  name: string;
  up: (db: SqlPort) => Promise<void>;
};

export const MIGRATION_3 = `
CREATE TABLE document_profiles (
  document_version_id TEXT PRIMARY KEY REFERENCES document_versions(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL,
  account_reference TEXT,
  billing_period TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE record_relationships (
  id TEXT PRIMARY KEY,
  left_document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  right_document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('suggested', 'confirmed', 'rejected', 'unlinked')),
  kind TEXT NOT NULL CHECK (kind IN ('exact-duplicate', 'possible-related')),
  reasons_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (left_document_id, right_document_id)
);

CREATE TABLE change_acknowledgements (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  previous_version_id TEXT NOT NULL,
  current_version_id TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  acknowledged_at INTEGER NOT NULL,
  UNIQUE (scope, fingerprint)
);
`;

export const MIGRATION_4 = `
CREATE TABLE cases (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'waiting', 'resolved', 'archived')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE case_links (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  UNIQUE (case_id, document_id)
);

CREATE TABLE ledger_entries (
  id TEXT PRIMARY KEY,
  case_id TEXT REFERENCES cases(id) ON DELETE CASCADE,
  document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
  source_missing INTEGER NOT NULL DEFAULT 0 CHECK (source_missing IN (0, 1)),
  kind TEXT NOT NULL CHECK (kind IN (
    'potential-reduction',
    'confirmed-change',
    'realised-refund',
    'realised-saving',
    'resolved-issue',
    'completed-action'
  )),
  stage TEXT NOT NULL CHECK (stage IN ('estimated', 'confirmed', 'realised')),
  amount TEXT,
  currency TEXT,
  coverage TEXT CHECK (coverage IS NULL OR coverage IN ('full', 'partial')),
  original_amount TEXT,
  recurrence TEXT CHECK (recurrence IS NULL OR recurrence IN ('one-off', 'recurring')),
  periods_in_window INTEGER,
  period_unit TEXT,
  baseline_label TEXT,
  baseline_start INTEGER,
  baseline_end INTEGER,
  comparison_label TEXT,
  comparison_start INTEGER,
  comparison_end INTEGER,
  evidence_excerpt TEXT,
  evidence_fact_id TEXT,
  user_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (user_confirmed IN (0, 1)),
  note TEXT NOT NULL DEFAULT '',
  fingerprint TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE case_events (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('document', 'change', 'reminder', 'draft', 'action', 'outcome')),
  title TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  occurred_at INTEGER NOT NULL,
  document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
  source_missing INTEGER NOT NULL DEFAULT 0 CHECK (source_missing IN (0, 1)),
  draft_state TEXT CHECK (draft_state IS NULL OR draft_state IN ('draft', 'sent')),
  action_state TEXT CHECK (action_state IS NULL OR action_state IN ('open', 'completed')),
  ledger_entry_id TEXT REFERENCES ledger_entries(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);

CREATE INDEX idx_case_links_case ON case_links(case_id);
CREATE INDEX idx_case_events_case ON case_events(case_id, occurred_at);
CREATE INDEX idx_ledger_case ON ledger_entries(case_id);
`;

export const personalMigrations: Migration[] = [
  {
    version: 1,
    name: 'personal_core',
    up: async (db) => {
      await db.exec(MIGRATION_1);
    },
  },
  {
    version: 3,
    name: 'matching_and_changes',
    up: async (db) => {
      await db.exec(MIGRATION_3);
    },
  },
  {
    version: 4,
    name: 'cases_and_ledger',
    up: async (db) => {
      await db.exec(MIGRATION_4);
    },
  },
];
