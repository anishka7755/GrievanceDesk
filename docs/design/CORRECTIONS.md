# CORRECTIONS to apply while rebuilding the design (found by reading all 17 screens)
Rule: apply exactly these; change nothing else; do not move anything not listed.

## Must fix (false claims, wrong rules, security)
C1 Remove prototype chrome everywhere: "Prototype: switch role" bar, "Prototype with sample data only", "All animations 400 to 700 ms...", "Sample data" and "Audit Validated" badges. The "Test time" banner shows only when DEV_MODE is on.
C2 Dispute dialog: remove "formal grievance escalation hearing before ... Smt. Meera Nair", "copies filed with State Vigilance Cell", "Arbitration Protocol: Northern Link Expressway", "Primary Grounds of Exception" chips, "Red track/Green track" captions. Button "Submit dispute & escalate" becomes "Submit dispute". Keep: it reopens with the same officer and the system shows the new deadline.
C3 Notifications: remove "SMTP GovGateway", "DKIM verified", "Dispatch authenticated", "cryptographically sealed ... HSM", "SHA-256" lines, "Audit Key SEC-OUT-889", "Signed Order", "Ref: ORDER-...", "Automated Registrar Protocol", MSG-ID lines. "3 Dispatched" becomes "3 recorded". Preview label: "Email preview (not sent)". Show only the signed-in user's own rows; never another person's address to a contractor.
C4 States catalog: State 07 says Level 1 elapsed on Mon 14 Dec (a holiday) and invents ESC-9821 and "Superintending Engineer": use "missed the Level 1 deadline on Fri 11 Dec, moved to Meera Nair, Level 2". State 08: drop "Chapter IV Violation", Legal Advisory Board, "Submit Executive Defense"; text: "Level 3 deadline missed. Marked Breached. It stays open." State 09: new deadline must be the system value (a dispute on Tue 15 Dec gives Wed 23 Dec, 7 working days; the export's Fri 18 Dec is wrong). Closed state: drop "immutable archival storage" and Archive Serial. State 06: drop "Halted at T-48h". Upload failed: size and types come from server settings (MAX_UPLOAD_MB is 5, not 15; no TIFF). State 03: drop the invented email.
C5 Sample data must be consistent (seed it so): GRV-0006 shows Level 1 resolving on Tue 15 Dec, but its Level 1 deadline was Mon 30 Nov, so it would have escalated. Fix: raise it Wed 9 Dec. Resolve dialog: pick full approval of ₹4,80,000 (the mobile file says partial ₹4,10,000); remove "Resolution Category", "Cleared Disbursement Value", "Voucher NLR/2026/112" and the chainage line. Resolution time must be the same everywhere (9:30 vs 10:00 in two screens).
C6 Fake contact data: remove helpdesk phone 0124-2849000. Sample emails use example.org, not nlrp.gov.in.
C7 Invented features to delete: Contract ID, "Verified Contract", Contract Summary (PKG-2-CORRIDOR, scope segment, pending amount), Location and Site Location panels, package Chainage Range and Assigned Contractor columns, "17 Working Days Max Deadline", "Cycle 2026/Q4", "Cycle Velocity / Standard Met", "Compliance index", "Active escalation rate 40%", "Breach notice issued", "Cal Engine Synced", "Synced" chip, "Audited Rule Alignment", "13 Active System Archetypes", "Roster active" line.
C8 Reply box is shown on a Resolved grievance. Reply appears only in Awaiting contractor. Accept and Dispute appear only in Resolved while the window is open.
C9 Queue shows "Open" on a grievance that moved to Level 2 (Ravi cannot act): show "View" and a reason.

C10 Public homepage (optional, last): static page only. Remove the role-switcher bar, "Test time shifts" bullet, "View public transcripts", "Deadline Seal", "Official Approval Stamp". The sample card is labelled "Example" and must not read real grievance data. "Where it starts: Level 1" becomes "Level 1 normally" (variant A can start at Level 2). Sign-in button links to /sign-in.

C11 Contractor list fixes: remove chainage text ("Ch 22+300", "Ch 28+450") and "Granular Sub-Base"; the category filter lists the 7 official categories (not Right of Way, Drawings/GFC, Billing/IPC, Inspection, Utility); drop the in-page "Raise New Grievance" modal (use the wizard route) and "Submit Docket"; drop "Digitally signed gazette notice", "Official Notice Dispatch", "Dispute Docket Notification Record" and the liaison@ address (the notice view is "Email preview (not sent)"); remove "Active Dockets" and "SLA & Notices" (use "Open grievances" and "Deadline rules"); remove the sentence "Escalate to Level 2 with Meera Nair" from card text; the "Overdue L1" chip becomes the level marker; "Dispute" on a card opens the dispute dialog with a required reason; "Filter active / Showing 1 item" shows the real count; page title is "My grievances".

## Plain words (replace everywhere)
Docket, Dockets -> grievance, grievances. Docket Particulars -> Details. Official Docket Communications -> Messages. Archival Dispatch Journal, Outbox -> Notifications. Adjudication clock -> Deadline clock. Inspect 6 dockets -> View 6 grievances. Official Reply or Clarification -> Your reply. Dispatch Written Reply -> Send reply. Submit formal dispute -> Submit dispute. Confirm and close docket -> Accept and close. Review Desk, Level 1 Administrative Desk, Field Officer -> remove.

## Should fix
S1 Raise wizard: the package is "locked" but the data model has no company-to-package link. Use a package dropdown (all packages). Reference and Amount appear on step 2 but belong to step 3. A line of text repeats under the title. Drop "Routing Preview" (needs an extra API).
S2 Dashboard numbers are fixtures, not constants: counts must come from data. Breach table lists every officer. The export's counts match each other (6/3/1 by level, 4/3/2/1 by category, 5/3/1/1 ageing), so use them as seed targets.
S3 Queue tabs (assumption A19): overdue = past due and still open; due today = due date is today; due soon = 1 to 3 working days left.
S4 Holidays: month navigation; Remove asks "This does not change existing deadlines."
S5 Test clock: add "Back to real time" and "Reset sample data"; events newest first by real time, from the audit trail.
S6 Users: companies Apex Earthmovers and Rajput Construction appear without users: seed them or remove.

## Gaps to build in the same look
G1 RESOLVED: the contractor list exists as html/contractor_list (tiles Needs your reply, Confirm resolution, In progress, Closed; bold NEXT line; search; category filter). Build it from those parts and apply C11.
G2 Contractor detail for open grievances: status stepper, DeadlineCard with original and current, paused state, public timeline, link to an earlier grievance.
G3 Officer detail per status: Submitted -> "Acknowledge"; Acknowledged and Reopened -> "Start review"; Under review -> "Resolve with written reply" and "Ask contractor"; not current officer -> read only with the reason.
G4 Admin forms: edit routing, add or remove holiday, add or deactivate user, add package.
