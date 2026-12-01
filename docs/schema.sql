-- Grievance Desk schema. Idempotent: safe to run twice. PostgreSQL 16.
-- Business time never uses now(); the app reads app_clock (see docs/RULES_TIME.md).
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS companies (
  id serial PRIMARY KEY, name text NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS packages (
  id serial PRIMARY KEY, code text NOT NULL UNIQUE, name text NOT NULL);
CREATE TABLE IF NOT EXISTS users (
  id serial PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('contractor','officer','admin')),
  company_id int REFERENCES companies(id),
  officer_level int CHECK (officer_level BETWEEN 1 AND 3),
  active boolean NOT NULL DEFAULT true,
  CHECK ((role='contractor') = (company_id IS NOT NULL)),
  CHECK ((role='officer') = (officer_level IS NOT NULL)));

CREATE TABLE IF NOT EXISTS routing_rules (
  id serial PRIMARY KEY, category text NOT NULL,
  package_id int NOT NULL REFERENCES packages(id),
  l1_id int NOT NULL REFERENCES users(id),
  l2_id int NOT NULL REFERENCES users(id),
  l3_id int NOT NULL REFERENCES users(id),
  UNIQUE (category, package_id));
CREATE TABLE IF NOT EXISTS sla_policy (
  level int PRIMARY KEY CHECK (level BETWEEN 1 AND 3),
  ack_days int, resolve_days int NOT NULL);
CREATE TABLE IF NOT EXISTS holidays (
  id serial PRIMARY KEY, date date NOT NULL UNIQUE, name text NOT NULL);
CREATE TABLE IF NOT EXISTS app_settings (
  key text PRIMARY KEY, value text NOT NULL);
CREATE TABLE IF NOT EXISTS app_clock (
  id int PRIMARY KEY CHECK (id = 1), offset_seconds bigint NOT NULL DEFAULT 0);
INSERT INTO app_clock (id) VALUES (1) ON CONFLICT DO NOTHING;

CREATE SEQUENCE IF NOT EXISTS grievance_number_seq;
CREATE TABLE IF NOT EXISTS grievances (
  id serial PRIMARY KEY, number text NOT NULL UNIQUE,
  company_id int NOT NULL REFERENCES companies(id),
  created_by int NOT NULL REFERENCES users(id),
  package_id int NOT NULL REFERENCES packages(id),
  category text NOT NULL CHECK (category IN ('payment delay','RFI or inspection delay',
    'drawing approval delay','land or site hindrance','utility shifting','extension of time','other')),
  subject text NOT NULL, description text NOT NULL,
  amount numeric(14,2) CHECK (amount IS NULL OR amount >= 0), reference text,
  status text NOT NULL CHECK (status IN ('Submitted','Acknowledged','Under review',
    'Awaiting contractor','Resolved','Closed','Reopened')),
  level int NOT NULL CHECK (level BETWEEN 1 AND 3),
  l1_id int REFERENCES users(id), l2_id int NOT NULL REFERENCES users(id),
  l3_id int NOT NULL REFERENCES users(id),
  submitted_at timestamptz NOT NULL, start_date date NOT NULL,
  ack_due_at timestamptz, acked_at timestamptz,
  original_due_at timestamptz NOT NULL, current_due_at timestamptz NOT NULL,
  paused_at timestamptz, pause_start_date date,
  resolved_at timestamptz, resolution_text text, dispute_until timestamptz,
  closed_at timestamptz, breached_at timestamptz,
  cycle int NOT NULL DEFAULT 1, reopen_count int NOT NULL DEFAULT 0,
  linked_to int REFERENCES grievances(id), version int NOT NULL DEFAULT 1);
CREATE INDEX IF NOT EXISTS grv_company ON grievances(company_id, status);
CREATE INDEX IF NOT EXISTS grv_due ON grievances(current_due_at) WHERE status NOT IN ('Closed','Resolved');
CREATE INDEX IF NOT EXISTS grv_subject_trgm ON grievances USING gin (subject gin_trgm_ops);

