# ASSIGNMENT (verbatim extract: rules, submission, Assignment 2). Highest authority.

Rules
• Any stack: for example React, Angular or Vue on the front end; Node, .NET, Django, Spring or Go 
on the back end; PostgreSQL, MySQL or SQLite. For Assignment 1, the field app must be a real 
mobile app built with Flutter, React Native, or native Kotlin or Swift. Explain why you chose your 
stack.
• One-command start: the app must run with one command, for example docker compose up, 
with sample data loaded.
• Tests: automated tests are required for the tricky rules in your assignment.
• Assumptions: if something is unclear, write down your assumption and continue.
• Data: Use any sample data. 
What to submit
1. Repository: a Git repository link with a README that covers how to run it, the architecture, the 
data model and your assumptions. For Assignment 1, also include the APK, or a TestFlight invite 
for iOS.
2. Short screen recording, 3–5 minutes: a backup in case the live demo fails.
3. PPT of 10 to 12 slides.
A hosted link (Render, Railway, Vercel or similar) is welcome but not required.
What we look for
• The hard requirement works
• Data model and architecture
• Your variant
• Tests and code quality
• Security and robustness
• UX for real users
• Communication and the live change

Assignment 2: Contractor grievance redressal with SLA and escalation
Build a portal where contractors raise grievances against the client and officers must resolve them on 
time. Every grievance has a deadline counted in working days. If it is missed, the grievance moves up to 
a senior officer on its own.
Situation. Contractors on a road project often have complaints: a running bill unpaid for 60 days, an RFI 
nobody inspected, land not handed over, a drawing stuck in review. Today these arrive as letters and 
emails, get lost, and turn into legal disputes. The client wants each grievance tracked to closure, with a 
fixed time for each level and automatic escalation.
Users and flow
• Contractor: raises a grievance with package, category, subject, description, amount involved 
(optional), a related reference (bill number or RFI number) and attachments. Sees only their 
own company's grievances.
• Level 1 officer (package engineer): acknowledges, asks the contractor for information, adds 
internal notes, and resolves with a written reply.
• Level 2 (project director) and Level 3 (chief engineer, head office): receive grievances that are 
escalated to them.
• Admin: manages users, packages, the routing table and the holiday list.
• Categories: payment delay, RFI or inspection delay, drawing approval delay, land or site 
hindrance, utility shifting, extension of time, other.
• Status flow: Submitted → Acknowledged → Under review ⇄ Awaiting contractor → Resolved → 
Closed (the contractor accepts) or Reopened (the contractor disputes within 10 days). A 
resolved grievance with no reply for 10 working days closes on its own.
Core requirements
1. Routing. A routing table (category + package → officer at each level) decides who gets each 
grievance. Admin can edit it. A change applies only to new grievances; existing ones keep their 
officer.
2. Working-day SLA. Level 1 must acknowledge within 2 working days and resolve within 7. Level 2 
and Level 3 get 5 working days each. Working days skip Sundays, the 2nd and 4th Saturdays, and 
the holidays stored in the database. All times are IST. A grievance raised after 18:00 counts from 
the next working day.
3. Clock pause. While a grievance is Awaiting contractor, its clock stops. When the contractor 
replies, the deadline moves forward by the working days it was paused. The screen shows both 
the original and the current deadline.

4. Automatic escalation. When a deadline passes, the grievance moves to the next level and gets a 
new deadline. After Level 3 it is marked Breached. Escalation must happen even if nobody opens 
the app, must survive a server restart, and must never happen twice, even if two copies of the 
server run at once.
5. Test clock. In dev mode, an admin screen lets the panel set the server's current time. All 
deadlines and escalations must use this clock, so the panel can jump ahead a week and watch 
escalation happen.
6. Private notes. Officers can add internal notes and internal attachments. A contractor must 
never get them through any screen, API or export.
7. Duplicates. If the same contractor raises a grievance on the same package and category with a 
similar subject within 30 days, show the earlier one and let them link it instead.
8. Notifications. Every status change and escalation writes a message to an outbox table (email 
and in-app), shown on a Notifications screen. Real email is not needed.
9. Dashboard. Open grievances by level and category, ageing buckets (0–7, 8–15, 16–30 and over 
30 working days), breach rate per officer, and average resolution time in working days.
10. Audit trail and tests. Record every change with who, what, old value, new value and when. 
Write tests for the working-day calculator (holidays, Saturdays, pauses, after-18:00 submissions) 
and for escalation.
Stretch: an acknowledgement letter as a PDF with a grievance number; a contractor satisfaction rating 
at closure; export of the register to Excel.
Variants (Rodic assigns you one)
• A. Grievances with an amount over ₹25 lakh skip Level 1 and start at Level 2.
• B. The SLA is counted in working hours (09:30–18:00) instead of working days.
• C. A contractor can reopen a grievance only once. A second dispute goes straight to Level 3 with 
a 3-working-day deadline.
• D. Officers record leave in a leave table. Grievances that arrive or escalate while an officer is on 
leave go to their named alternate, and the history shows both names.
The panel will test this scenario: using the test clock, raise a grievance on a Friday at 17:00 when the 
next Monday is a holiday, and check its deadline. Put it on Awaiting contractor for 2 working days, then 
reply, and check the deadline moved by exactly 2. Jump past the deadline, restart the server, jump 
again, and check there is exactly one escalation per level. Then, logged in as a contractor, request 
another company's grievance and an internal note directly through the API.
