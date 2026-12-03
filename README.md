# Grievance Desk

Contractor grievance redressal portal for road infrastructure projects, with working-day SLA tracking, clock pause/resume, automatic multi-level escalation, strict company isolation, and an append-only audit trail.

## How to run

### Option 1: Docker Compose (one-command start)
1. Copy `.env.example` to `.env` (contains local dev-only sample values):
   ```bash
   cp .env.example .env
   ```
2. Build and start PostgreSQL 16, schema setup/seed, web server, and escalation worker:
   ```bash
   docker compose up --build
   ```
   To verify multi-worker concurrency (`FOR UPDATE SKIP LOCKED`):
   ```bash
   docker compose up --build --scale worker=2
   ```
3. Open `http://localhost:3000`.

### Option 2: Local Node + PostgreSQL
Requires Node 22+ and PostgreSQL 16+ running locally on port 5432 with `.env` configured.
```bash
npm install
npm run setup          # applies schema + idempotent sample seed
npm run build:client   # builds React client into client/dist
npm start              # starts web + worker together
```

### Verification commands
```bash
npm test               # Vitest integration + unit suite against real PostgreSQL
npm run lint           # ESLint across server, client, scripts (includes no-now() guard)
npm run build:client   # Vite production build
```

### Sample accounts (dev-only, password `Password@123`)
- **Contractor (Apex Road Builders)**: `asha@apexroads.example`, `vikram@apexroads.example`
- **Contractor (Bharat Infra)**: `neha@bharatinfra.example`
- **Level 1 Officer (PKG-1 / PKG-2)**: `l1.pkg1@client.example`, `l1.pkg2@client.example`
- **Level 2 Project Director**: `l2.director@client.example`
- **Level 3 Chief Engineer**: `l3.chief@client.example`
- **Admin**: `admin@client.example`

When `DEV_MODE=true`, `/admin/clock` (and `GET`/`PUT /admin/clock`) lets an admin set or jump the shared server clock (`app_clock`) and reset sample data.

## Stack and why
- **Frontend**: React 19, Vite 6, Tailwind CSS v3, React Router, Lucide icons. Fast build, clean component model, responsive 320–1440 px layout.
- **Backend**: Node 22 LTS, Express 5, Zod, Luxon (`Asia/Kolkata`). Single language across client and server, explicit schema validation, exact IST calendar arithmetic.
- **Database**: PostgreSQL 16 with plain SQL (`pg`) and `pg_trgm`. Row-level locking (`FOR UPDATE SKIP LOCKED`), unique constraints, `numeric` money, `DATE` read as text, and trigger/role-enforced append-only `audit_log`.
- **Testing**: Vitest + Supertest against real PostgreSQL with an injectable clock.

## Architecture
- **Layers**: `server/src/routes` (validation & auth) → `server/src/services` (one DB transaction per action: state change + `audit_log` + `outbox`) → `server/src/domain` (pure calendar, SLA, status transitions, variant rules; never reads system time or DB) → `server/src/db`.
- **Shared clock**: `app_clock(offset_seconds)` stores the test-clock offset; `readClockNow(client)` computes `clock_timestamp() + offset_seconds` inside transactions so web and worker share the exact same IST time. Business logic never calls `now()` or `new Date()`.
- **Escalation & worker**: `escalateIfDue(tx, grievanceId)` runs both before any grievance action (preventing late officer actions on overdue cases) and on a background worker poll (`server/src/jobs/worker.js`). Exactly-once escalation is guaranteed by `FOR UPDATE SKIP LOCKED` and the unique constraint `(grievance_id, cycle, from_level)` on `escalations`.
- **Provisional Variant A**: Encapsulated behind `server/src/domain/variant/index.js`. Grievances with `amount > 2500000` (strictly over ₹25 lakh) skip Level 1 and start at Level 2.
- **Security & privacy**: `httpOnly` `SameSite=Lax` server sessions, `bcrypt` password hashes, login rate limiting, `helmet`, same-origin write checks, magic-byte + size-checked uploads with random stored names, separate `internal_notes` / `internal_attachments` tables, `company_id` filtering on all contractor queries, and `404` for cross-company or internal resource access.

## Data model
- **Reference & routing**: `companies`, `packages`, `users`, `routing_rules (category, package_id, l1_id, l2_id, l3_id)`, `sla_policy (level, ack_days, resolve_days)`, `holidays (date, name)`.
- **Grievances & threads**: `grievances` (with copied officer IDs, `original_due_at`, `current_due_at`, `paused_at`, `dispute_until`, `breached_at`, `cycle`, `version`), `messages`, `attachments`, `internal_notes`, `internal_attachments`.
- **SLA, notifications & audit**: `assignments` (per-level outcome & breach metrics), `escalations` (`to_level NULL` = Breached), `outbox` (`email` + `inapp`), `audit_log` (restricted DB role `INSERT`/`SELECT` only + trigger blocking `UPDATE`/`DELETE`/`TRUNCATE`), `sessions`, `app_clock`.

Full schema: [docs/schema.sql](docs/schema.sql). API contract: [docs/API.md](docs/API.md).

## Key assumptions
1. **Cut-off & deadlines (`A1`–`A2`)**: `18:00:00` IST counts today; `18:00:01` counts from the next working day. Deadlines fall at `18:00:00` IST on the Nth working day after the start day (skipping Sundays, 2nd & 4th Saturdays, and DB holidays).
2. **Escalation (`A3`–`A5`)**: Missing either L1 acknowledge (2 wd) or resolve (7 wd) escalates; L2 and L3 have 5 wd each from escalation start day; one clock jump escalates at most once per pass.
3. **Pause & dispute window (`A6`–`A7`)**: Pause applies only from `Under review` (`Awaiting contractor`), never escalates while paused, and shifts `current_due_at` by working days paused. Dispute and auto-close share one 10-working-day window after `Resolved`.
4. **Routing & duplicates (`A8`–`A10`, `A15`)**: Missing routing rule refuses submission; routing/holiday edits apply only to new grievances; duplicate detection checks same company + package + category within 30 calendar days (`pg_trgm` similarity ≥ 0.4).

Full assumptions log: [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md).
