import { countWorkingDaysBetween } from '../domain/calendar.js';
import { toIstDateTime } from '../domain/clock.js';
import { loadHolidays, readClockNow } from './clockService.js';

const LEVEL_LABELS = {
  1: 'Level 1: Package Engineer',
  2: 'Level 2: Project Director',
  3: 'Level 3: Chief Engineer'
};

function getAgeBucket(workingDaysOpen) {
  if (workingDaysOpen <= 7) return '0-7';
  if (workingDaysOpen <= 15) return '8-15';
  if (workingDaysOpen <= 30) return '16-30';
  return '30+';
}

/**
 * Compute live dashboard metrics from PostgreSQL using the DB test/real clock.
 * @param {import('pg').Pool} pool
 */
export async function getDashboardData(pool) {
  const clockNow = await readClockNow(pool);
  const clockDateStr = clockNow.toISODate();
  const clockMillis = clockNow.toMillis();
  const holidays = await loadHolidays(pool);

  const { rows: openRows } = await pool.query(
    `SELECT g.id, g.number, g.subject, g.description, g.status, g.level, g.category,
            g.start_date::text AS start_date_text,
            g.current_due_at, g.paused_at, g.breached_at,
            CASE g.level
              WHEN 1 THEN u1.name
              WHEN 2 THEN u2.name
              ELSE u3.name
            END AS current_officer_name
     FROM grievances g
     LEFT JOIN users u1 ON u1.id = g.l1_id
     JOIN users u2 ON u2.id = g.l2_id
     JOIN users u3 ON u3.id = g.l3_id
     WHERE g.status NOT IN ('Resolved', 'Closed')
     ORDER BY g.id ASC`
  );

  const { rows: resolvedRows } = await pool.query(
    `SELECT start_date::text AS start_date_text, resolved_at
     FROM grievances
     WHERE resolved_at IS NOT NULL`
  );

  const levelCounts = { 1: 0, 2: 0, 3: 0 };
  const categoryMap = new Map();
  const ageing = { '0-7': 0, '8-15': 0, '16-30': 0, '30+': 0 };

  let escalatedCount = 0;
  let ageingOver15Count = 0;
  let breachedCount = 0;
  let oldestGrievance = null;

  const openGrievances = openRows.map((row) => {
    const workingDaysOpen = countWorkingDaysBetween(row.start_date_text, clockDateStr, holidays);
    const ageBucket = getAgeBucket(workingDaysOpen);
    const dueMillis = toIstDateTime(row.current_due_at).toMillis();
    const isBreached = row.breached_at !== null;
    const isPaused = row.paused_at !== null;
    const isOverdue = isBreached || (!isPaused && dueMillis < clockMillis);

    levelCounts[row.level] = (levelCounts[row.level] || 0) + 1;
    categoryMap.set(row.category, (categoryMap.get(row.category) || 0) + 1);
    ageing[ageBucket] += 1;

    if (row.level > 1) escalatedCount += 1;
    if (workingDaysOpen > 15) ageingOver15Count += 1;
    if (isBreached) breachedCount += 1;

    const item = {
      id: row.id,
      number: row.number,
      subject: row.subject,
      description: row.description,
      status: row.status,
      level: row.level,
      category: row.category,
      workingDaysOpen,
      ageBucket,
      currentOfficerName: row.current_officer_name || `Level ${row.level} officer`,
      isOverdue,
      isBreached,
      isPaused
    };

    if (!oldestGrievance || workingDaysOpen > oldestGrievance.workingDaysOpen) {
      oldestGrievance = {
        id: item.id,
        number: item.number,
        subject: item.subject,
        workingDaysOpen: item.workingDaysOpen
      };
    }

    return item;
  });

  openGrievances.sort((a, b) => b.workingDaysOpen - a.workingDaysOpen || a.id - b.id);

  const totalOpen = openGrievances.length;
  const byLevel = [1, 2, 3].map((level) => ({
    level,
    label: LEVEL_LABELS[level],
    count: levelCounts[level] || 0,
    percent: totalOpen > 0 ? Math.round(((levelCounts[level] || 0) / totalOpen) * 100) : 0
  }));

  const byCategory = Array.from(categoryMap.entries())
    .map(([category, count]) => ({
      category,
      count,
      percent: totalOpen > 0 ? Math.round((count / totalOpen) * 100) : 0
    }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));

  let avgResolutionWorkingDays = null;
  if (resolvedRows.length > 0) {
    let sumDays = 0;
    for (const r of resolvedRows) {
      const resolvedDateStr = toIstDateTime(r.resolved_at).toISODate();
      sumDays += countWorkingDaysBetween(r.start_date_text, resolvedDateStr, holidays);
    }
    avgResolutionWorkingDays = Math.round((sumDays / resolvedRows.length) * 10) / 10;
  }

  const { rows: officerRows } = await pool.query(
    `SELECT u.id, u.name, u.officer_level,
            COUNT(a.id) FILTER (WHERE a.outcome = 'missed')::int AS missed_count,
            COUNT(a.id) FILTER (WHERE a.outcome IN ('met', 'missed'))::int AS finished_count,
            COUNT(a.id) FILTER (WHERE a.ended_at IS NULL)::int AS open_assigned_count
     FROM users u
     LEFT JOIN assignments a ON a.officer_id = u.id
     WHERE u.role = 'officer' AND u.active = true
     GROUP BY u.id, u.name, u.officer_level
     ORDER BY u.officer_level ASC, u.name ASC`
  );

  const officerPerformance = officerRows.map((o) => {
    const missedCount = o.missed_count || 0;
    const finishedCount = o.finished_count || 0;
    const breachRate = finishedCount > 0 ? Math.round((missedCount / finishedCount) * 1000) / 10 : 0;
    return {
      id: o.id,
      name: o.name,
      level: o.officer_level,
      missedCount,
      finishedCount,
      openAssignedCount: o.open_assigned_count || 0,
      breachRate
    };
  });

  return {
    clockAt: clockNow.toISO(),
    summary: {
      totalOpen,
      escalatedCount,
      ageingOver15Count,
      breachedCount,
      avgResolutionWorkingDays
    },
    byLevel,
    byCategory,
    ageing,
    oldestGrievance,
    officerPerformance,
    openGrievances
  };
}
