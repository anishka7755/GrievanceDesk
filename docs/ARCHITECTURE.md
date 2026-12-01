# Architecture and technical design

## Stack and why
React + Vite; Node 24 LTS + Express 5; PostgreSQL 16; plain SQL with pg; Zod; Luxon (IST); Vitest + supertest; Playwright; Docker Compose. Reason: one language, transactions and row locks for exactly-once escalation, familiar enough to change live. Verify current versions when building. Alternative to mention: TypeScript (safer, slower to change if unfamiliar).

## Services (docker compose up --build)
db (healthcheck) -> setup (migrate + idempotent seed, exits) -> web (API + built client) and worker (escalation, auto-close). `--scale worker=2` proves R4. Attachments on a named volume. No external service or key.

## Layers
routes (auth, validation) -> services (one transaction per action, audit, outbox) -> domain (pure: calendar, transitions, SLA, variant) -> db. Domain code never reads the system time or the database.

## Clock
Table app_clock(offset_seconds). now = database clock_timestamp() + offset, read inside the transaction, shared by web and worker. Tests inject a fixed clock. Never use now() or new Date() for business rules (lint rule and test). Test-clock API exists only when DEV_MODE=true and for admin; show a visible "Test time" banner. Moving backwards warns and does not undo past events; offer reset sample data.

## Data model
- users(id, name, email unique, password_hash, role, company_id null, officer_level null, active)
- companies; packages(code, name)
- routing_rules(category, package_id, l1_id, l2_id, l3_id, unique(category, package_id))
- sla_policy(level, ack_days null, resolve_days)  // L1 2/7, L2 -/5, L3 -/5
- holidays(date unique, name)
- grievances(number unique, company_id, created_by, package_id, category, subject, description, amount, reference, status, level, l1_id, l2_id, l3_id, submitted_at, start_date, ack_due_at, acked_at, original_due_at, current_due_at, paused_at, resolved_at, dispute_until, closed_at, breached_at, cycle, reopen_count, linked_note, version)
- messages (public thread) and attachments (public)
- internal_notes and internal_attachments: separate tables, never joined by contractor queries
- assignments(grievance_id, cycle, level, officer_id, started_at, due_at, original_due_at, ended_at, outcome met|missed|handed_over)  // history and breach rate
- escalations(grievance_id, cycle, from_level, to_level, due_missed_at, escalated_at, unique(grievance_id, cycle, from_level))  // level 3 row has to_level null = breached
- outbox(recipient_id, channel email|inapp, event, grievance_id, title, body, created_at, read_at)
- audit_log(actor_id null=system, action, entity, entity_id, old jsonb, new jsonb, clock_at, recorded_at, visibility staff|all)
- sessions; app_clock

Money as numeric. Timestamps timestamptz; DATE read as text to avoid timezone shifts.

## Append-only audit
App connects as a restricted database role with INSERT and SELECT only on audit_log; a trigger also rejects UPDATE, DELETE and TRUNCATE. Written in the same transaction as the change. Test both. Limit to state: a database owner could still bypass it.

## Concurrency
Every action first runs the escalation step for that grievance in its own committed transaction (so it is not undone if the action is then refused). Then: BEGIN; SELECT grievance FOR UPDATE; if it is overdue again, refuse and retry; check actor is current officer or owner; check version and transition; write change, audit, outbox; COMMIT. So a late officer cannot pause or resolve after the deadline just because the worker had not run yet.

## Security
Server sessions in an httpOnly SameSite=Lax cookie; bcrypt; login rate limit; same-origin check on writes; helmet; parameterised SQL; company filter in every contractor query; separate contractor serializers with an allow list; 404 for others' records; uploads: type check by content, size limit, random stored name, served only after authorisation, as attachment; no internal text in outbox rows, audit views, errors, logs, exports or search for contractors; dashboard staff only (admin, L2, L3 by assumption).

## API outline
POST /auth/login, logout; GET /me
GET /grievances (search, filters, pages); POST /grievances; POST /grievances/check-duplicates; GET /grievances/:id
POST /grievances/:id/{acknowledge, start-review, ask, reply, resolve, accept, dispute, link-note}
GET, POST /grievances/:id/messages, /attachments; GET /attachments/:id
GET, POST /grievances/:id/internal-notes, /internal-attachments (staff only)
GET /grievances/:id/history; GET /notifications; POST /notifications/read
GET /dashboard
Admin: CRUD /admin/users, packages, routing, holidays; GET, PUT /admin/clock

## Required tests
Calendar table tests; transition matrix (every status x action x role); access matrix (every route x role x other company); pause; escalation including two workers in parallel and restart; routing change; duplicates; audit immutability; the panel scenario end to end.
