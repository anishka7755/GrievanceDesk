import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  addWorkingDays,
  countWorkingDaysBetween,
  endOfOfficeDay,
  isWorkingDay,
  startDateForEvent
} from '../src/domain/calendar.js';
import { IST_ZONE, createFixedClock, toIstDateTime } from '../src/domain/clock.js';
import {
  computeDisputeWindow,
  computeEscalationDeadline,
  computeInitialDeadlines,
  computePausedExtension,
  isOverdue
} from '../src/domain/sla.js';
import { closePools, getAdminPool, getAppPool } from '../src/db/pool.js';
import { CATEGORIES } from '../src/db/seed.js';
import { setupDatabase } from '../src/db/setup.js';
import { loadHolidays, loadSlaPolicy, readClockNow } from '../src/services/clockService.js';

const SAMPLE_HOLIDAYS = new Set(['2026-12-07', '2026-12-14', '2026-12-25']);
const POLICY = {
  1: { level: 1, ackDays: 2, resolveDays: 7 },
  2: { level: 2, ackDays: null, resolveDays: 5 },
  3: { level: 3, ackDays: null, resolveDays: 5 }
};

describe('M2 calendar, clock, SLA calculator, and no-now() guard', () => {
  beforeAll(async () => {
    await setupDatabase();
  });

  afterAll(async () => {
    await closePools();
  });

  describe('T-CAL working-day calendar (R2, R5b, P1)', () => {
    it.each([
      ['Fri 4 Dec 17:00 (P1)', '2026-12-04T17:00:00+05:30', '2026-12-04', '2026-12-08', '2026-12-16'],
      ['Fri 11 Dec 17:59', '2026-12-11T17:59:00+05:30', '2026-12-11', '2026-12-16', '2026-12-22'],
      ['Fri 11 Dec 18:00', '2026-12-11T18:00:00+05:30', '2026-12-11', '2026-12-16', '2026-12-22'],
      ['Fri 11 Dec 18:01', '2026-12-11T18:01:00+05:30', '2026-12-15', '2026-12-17', '2026-12-23'],
      ['Sat 12 Dec 00:00 (2nd Sat)', '2026-12-12T00:00:00+05:30', '2026-12-15', '2026-12-17', '2026-12-23'],
      ['Sun 6 Dec 10:00 (Mon 7 holiday)', '2026-12-06T10:00:00+05:30', '2026-12-08', '2026-12-10', '2026-12-18'],
      ['Wed 30 Dec 10:00 (year change)', '2026-12-30T10:00:00+05:30', '2026-12-30', '2027-01-01', '2027-01-07'],
      ['UTC 2026-12-04 18:45 (= Sat 5 Dec 00:15 IST)', '2026-12-04T18:45:00Z', '2026-12-05', '2026-12-09', '2026-12-17']
    ])('computes S, ack, resolve for %s', (_label, ts, expectedS, expectedAckDate, expectedResolveDate) => {
      const result = computeInitialDeadlines({
        submittedAt: ts,
        level: 1,
        policyByLevel: POLICY,
        holidays: SAMPLE_HOLIDAYS
      });

      expect(result.startDate).toBe(expectedS);
      expect(result.ackDueAt.toISODate()).toBe(expectedAckDate);
      expect(result.ackDueAt.toFormat('HH:mm:ss')).toBe('18:00:00');
      expect(result.ackDueAt.zoneName).toBe(IST_ZONE);
      expect(result.dueAt.toISODate()).toBe(expectedResolveDate);
      expect(result.dueAt.toFormat('HH:mm:ss')).toBe('18:00:00');
      expect(result.dueAt.zoneName).toBe(IST_ZONE);
    });

    it('handles 1st to 5th Saturdays, Sundays, and 3 consecutive off days', () => {
      // Dec 2026 Saturdays: 5 (1st, work), 12 (2nd, off), 19 (3rd, work), 26 (4th, off)
      expect(isWorkingDay('2026-12-05', SAMPLE_HOLIDAYS)).toBe(true);
      expect(isWorkingDay('2026-12-12', SAMPLE_HOLIDAYS)).toBe(false);
      expect(isWorkingDay('2026-12-13', SAMPLE_HOLIDAYS)).toBe(false); // Sunday
      expect(isWorkingDay('2026-12-14', SAMPLE_HOLIDAYS)).toBe(false); // Holiday
      expect(isWorkingDay('2026-12-19', SAMPLE_HOLIDAYS)).toBe(true);
      expect(isWorkingDay('2026-12-26', SAMPLE_HOLIDAYS)).toBe(false);

      // Jan 2027 Saturdays: 2 (1st, work), 9 (2nd, off), 16 (3rd, work), 23 (4th, off), 30 (5th, work)
      expect(isWorkingDay('2027-01-02', SAMPLE_HOLIDAYS)).toBe(true);
      expect(isWorkingDay('2027-01-09', SAMPLE_HOLIDAYS)).toBe(false);
      expect(isWorkingDay('2027-01-16', SAMPLE_HOLIDAYS)).toBe(true);
      expect(isWorkingDay('2027-01-23', SAMPLE_HOLIDAYS)).toBe(false);
      expect(isWorkingDay('2027-01-30', SAMPLE_HOLIDAYS)).toBe(true);

      // 3 consecutive off days (Sat 12, Sun 13, Mon 14): 1 working day after Fri 11 is Tue 15
      expect(addWorkingDays('2026-12-11', 1, SAMPLE_HOLIDAYS)).toBe('2026-12-15');
    });

    it('matches no-holiday baseline and keeps stored deadlines when a holiday is added later', () => {
      const noHolidays = new Set();
      const baseline = computeInitialDeadlines({
        submittedAt: '2026-12-04T17:00:00+05:30',
        level: 1,
        policyByLevel: POLICY,
        holidays: noHolidays
      });
      // Without Mon 7 Dec / Mon 14 Dec holidays: S = Dec 4 -> +2 = Mon Dec 7, +7 = Mon Dec 14
      expect(baseline.ackDueAt.toISODate()).toBe('2026-12-07');
      expect(baseline.dueAt.toISODate()).toBe('2026-12-14');

      // Adding a holiday into a new Set later does not mutate the already-returned DateTime objects
      const extendedHolidays = new Set(SAMPLE_HOLIDAYS);
      extendedHolidays.add('2026-12-08');
      expect(baseline.dueAt.toISODate()).toBe('2026-12-14');
    });
  });

  describe('SLA deadlines, pause math, and window boundaries', () => {
    it('computes pause extension k=2 and k=0 correctly', () => {
      const currentDue = endOfOfficeDay('2026-12-16');
      const pauseStart = startDateForEvent('2026-12-08T11:00:00+05:30', SAMPLE_HOLIDAYS);
      expect(pauseStart).toBe('2026-12-08');

      // Reply Thu 10 Dec 11:00 -> k = 2 (Wed 9, Thu 10) -> Fri 18 Dec
      const shifted = computePausedExtension({
        currentDueAt: currentDue,
        pauseStartDate: pauseStart,
        replyAt: '2026-12-10T11:00:00+05:30',
        holidays: SAMPLE_HOLIDAYS
      });
      expect(shifted.pausedWorkingDays).toBe(2);
      expect(shifted.newDueAt.toISODate()).toBe('2026-12-18');
      expect(shifted.newDueAt.toFormat('HH:mm:ss')).toBe('18:00:00');

      // Same start date -> k = 0
      const sameDay = computePausedExtension({
        currentDueAt: currentDue,
        pauseStartDate: pauseStart,
        replyAt: '2026-12-08T17:30:00+05:30',
        holidays: SAMPLE_HOLIDAYS
      });
      expect(sameDay.pausedWorkingDays).toBe(0);
      expect(sameDay.newDueAt.toISODate()).toBe('2026-12-16');
      expect(countWorkingDaysBetween('2026-12-11', '2026-12-15', SAMPLE_HOLIDAYS)).toBe(1);
    });

    it('computes escalation deadline (L2 5 days) and dispute window (10 working days)', () => {
      const esc = computeEscalationDeadline({
        escalatedAt: '2026-12-19T10:00:00+05:30',
        toLevel: 2,
        policyByLevel: POLICY,
        holidays: SAMPLE_HOLIDAYS
      });
      expect(esc.startDate).toBe('2026-12-19');
      expect(esc.dueAt.toISODate()).toBe('2026-12-28');

      const disputeUntil = computeDisputeWindow({
        resolvedAt: '2026-12-15T10:00:00+05:30',
        holidays: SAMPLE_HOLIDAYS
      });
      expect(disputeUntil.toISODate()).toBe('2026-12-29');
      expect(disputeUntil.toFormat('HH:mm:ss')).toBe('18:00:00');
    });

    it('treats exact 18:00:00 as not overdue and 18:00:01 as overdue', () => {
      const due = endOfOfficeDay('2026-12-16');
      expect(isOverdue(toIstDateTime('2026-12-16T18:00:00+05:30'), due)).toBe(false);
      expect(isOverdue(toIstDateTime('2026-12-16T18:00:01+05:30'), due)).toBe(true);
    });

    it('supports an injectable fixed clock in IST', () => {
      const clock = createFixedClock('2026-12-04T11:30:00Z');
      const now = clock.now();
      expect(now.zoneName).toBe(IST_ZONE);
      expect(now.toFormat('yyyy-MM-dd HH:mm:ss')).toBe('2026-12-04 17:00:00');
    });
  });

  describe('PostgreSQL clock, holidays, SLA policy, and categories (U6)', () => {
    it('reads app_clock offset inside a transaction and loads DATE holidays as YYYY-MM-DD text', async () => {
      const adminPool = getAdminPool();
      const client = await adminPool.connect();
      try {
        await client.query('BEGIN');
        await client.query('UPDATE app_clock SET offset_seconds = 3600 WHERE id = 1');
        const shiftedNow = await readClockNow(client);
        await client.query('ROLLBACK');

        expect(shiftedNow.zoneName).toBe(IST_ZONE);

        const appPool = getAppPool();
        const holidays = await loadHolidays(appPool);
        expect(holidays.has('2026-12-07')).toBe(true);
        expect(holidays.has('2026-12-14')).toBe(true);
        expect(holidays.has('2026-12-25')).toBe(true);

        const policy = await loadSlaPolicy(appPool);
        expect(policy[1]).toEqual({ level: 1, ackDays: 2, resolveDays: 7 });
        expect(policy[2]).toEqual({ level: 2, ackDays: null, resolveDays: 5 });
        expect(policy[3]).toEqual({ level: 3, ackDays: null, resolveDays: 5 });
      } finally {
        client.release();
      }
    });

    it('has all 7 categories seeded across every package (U6)', async () => {
      const appPool = getAppPool();
      expect(CATEGORIES).toHaveLength(7);

      const { rows: pkgs } = await appPool.query('SELECT id FROM packages');
      const { rows: rules } = await appPool.query('SELECT DISTINCT category FROM routing_rules ORDER BY category');
      const { rows: totalRules } = await appPool.query('SELECT COUNT(*)::int AS count FROM routing_rules');

      expect(rules.map((r) => r.category).sort()).toEqual([...CATEGORIES].sort());
      expect(totalRules[0].count).toBe(pkgs.length * CATEGORIES.length);
    });
  });

  describe('Guard test: no now() or new Date() in business code (R5b)', () => {
    it('bans new Date(), Date.now(), and SQL now() under server/src domain/services/jobs/routes', () => {
      const currentDir = path.dirname(fileURLToPath(import.meta.url));
      const serverSrc = path.resolve(currentDir, '../src');
      const checkedDirs = ['domain', 'services', 'jobs', 'routes'];
      const violations = [];

      function walk(dir) {
        if (!fs.existsSync(dir)) return;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else if (entry.isFile() && entry.name.endsWith('.js')) {
            const raw = fs.readFileSync(full, 'utf8');
            const content = raw
              .replace(/\/\*[\s\S]*?\*\//g, '')
              .replace(/\/\/.*$/gm, '');
            if (/\bnew\s+Date\s*\(/.test(content)) {
              violations.push(`${path.relative(serverSrc, full)}: uses new Date()`);
            }
            if (/\bDate\.now\s*\(/.test(content)) {
              violations.push(`${path.relative(serverSrc, full)}: uses Date.now()`);
            }
            if (/(?<![.\w])now\s*\(\s*\)(?!\s*\{)/i.test(content)) {
              violations.push(`${path.relative(serverSrc, full)}: uses SQL/JS now()`);
            }
          }
        }
      }

      for (const sub of checkedDirs) {
        walk(path.join(serverSrc, sub));
      }

      expect(violations).toEqual([]);
    });
  });
});
