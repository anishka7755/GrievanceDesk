# Time, pause and escalation rules

Confirm each ASSUMPTION in chat 1, then copy into the README assumptions log.

## Definitions (IST, Asia/Kolkata)
- Working day: not Sunday, not 2nd or 4th Saturday of the month, not in holidays.
- Saturday number = floor((day of month - 1) / 7) + 1.
- Start date S (day 0) for an event at time t: t's date if it is a working day and t <= 18:00:00; otherwise the next working day. ASSUMPTION: exactly 18:00 counts today; non-working days start next working day.
- Deadline for N days: 18:00 on the Nth working day AFTER S. ASSUMPTION: end of office day, day 0 not counted. Overdue only when now > deadline.
- L1: acknowledge in 2, resolve in 7, both from the same S. L2 and L3: resolve in 5. ASSUMPTION: missing either L1 deadline escalates; L2 and L3 have no acknowledge deadline.

## Worked examples (calculated; sample holidays 7, 14 and 25 Dec 2026)
| Raised | S | Acknowledge by | Resolve by |
|---|---|---|---|
| Fri 4 Dec 17:00 | 4 Dec | Tue 8 Dec | Wed 16 Dec |
| Fri 11 Dec 17:00 | 11 Dec | Wed 16 Dec | Tue 22 Dec |
| Fri 11 Dec 18:00 | 11 Dec | Wed 16 Dec | Tue 22 Dec |
| Fri 11 Dec 18:01 | Tue 15 Dec | Thu 17 Dec | Wed 23 Dec |
| Sat 12 Dec 10:00 (2nd Saturday) | Tue 15 Dec | Thu 17 Dec | Wed 23 Dec |
Note: 5 Dec is a working (1st) Saturday and 12 Dec is not. Same "Friday before a Monday holiday", different answers. Show this in the demo.

## Pause and resume
- Allowed only from Under review. Paused clocks never escalate.
- Paused working days k = working days d with S(pause) < d <= S(reply).
- current_due = current_due plus k working days. original_due never changes.
- Same start date: k = 0. Several pauses add up.
Example: raised Fri 4 Dec 17:00; paused Tue 8 Dec 11:00; reply Thu 10 Dec 11:00; k = 2; resolve moves Wed 16 Dec -> Fri 18 Dec.

## Escalation
- Candidate: open status, not paused, not breached, and now > ack_due (if not acknowledged) or current_due.
- At L1/L2: level + 1, officer from the grievance's copied route, new deadline = 5 working days from S(escalation time). ASSUMPTION: the new officer gets full time from when it actually reached them; the missed deadline and lag are recorded. Alternative (count from the missed deadline) catches up faster after downtime but can hand over an already expired deadline.
- So one clock jump causes at most one escalation per grievance. The next jump causes the next.
- At L3: set breached_at once; stays open at L3; no further escalation.
- current_due and original_due restart for each level; the history keeps all.
- On escalation while Submitted, status stays; ack deadline no longer applies.

## Exactly once
One transaction per grievance: select candidate FOR UPDATE SKIP LOCKED; re-check; insert escalations row (unique grievance, cycle, from_level) ON CONFLICT DO NOTHING; only if inserted: update grievance, assignments, audit, outbox; commit. Crash before commit leaves nothing; after commit the row prevents repeats. Poll every 5 s and at start-up. Do not use in-memory timers.

## Resolution window
- dispute_until = 18:00 on the 10th working day after S(resolved). Dispute allowed up to then; after it the worker closes it. ASSUMPTION: "10 days" and "10 working days" in the PDF are treated as the same working-day window to avoid a gap (confirmed: 10 working days).
- Reopen: cycle + 1, same level and officer who resolved, new deadline = that level's resolve days from S(dispute), status Reopened. Cycle lets the same level escalate again, once.

## Holidays and routing edits
ASSUMPTION: stored deadlines are not recalculated when holidays or routes change; changes affect later calculations.

## Panel scenario, exact script
1. Clock Fri 4 Dec 2026 17:00. Raise. Expect ack Tue 8, resolve Wed 16.
2. Clock Tue 8 Dec 11:00: acknowledge, start review, ask contractor.
3. Clock Thu 10 Dec 11:00: reply. Expect resolve Fri 18 Dec, original Wed 16.
4. Clock Sat 19 Dec 10:00 (3rd Saturday, working): escalates to L2, due Mon 28 Dec.
5. Restart web and worker. Confirm still one L1 escalation.
6. Clock Tue 29 Dec 10:00: escalates to L3, due Mon 4 Jan 2027 (assumes no sample holiday from 29 Dec to 4 Jan; adding one changes this date).
7. Clock Tue 5 Jan 2027 10:00: Breached once. Escalation rows: exactly one for levels 1, 2, 3.
8. As the other contractor request the grievance and its internal notes by API: 404.

## Variant effects
A: starting level function. B: calendar counts minutes inside 09:30-18:00; define a day as 8.5 hours, keep the same interface; pause in minutes. C: second dispute to L3 with 3 days. D: resolve officer through leave table, store original and actual.

## Calculator test list
Sunday; 1st to 5th Saturdays; holiday; consecutive off days; 17:59, 18:00, 18:01; midnight; month and year change; pause zero, across holiday, twice; UTC input near IST midnight.
