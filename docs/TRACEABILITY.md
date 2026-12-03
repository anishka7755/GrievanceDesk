# Plan 3 of 4: requirement -> chunk -> test (part 1)
Every line is PLANNED. Status stays "not proven" until the test runs and passes.

## Situation and users
| ID | PDF sentence (short) | Chunk | Test / evidence |
|---|---|---|---|
| S1 | Contractors raise grievances; officers resolve on time; deadline in working days; missed = move up automatically | M2-M5 | Proven in `m10.panel-scenario.test.js` (`T-PANEL`) and `m2`–`m5` suites |
| S2 | Grievances were lost as letters; client wants tracking to closure, fixed time per level, auto escalation | M3-M5 | Timeline + audit screens |
| U1 | Contractor raises with package, category, subject, description, optional amount, reference, attachments | M3, M6 | Proven in `m3.auth-grievance.test.js` (raise) and `m6.security-audit.test.js` (public attachments upload/download) |
| U2 | Contractor sees only own company's grievances | M6 | Proven in `m6.security-audit.test.js` (other company gets 404 across all endpoints) |
| U3 | L1 acknowledges, asks contractor, adds internal notes, resolves with written reply | M3, M4, M6 | Proven in `m3.auth-grievance.test.js`, `m4.deadlines-pause-window.test.js`, and `m6.security-audit.test.js` (internal notes) |
| U4 | L2 and L3 receive escalated grievances | M5 | Proven in `m5.escalation-clock.test.js` (L1 -> L2 -> L3 escalation + assignments) |
| U5 | Admin manages users, packages, routing, holidays | M8 | Proven in `m8c.dashboard-admin.test.js` (`/admin/holidays`, `/admin/users`, `/admin/packages`) and `m3.auth-grievance.test.js` (`/admin/routing`); UI built in M8c (browser E2E pending) |
| U6 | Seven categories | M2 | Proven in `server/test/m2.calendar.test.js` (7 categories x all packages) |
| U7 | Status flow Submitted -> Acknowledged -> Under review <-> Awaiting contractor -> Resolved -> Closed or Reopened | M3 | Proven in `m3.auth-grievance.test.js` (full `status x action x role` matrix, 409/403/404) |
| U8 | Contractor accepts = Closed | M4 | Proven in `m4.deadlines-pause-window.test.js` (`accept` sets `Closed` + `closed_at`) |
| U9 | Contractor disputes within 10 days = Reopened | M4 | Proven in `m4.deadlines-pause-window.test.js` (window boundary + reopen cycle/deadline) |
| U10 | Resolved with no reply for 10 working days closes by itself | M4, M5 | Proven in `m4.deadlines-pause-window.test.js` and `m5.escalation-clock.test.js` (`runWorkerTick` calls `autoCloseExpiredResolved`) |

