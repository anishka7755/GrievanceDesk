# API outline (details are fixed as each chunk is built; update this file then)
Errors: JSON {error, reason}. 400 invalid input, 401 `unauthorized` or `session_expired`, 403 wrong role, 404 not found or another company's record, 409 `invalid_state` / `version_conflict` / `overdue_escalated` / `window_closed`, 429 rate limit.
Auth: `GET /auth/sign-in-info` (`{projectName, devMode, accounts}` with accounts populated only when `DEV_MODE=true`), `POST /auth/login`, `POST /auth/logout`, `GET /me`
Meta: `GET /meta` (signed in -> `{projectName, categories, packages, uploadLimits, devMode, clockNowIso, isClockShifted, clockBannerText}`)
Grievances: `GET /grievances` (filters `q`, `status`, `level`, `category`, `packageId`/`package`, `tab`, `page`, `pageSize` -> `{grievances, totalCount, page, pageSize, tabCounts}` with `timeLeftText`, `nextText`, `isOverdue`, `isPaused`, plus staff `canAct`/`cantActReason`); `POST /grievances` (supports optional `confirmDuplicates`, `duplicateReason`, `linkedTo`); `POST /grievances/check-duplicates` (`{packageId, category, subject}` -> `{duplicates}`); `GET /grievances/:id` (includes `allowedActions`, `deadlineExplain`, `disputeWindowOpen`, `timeLeftText`, `nextText`, `linkedGrievance`, plus staff `canAct`/`cantActReason`); `POST /grievances/:id/{acknowledge,start-review,ask,reply,resolve,accept,dispute}`; `POST /grievances/:id/link-note` (`{body}` -> 201 `{message}`)
Public thread: GET and POST /grievances/:id/messages and /attachments; GET /attachments/:id
Internal (staff only): GET and POST /grievances/:id/internal-notes and /internal-attachments; GET /internal-attachments/:id (404 for contractors)
History: GET /grievances/:id/history.
Notifications: GET /notifications (`?unreadOnly=true&limit=50` -> `{notifications, unreadCount}` scoped to signed-in user); POST /notifications/read (`{ids?}` -> `{updated, readAt}`)
Dashboard: GET /dashboard (admin, L2, L3 -> live summary, byLevel, byCategory, ageing, oldestGrievance, officerPerformance, openGrievances)
Admin: GET/PUT /admin/routing; GET/POST/DELETE /admin/holidays; GET/POST/PATCH /admin/users; GET/POST /admin/packages; GET/PUT /admin/clock (`recentEvents` newest first) and POST /admin/clock/reset-sample-data (only when DEV_MODE=true)
Contractor responses use allow-list serializers; staff responses are separate.
