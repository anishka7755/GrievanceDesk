# Test plan: proves the PDF, line by line

Status of every test below: PLANNED, not run. Numbers in "Expected" come from my calculator run on 2026-12-01 (sample holidays 7, 14, 25 Dec 2026).
Rules: real PostgreSQL (not mocks); every test injects a fixed clock; a failing test is fixed in the code, never weakened or deleted; exact commands are fixed in chunk M1 and copied to the README.

## T-CAL working-day calculator (R2, R5b)
Start day S, ack by (2 days), resolve by (7 days):
| Case | S | Ack | Resolve |
|---|---|---|---|
| Fri 4 Dec 17:00 | 4 Dec | Tue 8 Dec | Wed 16 Dec |
| Fri 11 Dec 17:59 | 11 Dec | Wed 16 Dec | Tue 22 Dec |
| Fri 11 Dec 18:00 | 11 Dec | Wed 16 Dec | Tue 22 Dec |
| Fri 11 Dec 18:01 | Tue 15 Dec | Thu 17 Dec | Wed 23 Dec |
| Sat 12 Dec 00:00 (2nd Sat, midnight) | Tue 15 Dec | Thu 17 Dec | Wed 23 Dec |
| Sun 6 Dec 10:00 | Tue 8 Dec (Mon 7 holiday) | - | - |
| Wed 30 Dec 10:00 (year change) | 30 Dec | Fri 1 Jan | Thu 7 Jan |
| UTC 2026-12-04 18:45 (= Sat 5 Dec 00:15 IST) | Sat 5 Dec | - | Thu 17 Dec |
Saturdays: Dec 5 works, 12 off, 19 works, 26 off. Jan 2027: 2 works, 9 off, 16 works, 23 off, 30 works (5th). Also: holiday, 3 consecutive off days (Sat 12, Sun 13, Mon 14), no-holiday baseline, holiday added later does not change stored deadlines (A15).
Guard test: no business code uses `now()` or `new Date()` (lint or grep test).

## T-PAUSE (R3)
Paused Tue 8 Dec 11:00, reply Thu 10 Dec 11:00: k = 2, resolve Wed 16 -> Fri 18 Dec, original stays Wed 16. Also: same start day k = 0; pause across holiday; two pauses add up; paused grievance never escalates; pause only from Under review (A6).

## T-SM state machine (U7-U10)
Full matrix: every status x action x role. Allowed = file 01 table. Wrong state 409 with reason, wrong role 403, other company 404. Resolve without reply text refused. Dispute without reason refused. Accept before Resolved refused.
Window: resolved Tue 15 Dec 10:00, dispute until Tue 29 Dec 18:00:00 allowed, 18:00:01 refused and worker closes it.

## T-ROUTE (R1)
Route resolves per category + package. Admin edit changes only new grievances (old keeps officers). No route row refuses submission (A10). Seed covers all 7 categories x every package.

## T-ESC escalation (R4)
1. Past resolve deadline: L1 -> L2, new due = 5 working days from escalation start day (Sat 19 Dec 10:00 -> Mon 28 Dec).
2. Past ack deadline while Submitted escalates (A3).
3. L2 -> L3 (Tue 29 Dec 10:00 -> Mon 4 Jan 2027). Past L3: breached_at set once, stays open, no further escalation.
4. One clock jump gives one escalation per grievance (A5).
5. Two workers at the same moment: exactly one escalations row per (grievance, cycle, from_level).
6. Restart between jumps: still one row per level. Crash before commit leaves nothing.
7. Runs with no HTTP request at all.
8. Escalation writes assignments, audit and outbox rows in the same transaction.
9. An action refused when the grievance is already overdue (late officer cannot act).

## T-CLK test clock (R5)
Admin only; DEV_MODE off = 404; set time and quick jumps; all deadlines use it; banner flag returned; moving backwards warns, history untouched (A17).

## T-SEC access and privacy (R6, U2)
Matrix: every route x every role x own/other company. Contractor of another company gets 404 for the grievance and for its internal notes and internal attachments. Contractor never receives internal fields in: list, detail, search, history, outbox, notifications, errors, logs. Upload tests: wrong type by content, too large, random stored name, download only after authorisation. Login rate limit; cookie flags; same-origin check on writes.

## T-AUD audit (R10a)
Every action writes who, what, old, new, when in the same transaction. Restricted DB role: UPDATE, DELETE, TRUNCATE fail. Trigger blocks the same for the owner role. Rolled-back action leaves no audit row.

## T-DUP, T-OUT, T-DASH (R7-R9)
Dup: similar subject, same company, package, category, day 30 flagged, day 31 not, other company never; link flow; raise anyway needs reason. Outbox: one email row and one in-app row per status change and escalation. Dashboard fixtures: by level and category; ageing buckets at 7/8, 15/16, 30/31 working days; breach rate = missed / (met + missed); average resolution minus paused days.

## T-VAR variant A (provisional)
Amount 25,00,000 starts at L1 (not "over"); 25,00,001 starts at L2; L1 skipped in assignments; escalation from L2 goes to L3. Swap tests for B, C, D written only if assigned.

## T-PANEL the PDF scenario, one automated test
1 Fri 4 Dec 17:00 raise: ack Tue 8, resolve Wed 16. 2 Tue 8 11:00 acknowledge, review, ask. 3 Thu 10 11:00 reply: resolve Fri 18, original Wed 16. 4 Sat 19 Dec 10:00: L2, due Mon 28. 5 Restart web and worker: still one L1 escalation. 6 Tue 29 Dec 10:00: L3, due Mon 4 Jan. 7 Tue 5 Jan 2027 10:00: Breached once; exactly one row for levels 1, 2, 3. 8 Other contractor requests grievance and its note: 404.
Date caveat: step 6 assumes no sample holiday between 29 Dec and 4 Jan.

## Manual checks (cannot be automated here)
Widths 320, 375, 768, 1024, 1280, 1440: no sideways scroll; mobile menu opens from the side; reduced motion on and off; search finds by number, subject, reference; keyboard focus visible; clean-clone one-command start; scenario run by hand twice.

## Evidence log (fill during the build; never invent)
| Test ID | Date run | Command | Result | Notes |
|---|---|---|---|---|
