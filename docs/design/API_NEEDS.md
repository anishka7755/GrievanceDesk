# API needs from the design (add as each chunk allows; record real shapes in docs/API.md)
The server decides everything; the screens only show what the API sends.
1 GET /grievances: filters q, status, level, category, package, tab (overdue, due-today, due-soon, awaiting, all), page; response includes tab counts, result count, and per row: number, subject, status, level, current_officer, due_at, original_due_at, paused, time_left_text, next_text (the bold "Next:" line).
2 GET /grievances/:id adds allowed_actions: [{action, allowed, reason}] so disabled buttons explain why, plus deadline_explain {start_day, counted[], skipped[{date,reason}], paused[]} for the "Why this deadline?" box. The calculator from M2 must return those lists.
3 GET /meta (signed in): project_name, categories, packages, upload limits (MAX_UPLOAD_MB, allowed types), dev_mode flag, clock banner text.
4 Stable error codes in every refusal: version_conflict, overdue_escalated, window_closed, wrong_state, not_found (404 for missing and for forbidden), session_expired. The client maps each to its state component.
5 GET /notifications returns only rows where recipient_id is the signed-in user.
6 GET /dashboard (admin, L2, L3): open by level and category, ageing buckets, breach rate per officer (all officers), average resolution; each count carries the filter that opens its list.
7 Admin: /admin/users, /admin/packages, /admin/holidays CRUD; GET /admin/events (recent audit and escalation events, newest first); PUT /admin/clock plus reset-to-real-time and reset-sample-data (DEV_MODE only).
8 Assumptions to add to docs/ASSUMPTIONS.md: A19 queue tabs (overdue = past due and still open; due today = due date is today; due soon = 1 to 3 working days left). A20 package is chosen from all packages; there is no company-to-package link.