## Core requirements
| ID | PDF requirement | Chunk | Test / evidence |
|---|---|---|---|
| R1a | Routing table category + package -> officer per level | M3 | Proven in `m3.auth-grievance.test.js` (route resolution + missing route 409) |
| R1b | Admin can edit it | M3, M8 | Proven in `m3.auth-grievance.test.js` (`PUT /admin/routing/:id`); `AdminRoutingPage` built in M8c (browser E2E pending) |
| R1c | Change applies only to new; existing keep officer | M3 | Proven in `m3.auth-grievance.test.js` (old keeps copied officer, new gets updated officer) |
| R2a | L1 acknowledge in 2, resolve in 7 | M2, M4 | Proven in `m2.calendar.test.js` and `m4.deadlines-pause-window.test.js` (DB persistence) |
| R2b | L2 and L3 5 working days each | M2, M5 | Proven in `m2.calendar.test.js` and `m5.escalation-clock.test.js` (L2/L3 5-day escalation deadlines) |
| R2c | Skip Sundays, 2nd and 4th Saturdays, DB holidays | M2 | Proven in `m2.calendar.test.js` (1st-5th Sat, Sun, holidays, 3 off days) |
| R2d | All times IST | M2 | Proven in `m2.calendar.test.js` (UTC input near IST midnight) |
| R2e | After 18:00 counts from next working day | M2 | Proven in `m2.calendar.test.js` (17:59, 18:00, 18:01, midnight) |
| R3a | Awaiting contractor stops the clock | M4 | Proven in `m4.deadlines-pause-window.test.js` (`ask` pauses + `P2` k=2) |
| R3b | Reply moves deadline by paused working days | M4 | Proven in `m4.deadlines-pause-window.test.js` (k=0, holiday, cumulative pauses) |
| R3c | Screen shows original and current deadline | M8 | API `deadlineExplain` proven in `m8a.api-support.test.js`; `DeadlineCard` & `WhyDeadline` built in `client/` (M8a, browser E2E pending) |
| R4a | Past deadline moves to next level with new deadline | M5 | Proven in `m5.escalation-clock.test.js` (ack and resolve overdue escalations) |
| R4b | After L3 Breached | M5 | Proven in `m5.escalation-clock.test.js` (`breached_at` set once at L3, stays open) |
| R4c | Happens with nobody online | M5 | Proven in `m5.escalation-clock.test.js` (`runWorkerTick` with no HTTP request) |
| R4d | Survives server restart | M5 | Proven in `m5.escalation-clock.test.js` (restart tick does not duplicate) |
| R4e | Never twice, even with two servers | M5 | Proven in `m5.escalation-clock.test.js` (two concurrent `runWorkerTick` calls -> 1 escalation) |
| R5a | Dev mode admin screen sets server time | M5, M8 | Proven in `m5.escalation-clock.test.js` & `m8c.dashboard-admin.test.js`; `AdminClockPage` built in M8c (browser E2E pending) |
| R5b | All deadlines and escalations use this clock | M2 | Proven in `m2.calendar.test.js` (`readClockNow` + `no-now()` guard) and `eslint.config.js` |
| R5c | Panel can jump a week and watch escalation | M8 | Quick-jump buttons; scenario test |

# Traceability, part 2


## Core requirements, continued
| ID | PDF requirement | Chunk | Test / evidence |
|---|---|---|---|
| R6a | Internal notes and internal attachments exist | M6 | Proven in `m6.security-audit.test.js` (staff create/read/download internal notes and attachments) |
| R6b | Contractor never gets them via any screen | M6, M8 | M6 serializer & 404 isolation proven in `m6.security-audit.test.js`; M8 UI pending |
| R6c | ... or API | M6 | Proven in `m6.security-audit.test.js` (access matrix: own/other contractor 404, unassigned officer 403) |
| R6d | ... or export | M6 | Proven in `m6.security-audit.test.js` (staff-only audit entries and internal text excluded from contractor history) |
| R7a | Same contractor, package, category, similar subject within 30 days shows earlier one | M7 | Proven in `m7.duplicates-outbox.test.js` (`pg_trgm` >= 0.4, day 30 vs 31, company/package/category isolation) |
| R7b | Let them link instead | M7 | Proven in `m7.duplicates-outbox.test.js` (`POST /grievances/:id/link-note` + `confirmDuplicates` requires `duplicateReason`) |
| R8a | Every status change and escalation writes outbox (email + in-app) | M7 | Proven in `m7.duplicates-outbox.test.js` (every transition + auto-close) and `m5.escalation-clock.test.js` (escalations) |
| R8b | Notifications screen | M8b | `GET /notifications` & `POST /notifications/read` proven in `m7.duplicates-outbox.test.js` & `m8b.api-support.test.js`; `NotificationsPage` built in `client/` (browser E2E pending) |
| R9a | Open by level and category | M8 | Proven in `m8c.dashboard-admin.test.js` (`GET /dashboard` live counts); `DashboardPage` built in M8c |
| R9b | Ageing buckets 0-7, 8-15, 16-30, 30+ working days | M8 | Computed via `countWorkingDaysBetween` in `dashboardService.js`; `DashboardPage` built in M8c |
| R9c | Breach rate per officer | M8 | Computed for every active officer in `dashboardService.js`; `DashboardPage` built in M8c |
| R9d | Average resolution in working days | M8 | Computed from resolved grievances in `dashboardService.js`; `DashboardPage` built in M8c |
| R10a | Audit: who, what, old, new, when for every change | M6 | Proven in `m6.security-audit.test.js` (audit rows, rollback atomicity, role + trigger immutability) |
| R10b | Tests for calculator and escalation | M2, M5 | Proven in `m2.calendar.test.js` and `m5.escalation-clock.test.js` |

