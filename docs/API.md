# API outline (details are fixed as each chunk is built; update this file then)
Errors: JSON {error, reason}. 400 invalid input, 401 not signed in, 403 wrong role, 404 not found or another company's record, 409 wrong state or version, 429 rate limit.
Auth: POST /auth/login, POST /auth/logout, GET /me
Grievances: GET /grievances (search, filters, pages); POST /grievances; POST /grievances/check-duplicates; GET /grievances/:id; POST /grievances/:id/{acknowledge,start-review,ask,reply,resolve,accept,dispute,link-note}
Public thread: GET and POST /grievances/:id/messages and /attachments; GET /attachments/:id
Internal (staff only): GET and POST /grievances/:id/internal-notes and /internal-attachments; GET /internal-attachments/:id (404 for contractors)
History: GET /grievances/:id/history. Notifications: GET /notifications; POST /notifications/read
Dashboard: GET /dashboard (admin, L2, L3)
Admin: CRUD /admin/users, /admin/packages, /admin/routing, /admin/holidays; GET and PUT /admin/clock (only when DEV_MODE=true)
Contractor responses use allow-list serializers; staff responses are separate.
