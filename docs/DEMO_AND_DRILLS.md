# Demo Script (3–5 Minutes) & Live-Change Drills

## Part 1: 4-Minute Panel Scenario Walkthrough (Recording & Live Demo)
Pre-step: Start with `npm start` (or `docker compose up --build`) with `DEV_MODE=true`. Reset sample data on `/admin/clock` if needed.

1. **0:00 – 0:30 | Problem & Clock Setup (Admin)**
   - Sign in as `admin@client.example` (`Password@123`).
   - Open `/admin/holidays` and point out `2026-12-07` (Mon holiday) and `2026-12-14`.
   - Open `/admin/clock` and set server time to **Fri 4 Dec 2026, 17:00 IST**.

2. **0:30 – 1:15 | Raise Grievance (Contractor)**
   - Sign in as `asha@apexroads.example`.
   - Raise a grievance on **PKG-1**, **payment delay**, amount `1500000` (≤ ₹25 lakh → L1).
   - Open detail page: show **Ack by Tue 8 Dec 18:00** (skips Sun 6 & Mon 7 holiday) and **Resolve by Wed 16 Dec 18:00**, plus the "Why this deadline?" breakdown.

3. **1:15 – 2:00 | Pause & Resume (L1 Officer + Contractor)**
   - Set clock to **Tue 8 Dec 2026, 11:00 IST**.
   - Sign in as `l1.pkg1@client.example`: Acknowledge → Start review → Add an **Internal note** → **Ask contractor** (`Awaiting contractor`).
   - Set clock to **Thu 10 Dec 2026, 11:00 IST**.
   - As `asha@apexroads.example`, reply to the request (`k = 2` working days paused).
   - Show that **Current deadline** moved to **Fri 18 Dec 18:00** while **Original deadline** stays **Wed 16 Dec 18:00**.

4. **2:00 – 3:00 | Escalation Across Restart (Admin + Worker)**
   - Set clock to **Sat 19 Dec 2026, 10:00 IST**. Wait 1 worker poll (5s): grievance escalates **L1 → L2** with due **Mon 28 Dec 18:00**.
   - Restart the server (`Ctrl+C` + `npm start`, or `docker compose restart web worker`).
   - Set clock to **Tue 29 Dec 2026, 10:00 IST** → escalates **L2 → L3** (due **Mon 4 Jan 2027 18:00**).
   - Set clock to **Tue 5 Jan 2027, 10:00 IST** → marks **Breached** once, stays open.
   - Open `/notifications` and `/dashboard` to show outbox rows and ageing/breach metrics.

5. **3:00 – 3:45 | Privacy & API Isolation Check**
   - Sign in as `neha@bharatinfra.example` (other company).
   - Request the grievance (`GET /grievances/<id>`) and its internal notes (`GET /grievances/<id>/internal-notes`) via browser/API: both return **404 Not Found**.

## Part 2: Live-Change Drills (Test-First)
1. **Change L2 SLA from 5 to 4 working days**: Update `sla_policy` seed/row in `server/src/db/seed.js` (and `sla_policy` table), write a failing test in `server/test/m2.calendar.test.js` or `m5`, run `npm test`.
2. **Make every Saturday off**: Update `isWorkingDay` in `server/src/domain/calendar.js` (treat `weekday === 6` as non-working), update/add test in `m2.calendar.test.js`.
3. **Change 18:00 cut-off to 17:00**: Update `CUTOFF_HOUR` in `server/src/domain/calendar.js`, verify with `m2.calendar.test.js`.
4. **Add a new category**: Add to `CATEGORIES` in `server/src/db/seed.js`, `schema.sql` / `grievance` validation schema, and routing rules.
5. **Swap Variant A threshold or variant**: Edit `server/src/domain/variant/index.js` and `server/test/m9.variant-a.test.js`.
