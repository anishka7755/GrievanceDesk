# PHASES: 10 chunks. CORE = owner approves the plan first and re-reads the logic.
Status values: todo, doing, done (done only after tests passed and were run). Design: M1 to M7 need no final design.

| ID | CORE | Work | Requirements | Proof it is done | Status |
|---|---|---|---|---|---|
| M1 | | Repo, Compose (db, setup, web, worker), lint, schema applied, idempotent seed, health route, test runner, bare client page | RU2 | Clean clone starts with one command; seed twice is safe | done |
| M2 | CORE | Clock module, calendar, SLA calculator, no-now() guard test | R2, R5b, P1 | docs/TEST_PLAN.md T-CAL table passes | done |
| M3 | CORE | Login, roles, sessions, raise grievance, routing copy, status machine (API only; screens come in M8) | R1, U1-U7 | Transition matrix; route edit affects new only | done |
| M4 | CORE | Acknowledge and resolve deadlines, pause, reply, dispute, accept, auto-close window | R3, U8-U10, P2 | Pause example k=2; window boundary tests | done |
| M5 | CORE | escalateIfDue, worker, test-clock API (DEV_MODE, admin) | R4, R5, P3 | Two workers + restart: one escalation per level | done |
| M6 | CORE | Internal notes and files, uploads, audit trigger and role, access matrix | R6, R10a, P4 | Matrix green; audit cannot change | done |
| M7 | | Duplicates (pg_trgm), outbox, notifications API | R7, R8 | Link flow; one outbox row per event | done |
| M8a | | Shell, sign-in, contractor list, raise wizard, contractor detail, dialogs, states (needs docs/design/FINAL.md) | R3c, R9 | E2E contractor flows; states and dialogs match FINAL.md. Needs docs/design/FINAL.md | done |
| M8b | | Officer queue and detail, notifications (needs docs/design/FINAL.md) | R3c, R8b, R9 | E2E officer queue/detail and notifications flows. Needs docs/design/FINAL.md | todo |
| M8c | | Dashboard, admin, test clock, responsive pass (needs docs/design/FINAL.md) | R5c, R9 | E2E dashboard/admin/clock flows; widths 320 to 1440; numbers match fixtures. Needs docs/design/FINAL.md | todo |
| M9 | | Variant (provisional A) and its tests | Variant | Variant tests green | todo |
| M10 | | Panel scenario test, hardening, README, slides, recording, drills | P1-P4, SUB1-3 | Clean-machine run; scenario run by hand twice | todo |

Changes against the older plan: the app shell moved from M3 to M8, because the final design is not chosen yet. If variant B or D is assigned, move M9 core work next to M4.
Never cut: M2, M5, M6, one-command start, README, the panel scenario test.