## Stretch (only after core; cut order 3,2,1)
Acknowledgement PDF with number (1), Excel register export (2, no internal data, formula-injection safe), satisfaction rating (3). Plan: not built.

## Variants (organiser assigns)
V-A over 25 lakh starts at L2 (M9, proven in `server/test/m9.variant-a.test.js` at 25,00,000 vs 25,00,001, L1 skipped in assignments, L2->L3->Breached escalation). V-B working hours (M9, large). V-C one reopen, second to L3 3 days (M9). V-D leave and alternate, both names in history (M9). Only the assigned one is built.

## Panel scenario (PDF)
| ID | Step | Chunk | Test |
|---|---|---|---|
| P1 | Fri 17:00 before Monday holiday: check deadline | M2 | Proven in `m2.calendar.test.js` (Fri 4 Dec 17:00 -> ack Tue 8 Dec, resolve Wed 16 Dec) |
| P2 | Awaiting contractor 2 working days, reply: moves exactly 2 | M4 | Proven in `m4.deadlines-pause-window.test.js` (Wed 16 Dec -> Fri 18 Dec, original Wed 16 Dec) |
| P3 | Jump past deadline, restart, jump again: one escalation per level | M5 | Proven in `m5.escalation-clock.test.js` (concurrent workers + restart + L1->L2->L3->Breached) |
| P4 | As contractor request other company's grievance and an internal note by API | M6 | Proven in `m6.security-audit.test.js` (both return 404) |
All four run as one automated test in `server/test/m10.panel-scenario.test.js` (`T-PANEL`), and ready for manual rehearsal (`docs/DEMO_AND_DRILLS.md`).

## Rules and deliverables
| ID | PDF item | Chunk | Evidence |
|---|---|---|---|
| RU1 | Any stack, explain why | M1, M10 | `README.md` + `docs/SLIDES.md` (Slide 3) |
| RU2 | One-command start with sample data | M1 | Verified locally (`npm run setup`, `npm test`, `npm start`); `compose.yaml` + `.env.example` ready for clean-clone Docker run |
| RU3 | Automated tests for tricky rules | M2-M6 | 12 Vitest suites (62 tests) against real PostgreSQL |
| RU4 | Assumptions written down | all | `README.md` + `docs/ASSUMPTIONS.md` |
| SUB1 | Repo with README: run, architecture, data model, assumptions | M10 | `README.md` |
| SUB2 | 3-5 min recording | M10 | Script in `docs/DEMO_AND_DRILLS.md` (video recorded by owner) |
| SUB3 | 10-12 slides | M10 | 12-slide outline in `docs/SLIDES.md` |

## "What we look for"
| Item | Where proven |
|---|---|
| Hard requirement works | Scenario test + live demo with fixed clock values |
| Data model and architecture | File 08, slides 4-5 |
| Your variant | M9, slide 9, tests |
| Tests and code quality | Matrices, calculator, two-worker test; small files |
| Security and robustness | Access matrix, audit immutability, file checks |
| UX for real users | Plain deadlines, why-box, phone widths, disabled actions explain why |
| Communication and live change | Interview notes per chunk, drills in file 06 |
