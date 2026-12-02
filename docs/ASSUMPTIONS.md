# Assumptions log (the assignment is silent or unclear; one clear rule each; a test pins each)
| ID | Rule |
|---|---|
| A1 | Exactly 18:00:00 counts today; 18:00:01 counts from the next working day |
| A2 | Deadline = 18:00 on the Nth working day after the start day (start day not counted) |
| A3 | Missing the Level 1 acknowledge or resolve deadline escalates; Level 2 and 3 have only a resolve deadline |
| A4 | An escalated officer gets 5 full working days from the escalation start day; missed deadline and lag are recorded |
| A5 | One clock jump gives at most one escalation per grievance |
| A6 | Pause only from Under review; paused grievances never escalate; reply moves the deadline by paused working days |
| A7 | "10 days" to dispute and "10 working days" to auto-close are one window: until 18:00 on the 10th working day after the resolved start day (confirmed: 10 working days) |
| A8 | "Same contractor" means same company |
| A9 | Duplicate window is 30 calendar days; similar means subject trigram similarity of at least 0.4, same company, package and category |
| A10 | No routing row: submission is refused with a clear message |
| A11 | Awaiting contractor never auto-closes |
| A12 | Dashboard is for admin, Level 2 and Level 3 |
| A13 | Admin sets things up and takes no case actions |
| A14 | Outbox recipients: the company's contractor users and the current officer |
| A15 | Stored deadlines and officers are not recalculated when holidays or routes change |
| A16 | Reopen: same level and officer, new resolve deadline from the dispute day, status Reopened |
| A17 | Test clock moving backwards warns and does not undo history |
| A18 | Variant provisional A (over 25 lakh starts at Level 2) until assigned |
| A19 | Queue tabs: overdue = past due and still open; due today = due date is today; due soon = 1 to 3 working days left |
| A20 | Package is chosen from all packages; there is no company-to-package link |
