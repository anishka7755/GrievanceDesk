import { computeEscalationDeadline, isOverdue } from '../domain/sla.js';
import { loadHolidays, loadSlaPolicy, readClockNow } from './clockService.js';

const OPEN_UNPAUSED_STATUSES = ['Submitted', 'Acknowledged', 'Under review', 'Reopened'];

/**
 * Determine whether a grievance has crossed its ack or resolve deadline at clockAt.
 * @param {object} row
 * @param {import('luxon').DateTime} clockAt
 * @returns {{ missed: boolean, dueMissedAt?: string | Date, reason?: string }}
 */
export function findMissedDeadline(row, clockAt) {
  if (!OPEN_UNPAUSED_STATUSES.includes(row.status) || row.breached_at != null) {
    return { missed: false };
  }
  if (row.acked_at == null && row.ack_due_at != null && isOverdue(clockAt, row.ack_due_at)) {
    return { missed: true, dueMissedAt: row.ack_due_at, reason: 'ack_overdue' };
  }
  if (isOverdue(clockAt, row.current_due_at)) {
    return { missed: true, dueMissedAt: row.current_due_at, reason: 'resolve_overdue' };
  }
  return { missed: false };
}

/**
 * Insert one email row and one inapp row into the outbox in the active transaction.
 * @param {import('pg').PoolClient} client
 * @param {{ recipientId: number, event: string, grievanceId: number, title: string, body: string, createdAt: string }} params
 */
async function insertOutboxPair(client, { recipientId, event, grievanceId, title, body, createdAt }) {
  for (const channel of ['email', 'inapp']) {
    await client.query(
      `INSERT INTO outbox (recipient_id, channel, event, grievance_id, title, body, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [recipientId, channel, event, grievanceId, title, body, createdAt]
    );
  }
}

/**
 * Escalate a single grievance if it is overdue, in its own committed transaction.
 * Uses FOR UPDATE SKIP LOCKED and the escalations unique key for exactly-once semantics.
 * @param {import('pg').Pool} pool
 * @param {number} grievanceId
 * @returns {Promise<{ escalated: boolean, fromLevel?: number, toLevel?: number | null, breached?: boolean }>}
 */
export async function escalateIfDue(pool, grievanceId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      'SELECT * FROM grievances WHERE id = $1 FOR UPDATE SKIP LOCKED',
      [grievanceId]
    );
    if (rows.length === 0) {
      await client.query('COMMIT');
      return { escalated: false };
    }

    const row = rows[0];
    const clockAt = await readClockNow(client);
    const overdue = findMissedDeadline(row, clockAt);
    if (!overdue.missed) {
      await client.query('COMMIT');
      return { escalated: false };
    }

    const fromLevel = row.level;
    const toLevel = fromLevel < 3 ? fromLevel + 1 : null;
    const clockIso = clockAt.toISO();

    const { rows: escRows } = await client.query(
      `INSERT INTO escalations (grievance_id, cycle, from_level, to_level, due_missed_at, escalated_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (grievance_id, cycle, from_level) DO NOTHING
       RETURNING id`,
      [row.id, row.cycle, fromLevel, toLevel, overdue.dueMissedAt, clockIso]
    );

    if (escRows.length === 0) {
      await client.query('COMMIT');
      return { escalated: false };
    }

    await client.query(
      `UPDATE assignments
       SET ended_at = $1, outcome = 'missed'
       WHERE grievance_id = $2 AND cycle = $3 AND level = $4 AND ended_at IS NULL`,
      [clockIso, row.id, row.cycle, fromLevel]
    );

    if (toLevel !== null) {
      const holidays = await loadHolidays(client);
      const policyByLevel = await loadSlaPolicy(client);
      const { dueAt } = computeEscalationDeadline({
        escalatedAt: clockAt,
        toLevel,
        policyByLevel,
        holidays
      });
      const nextDueIso = dueAt.toISO();
      const nextOfficerId = toLevel === 2 ? row.l2_id : row.l3_id;

      await client.query(
        `INSERT INTO assignments (grievance_id, cycle, level, officer_id, started_at, due_at, original_due_at)
         VALUES ($1, $2, $3, $4, $5, $6, $6)`,
        [row.id, row.cycle, toLevel, nextOfficerId, clockIso, nextDueIso]
      );

      await client.query(
        `UPDATE grievances
         SET level = $1,
             original_due_at = $2,
             current_due_at = $2,
             ack_due_at = NULL,
             version = version + 1
         WHERE id = $3`,
        [toLevel, nextDueIso, row.id]
      );

      await client.query(
        `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
         VALUES (NULL, 'grievance.escalate', 'grievance', $1, $2, $3, $4, 'all')`,
        [
          String(row.id),
          JSON.stringify({ level: fromLevel, version: row.version }),
          JSON.stringify({
            level: toLevel,
            currentDueAt: nextDueIso,
            reason: overdue.reason,
            version: row.version + 1
          }),
          clockIso
        ]
      );

      await insertOutboxPair(client, {
        recipientId: nextOfficerId,
        event: 'grievance.escalate',
        grievanceId: row.id,
        title: `Grievance ${row.number} escalated to Level ${toLevel}`,
        body: `Grievance ${row.number} (${row.subject}) missed its Level ${fromLevel} deadline and is now assigned to you.`,
        createdAt: clockIso
      });
    } else {
      await client.query(
        `UPDATE grievances
         SET breached_at = $1,
             version = version + 1
         WHERE id = $2`,
        [clockIso, row.id]
      );

      await client.query(
        `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
         VALUES (NULL, 'grievance.breach', 'grievance', $1, $2, $3, $4, 'all')`,
        [
          String(row.id),
          JSON.stringify({ level: 3, breachedAt: null, version: row.version }),
          JSON.stringify({
            level: 3,
            breachedAt: clockIso,
            reason: overdue.reason,
            version: row.version + 1
          }),
          clockIso
        ]
      );

      await insertOutboxPair(client, {
        recipientId: row.l3_id,
        event: 'grievance.breach',
        grievanceId: row.id,
        title: `Grievance ${row.number} breached SLA at Level 3`,
        body: `Grievance ${row.number} (${row.subject}) missed its Level 3 resolution deadline.`,
        createdAt: clockIso
      });
    }

    await client.query('COMMIT');
    return { escalated: true, fromLevel, toLevel, breached: toLevel === null };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Find all candidate overdue grievances and run escalateIfDue on each.
 * @param {import('pg').Pool} pool
 * @returns {Promise<number>} Number of grievances escalated or breached.
 */
export async function runEscalationSweep(pool) {
  const clockAt = await readClockNow(pool);
  const { rows } = await pool.query(
    `SELECT id
     FROM grievances
     WHERE status IN ('Submitted', 'Acknowledged', 'Under review', 'Reopened')
       AND breached_at IS NULL
       AND (
         (acked_at IS NULL AND ack_due_at IS NOT NULL AND ack_due_at < $1::timestamptz)
         OR current_due_at < $1::timestamptz
       )
     ORDER BY id`,
    [clockAt.toISO()]
  );

  let count = 0;
  for (const row of rows) {
    const res = await escalateIfDue(pool, row.id);
    if (res.escalated) {
      count += 1;
    }
  }
  return count;
}
