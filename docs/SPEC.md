# Product requirements (interpretation of Assignment 2)

Working name: Grievance Desk. docs/ASSIGNMENT.md overrides this file.

## Roles
| Role | Can |
|---|---|
| Contractor (belongs to a company) | Raise; see only own company's grievances; reply to information requests; accept or dispute a resolution |
| L1 package engineer | Acknowledge, start review, ask contractor, internal notes and files, resolve |
| L2 project director / L3 chief engineer | Same actions on grievances escalated to them |
| Admin | Users, packages, routing table, holidays, test clock (dev mode). No case actions (assumption) |

Officers see grievances where they are or were the assigned officer; only the CURRENT level officer can act. A contractor company may have several users.

## Fields
Grievance: number (GRV-2026-0001), package, category (payment delay, RFI or inspection delay, drawing approval delay, land or site hindrance, utility shifting, extension of time, other), subject, description, amount (optional, rupees), related reference (optional bill or RFI number), attachments.

## Status machine (server enforced)
| From | Action | To | Who |
|---|---|---|---|
| none | submit | Submitted | contractor |
| Submitted | acknowledge | Acknowledged | current officer |
| Acknowledged | start review | Under review | current officer |
| Under review | ask contractor (public message) | Awaiting contractor | current officer |
| Awaiting contractor | reply | Under review | contractor |
| Under review | resolve (written reply required) | Resolved | current officer |
| Resolved | accept | Closed | contractor |
| Resolved | dispute (reason required) | Reopened | contractor, inside window |
| Resolved | window ends | Closed | system |
| Reopened | start review | Under review | current officer |
Everything else returns 409 with a readable reason; wrong role 403; another company's record 404. Escalation changes level and officer, not status.

## Core requirements checklist (IDs used in plans and tests)
R1 Routing table category + package to officer per level; admin edits; only new grievances affected (officers copied onto the grievance at creation).
R2 Working-day SLA (file 03).
R3 Clock pause, both original and current deadline shown.
R4 Automatic escalation: no visitor needed, survives restart, exactly once even with two servers; after L3 Breached.
R5 Test clock admin screen in dev mode; all deadlines and escalations use it.
R6 Internal notes and internal files never reach a contractor by screen, API or export.
R7 Duplicate warning: same company, package, category, similar subject, last 30 calendar days; offer to link.
R8 Outbox row for every status change and escalation, email and in-app; Notifications screen.
R9 Dashboard: open by level and category; ageing 0-7, 8-15, 16-30, over 30 working days; breach rate per officer; average resolution in working days.
R10 Audit trail (who, what, old, new, when); tests for the calculator and escalation.
Also: one-command start with sample data; README (run, architecture, data model, assumptions); 3-5 minute recording; 10-12 slides.

## Variant (build only the assigned one, behind a small interface)
A: amount over ₹25 lakh starts at L2. B: SLA in working hours 09:30-18:00. C: one reopen only; second dispute goes to L3 with 3 working days. D: officer leave table with named alternate; history shows both names.

## Stretch, in order, only after core is proven
Acknowledgement PDF; Excel register export (no internal data, formula-injection safe); satisfaction rating. Hosted link only if it is safe and free.

## Definitions to show on screen
Open = Submitted, Acknowledged, Under review, Awaiting contractor, Reopened. Ageing = working days since the start day. Breach rate per officer = assignment episodes missed divided by episodes finished (met or missed) for that officer. Resolution time = working days from start day to first resolution minus paused working days.

## UX promises
Every screen answers: what is this, what is due, who has it, what can I do next. Deadlines in words ("2 working days left, due Tue 8 Dec, 6:00 pm"). Disabled actions explain why. Search by number, subject, reference, package, status, level, date and overdue.

## Not building
Real email or SMS, payments, mobile app, chatbot or prediction features, multi-client tenancy. Say so in the README.
