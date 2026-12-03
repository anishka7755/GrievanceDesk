# Grievance Desk — Presentation Outline (12 Slides)

## Slide 1: Title & Problem
- **Grievance Desk**: Contractor Grievance Redressal with Working-Day SLAs & Auto-Escalation
- Road-project complaints (unpaid bills, delayed RFIs, land hindrance, drawing approvals) currently get lost in letters/emails.
- Goal: track every grievance to closure with fixed working-day SLAs per level and automatic escalation.

## Slide 2: Users & Status Lifecycle
- **Roles**: Contractor (company-scoped), L1 Package Engineer (2 wd ack / 7 wd resolve), L2 Project Director (5 wd), L3 Chief Engineer (5 wd), Admin (users, packages, routing, holidays).
- **Flow**: `Submitted` → `Acknowledged` → `Under review` ⇄ `Awaiting contractor` → `Resolved` → `Closed` (accept or 10 wd auto-close) or `Reopened` (dispute within 10 wd).

## Slide 3: Stack & Why
- **React 19 + Vite + Tailwind CSS** | **Node 22 + Express 5** | **PostgreSQL 16 (`pg` + `pg_trgm`)** | **Luxon (IST)** | **Vitest + Supertest** | **Docker Compose**
- Chosen for single-language velocity, real SQL transactions + row locks (`FOR UPDATE SKIP LOCKED`), and exact IST calendar math.

## Slide 4: Architecture & Concurrency
- Layered design: `routes` → `services` (1 transaction = state + `audit_log` + `outbox`) → `domain` (pure, zero `Date`/DB) → `db`.
- **Shared Test Clock**: `app_clock(offset_seconds)` used by both `web` and `worker` via `readClockNow(tx)`.
- **Pre-action Escalation**: Every case action first runs `escalateIfDue(tx, id)` so a late officer cannot act after a deadline passes.

## Slide 5: Data Model
- Core tables: `grievances` (copied `l1_id`/`l2_id`/`l3_id`, `original_due_at`, `current_due_at`, `cycle`, `version`), `routing_rules`, `sla_policy`, `holidays`.
- Separate private tables: `internal_notes`, `internal_attachments` (never joined by contractor queries).
- History & reliability: `assignments`, `escalations` (`UNIQUE(grievance_id, cycle, from_level)`), `outbox`, append-only `audit_log`.

## Slide 6: Working-Day SLA & Clock Pause
- IST (`Asia/Kolkata`) only; after `18:00:00` starts next working day.
- Skips Sundays, 2nd & 4th Saturdays, and `holidays` table.
- **Pause (`Awaiting contractor`)**: stops clock; on contractor `reply`, shifts `current_due_at` forward by paused working days while preserving `original_due_at`.

## Slide 7: Automatic Escalation & Multi-Worker Proof
- Background worker polls and runs `escalateIfDue` inside `FOR UPDATE SKIP LOCKED`.
- L1 → L2 (5 wd) → L3 (5 wd) → `Breached` (`breached_at` set once, stays open).
- Proven with two concurrent worker ticks and simulated server/worker restart: exactly 1 row per `(grievance_id, cycle, from_level)`.

## Slide 8: Security & Audit Immutability
- `httpOnly` `SameSite=Lax` sessions, `bcrypt`, login rate limit, `helmet`, same-origin write check, magic-byte upload validation.
- Cross-company contractor requests and internal note/attachment requests return `404`.
- `audit_log` protected by restricted app DB role (`INSERT`/`SELECT` only) + DB trigger blocking `UPDATE`/`DELETE`/`TRUNCATE`.

## Slide 9: Provisional Variant A
- Encapsulated in `server/src/domain/variant/index.js`: `determineInitialLevel` & `getNextEscalationLevel`.
- Grievances with `amount > 25,00,000` (strictly over ₹25 lakh) skip L1 (`l1_id = NULL`, `ack_due_at = NULL`) and start at Level 2 (5 wd).
- Boundary tests verify `25,00,000` (L1) vs `25,00,001` (L2), L1 `403` isolation, and L2 → L3 → Breached escalation.

## Slide 10: UX & Responsive Design
- Plain-language deadlines, "Why this deadline?" breakdown, disabled actions with clear reasons (`cantActReason`), 3-step raise wizard with duplicate check (`pg_trgm`).
- Staff dashboard (open by level/category, ageing buckets 0–7 / 8–15 / 16–30 / 30+ wd, officer breach rate, avg resolution days).
- Responsive 320–1440 px layout with mobile drawer menu and collapsible search/filters.

## Slide 11: Real Test Results
- **12 test files, 62 tests passing** (`npm test` against real PostgreSQL with fixed IST clocks):
  - `m1.setup` (3), `m2.calendar` (17 + `no-now()` guard), `m3.auth-grievance` (7), `m4.deadlines-pause-window` (6), `m5.escalation-clock` (6), `m6.security-audit` (5), `m7.duplicates-outbox` (4), `m8a` (2), `m8b` (2), `m8c` (4), `m9.variant-a` (5), `m10.panel-scenario` (1 end-to-end).
- `npm run lint`: 0 errors/warnings. `npm run build:client`: clean production bundle.

## Slide 12: Assumptions & Live-Change Readiness
- All 20 ambiguities documented (`docs/ASSUMPTIONS.md`) and pinned by tests (e.g., `18:00:00` vs `18:00:01`, unified 10-wd dispute/auto-close window).
- Clean separation of `domain/`, `services/`, and `sla_policy` allows fast, test-first live changes (e.g., SLA days, cut-off hour, Saturday rule, variant swap).
