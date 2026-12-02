# FINAL DESIGN CONTRACT (binding for chunks M8a to M8c)

Status: Paper serif look accepted as the visual reference. The export is NOT used as is: apply every item in CORRECTIONS.md. Markup parts are in html/ (read-only). If this file and the assignment disagree, the assignment wins.

## Look

Fonts: Newsreader (headings), Source Sans 3 (body). Self-host them with @fontsource packages so nothing loads from the internet. Icons: use lucide-react (offline, free); the export's Material Symbols names are only hints. Colours and sizes: tailwind.theme.js (Tailwind v3). Body 16 px, "Larger text" switch (19 px) on every signed-in screen, saved in the browser. Cards on cream paper, thin warm borders, dark green primary. Status always has icon + words. Targets 44 px or more. Animations 200 to 700 ms, off when the user prefers reduced motion.

## Layout rules

Desktop: header with project name, role-aware navigation. Phone: side drawer from the left, sticky bottom action bar for the main action on detail screens. One responsive component per screen (the export has separate phone files for 5 screens; do not build two apps). No sideways scroll from 320 to 1440 px.
Every detail screen has the "At a glance" block (what is this, what is due, who has it, what can I do next) and ONE main button whose words say what happens.

## Data rules

Project name comes from app_settings key project_name. No project, company, package or person name may be hardcoded in code; names live only in seed data. Money shown with Intl en-IN (₹4,80,000). Dates like "Fri 18 Dec, 6:00 pm" (IST, Luxon), year added when not the clock year. Deadline text ("3 working days left") is computed by the server from the clock module and sent as data. Level is a marker beside the real status, never a status. The only statuses: Submitted, Acknowledged, Under review, Awaiting contractor, Resolved, Closed, Reopened, plus a Breached marker.

## Screen map (route, who, design folder, API)

| Route               | Who             | Folder in html/                                              | API                                                                                                                         |
| ------------------- | --------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| /sign-in            | all             | sign_in                                                      | /auth/login; sample picker only if DEV_MODE                                                                                 |
| /grievances         | contractor      | NOT IN EXPORT: build (G-1)                                   | GET /grievances                                                                                                             |
| /grievances/new     | contractor      | raise_grievance_guided_wizard_desktop_2 (+mobile_3)          | check-duplicates, POST /grievances                                                                                          |
| /grievances/:id     | contractor      | contractor_detail_grv_2026_0006 + G-2                        | GET, reply, accept, dispute, link-note                                                                                      |
| /queue, /all        | officer         | officer_queue_detail_2 (+officer_case_queue_detail_mobile_3) | GET /grievances                                                                                                             |
| /queue/:id          | officer         | same + G-3                                                   | actions, internal-notes, history                                                                                            |
| /notifications      | all signed in   | notifications_outbox                                         | GET /notifications                                                                                                          |
| /dashboard          | admin, L2, L3   | staff_dashboard                                              | GET /dashboard                                                                                                              |
| /admin/routing      | admin           | admin_routing_governance_desktop (+mobile_3)                 | /admin/routing                                                                                                              |
| /admin/holidays     | admin           | holidays_working_days_desktop                                | /admin/holidays                                                                                                             |
| /admin/users        | admin           | contractor_desk_2 (this is Users and packages)               | /admin/users, /admin/packages                                                                                               |
| /admin/clock        | admin, DEV_MODE | holidays_test_clock_mobile_2                                 | /admin/clock                                                                                                                |
| dialogs             |                 | resolution_dispute_dialogs                                   | resolve, dispute                                                                                                            |
| states              |                 | system_states_catalog                                        | components only, not a route                                                                                                |
| / (public homepage) | anyone          | public_portal_home_2 (+mobile_responsive_2)                  | static page, no API. OPTIONAL, LAST in M8c, after everything else works; apply C10. Until then sign-in is the landing page. |

## Shared components to build once (M8a)

AppShell, StatusChip, LevelMarker, BreachedMarker, DeadlineCard (original + current + progress bar), WhyDeadline, AtAGlance, InternalPanel (shaded, "Internal: contractor cannot see this", staff only), Timeline, ConfirmDialog, SearchBox with chips, and the state components: Empty, Loading, Error, NotFound (same text for missing and forbidden), Conflict, SessionExpired, UploadFailed.

## Chunk split

M8a: shell, sign-in, contractor list, raise wizard, contractor detail, dialogs, states. M8b: officer queue and detail, notifications. M8c: dashboard, admin (routing, holidays, users, packages), test clock, responsive and reduced-motion pass; then, only if time remains, the static public homepage.

## Acceptance (per chunk)

Labels and statuses match SPEC.md. Server text used for deadlines. No item from CORRECTIONS.md remains. Tested at 320, 375, 768, 1024, 1280, 1440 px, with and without reduced motion, offline (no request to any outside host). Report what was not tested.