-- Public thread and files (contractor may see these)
CREATE TABLE IF NOT EXISTS messages (
  id serial PRIMARY KEY, grievance_id int NOT NULL REFERENCES grievances(id),
  author_id int NOT NULL REFERENCES users(id), kind text NOT NULL DEFAULT 'message',
  body text NOT NULL, created_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS attachments (
  id serial PRIMARY KEY, grievance_id int NOT NULL REFERENCES grievances(id),
  uploaded_by int NOT NULL REFERENCES users(id), original_name text NOT NULL,
  stored_name text NOT NULL UNIQUE, mime text NOT NULL, size_bytes int NOT NULL,
  created_at timestamptz NOT NULL);
-- Internal data: separate tables, never joined by contractor queries
CREATE TABLE IF NOT EXISTS internal_notes (
  id serial PRIMARY KEY, grievance_id int NOT NULL REFERENCES grievances(id),
  author_id int NOT NULL REFERENCES users(id), body text NOT NULL, created_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS internal_attachments (
  id serial PRIMARY KEY, grievance_id int NOT NULL REFERENCES grievances(id),
  uploaded_by int NOT NULL REFERENCES users(id), original_name text NOT NULL,
  stored_name text NOT NULL UNIQUE, mime text NOT NULL, size_bytes int NOT NULL,
  created_at timestamptz NOT NULL);

-- One row per officer episode (history, breach rate)
CREATE TABLE IF NOT EXISTS assignments (
  id serial PRIMARY KEY, grievance_id int NOT NULL REFERENCES grievances(id),
  cycle int NOT NULL, level int NOT NULL, officer_id int NOT NULL REFERENCES users(id),
  started_at timestamptz NOT NULL, due_at timestamptz NOT NULL, original_due_at timestamptz NOT NULL,
  ended_at timestamptz, outcome text CHECK (outcome IN ('met','missed','handed_over')));
-- Exactly-once lock: the unique key stops a second escalation
CREATE TABLE IF NOT EXISTS escalations (
  id serial PRIMARY KEY, grievance_id int NOT NULL REFERENCES grievances(id),
  cycle int NOT NULL, from_level int NOT NULL, to_level int,  -- to_level NULL = breached at L3
  due_missed_at timestamptz NOT NULL, escalated_at timestamptz NOT NULL,
  UNIQUE (grievance_id, cycle, from_level));
CREATE TABLE IF NOT EXISTS outbox (
  id serial PRIMARY KEY, recipient_id int NOT NULL REFERENCES users(id),
  channel text NOT NULL CHECK (channel IN ('email','inapp')), event text NOT NULL,
  grievance_id int REFERENCES grievances(id), title text NOT NULL, body text NOT NULL,
  created_at timestamptz NOT NULL, read_at timestamptz);
CREATE TABLE IF NOT EXISTS sessions (
  id text PRIMARY KEY, user_id int NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL);

-- Append-only audit trail
CREATE TABLE IF NOT EXISTS audit_log (
  id bigserial PRIMARY KEY, actor_id int REFERENCES users(id),  -- NULL = system
  action text NOT NULL, entity text NOT NULL, entity_id text NOT NULL,
  old jsonb, new jsonb, clock_at timestamptz NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  visibility text NOT NULL DEFAULT 'staff' CHECK (visibility IN ('staff','all')));
CREATE OR REPLACE FUNCTION audit_block() RETURNS trigger LANGUAGE plpgsql AS
$$ BEGIN RAISE EXCEPTION 'audit_log is append-only'; END $$;
DROP TRIGGER IF EXISTS audit_no_row_change ON audit_log;
CREATE TRIGGER audit_no_row_change BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_block();
DROP TRIGGER IF EXISTS audit_no_truncate ON audit_log;
CREATE TRIGGER audit_no_truncate BEFORE TRUNCATE ON audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION audit_block();

-- Restricted application role. Setup script sets its password from env, never here.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'grievance_app') THEN
    CREATE ROLE grievance_app LOGIN; END IF; END $$;
GRANT USAGE ON SCHEMA public TO grievance_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO grievance_app;
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM grievance_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO grievance_app;
-- Variant tables (leave) are added only if variant D is assigned.
