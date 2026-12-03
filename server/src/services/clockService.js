import { toIstDateTime } from '../domain/clock.js';
import { AppError } from './errors.js';

/**
 * Read current business time in IST from PostgreSQL app_clock inside a transaction or pool.
 * Uses clock_timestamp() + offset_seconds (never now()).
 * @param {import('pg').Pool | import('pg').PoolClient} txOrPool
 * @returns {Promise<import('luxon').DateTime>}
 */
export async function readClockNow(txOrPool) {
  const { rows } = await txOrPool.query(
    `SELECT (clock_timestamp() + (offset_seconds * interval '1 second')) AS clock_at
     FROM app_clock
     WHERE id = 1`
  );
  if (rows.length === 0) {
    throw new Error('app_clock row (id = 1) is missing');
  }
  return toIstDateTime(rows[0].clock_at);
}

/**
 * Load all holiday dates as a Set of YYYY-MM-DD strings (read as text to avoid timezone shifts).
 * @param {import('pg').Pool | import('pg').PoolClient} txOrPool
 * @returns {Promise<Set<string>>}
 */
export async function loadHolidays(txOrPool) {
  const { rows } = await txOrPool.query('SELECT date::text AS date_str FROM holidays');
  return new Set(rows.map((r) => r.date_str));
}

/**
 * Load all holidays as a Map<YYYY-MM-DD, name>.
 * @param {import('pg').Pool | import('pg').PoolClient} txOrPool
 * @returns {Promise<Map<string, string>>}
 */
export async function loadHolidayMap(txOrPool) {
  const { rows } = await txOrPool.query('SELECT date::text AS date_str, name FROM holidays');
  const map = new Map();
  for (const r of rows) {
    map.set(r.date_str, r.name);
  }
  return map;
}

/**
 * Load SLA policy rows keyed by level (1..3).
 * @param {import('pg').Pool | import('pg').PoolClient} txOrPool
 * @returns {Promise<Record<number, { level: number, ackDays: number | null, resolveDays: number }>>}
 */
export async function loadSlaPolicy(txOrPool) {
  const { rows } = await txOrPool.query(
    'SELECT level, ack_days, resolve_days FROM sla_policy ORDER BY level'
  );
  const policy = {};
  for (const row of rows) {
    policy[row.level] = {
      level: row.level,
      ackDays: row.ack_days,
      resolveDays: row.resolve_days
    };
  }
  return policy;
}

/**
 * Read current test-clock state (IST timestamp and offset_seconds).
 * @param {import('pg').Pool | import('pg').PoolClient} txOrPool
 * @returns {Promise<{ clockAt: string, offsetSeconds: number, isTestClock: boolean }>}
 */
export async function getClockState(txOrPool) {
  const { rows } = await txOrPool.query(
    `SELECT offset_seconds,
            (clock_timestamp() + (offset_seconds * interval '1 second')) AS clock_at
     FROM app_clock
     WHERE id = 1`
  );
  if (rows.length === 0) {
    throw new Error('app_clock row (id = 1) is missing');
  }
  return {
    clockAt: toIstDateTime(rows[0].clock_at).toISO(),
    offsetSeconds: Number(rows[0].offset_seconds),
    isTestClock: true
  };
}

/**
 * Update the database test clock (DEV_MODE admin only).
 * Computes offset_seconds from PostgreSQL clock_timestamp() without using Node system time.
 * @param {import('pg').Pool} pool
 * @param {{ actorId: number, clockAt?: string, jumpDays?: number, jumpHours?: number, reset?: boolean }} params
 */
export async function updateTestClock(pool, { actorId, clockAt, jumpDays, jumpHours, reset }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: currentRows } = await client.query(
      `SELECT offset_seconds,
              (clock_timestamp() + (offset_seconds * interval '1 second')) AS clock_at
       FROM app_clock
       WHERE id = 1
       FOR UPDATE`
    );
    if (currentRows.length === 0) {
      throw new Error('app_clock row (id = 1) is missing');
    }

    const prevOffset = Number(currentRows[0].offset_seconds);
    const prevClock = toIstDateTime(currentRows[0].clock_at);

    let updatedRows;
    if (reset) {
      ({ rows: updatedRows } = await client.query(
        `UPDATE app_clock
         SET offset_seconds = 0
         WHERE id = 1
         RETURNING offset_seconds,
                   (clock_timestamp() + (offset_seconds * interval '1 second')) AS clock_at`
      ));
    } else if (clockAt !== undefined) {
      let target;
      try {
        target = toIstDateTime(clockAt);
      } catch {
        throw new AppError(400, 'invalid_input', 'clockAt must be a valid ISO date/time.');
      }
      ({ rows: updatedRows } = await client.query(
        `UPDATE app_clock
         SET offset_seconds = ROUND(EXTRACT(EPOCH FROM ($1::timestamptz - clock_timestamp())))::bigint
         WHERE id = 1
         RETURNING offset_seconds,
                   (clock_timestamp() + (offset_seconds * interval '1 second')) AS clock_at`,
        [target.toISO()]
      ));
    } else {
      const deltaSeconds =
        Math.round((Number(jumpDays || 0) * 86400) + (Number(jumpHours || 0) * 3600));
      ({ rows: updatedRows } = await client.query(
        `UPDATE app_clock
         SET offset_seconds = offset_seconds + $1
         WHERE id = 1
         RETURNING offset_seconds,
                   (clock_timestamp() + (offset_seconds * interval '1 second')) AS clock_at`,
        [deltaSeconds]
      ));
    }

    const newOffset = Number(updatedRows[0].offset_seconds);
    const newClock = toIstDateTime(updatedRows[0].clock_at);
    const movedBackwards = newClock.toMillis() < prevClock.toMillis();

    await client.query(
      `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
       VALUES ($1, 'admin.clock_update', 'app_clock', '1', $2, $3, $4, 'staff')`,
      [
        actorId,
        JSON.stringify({ offsetSeconds: prevOffset, clockAt: prevClock.toISO() }),
        JSON.stringify({ offsetSeconds: newOffset, clockAt: newClock.toISO(), movedBackwards }),
        newClock.toISO()
      ]
    );

    await client.query('COMMIT');
    return {
      clockAt: newClock.toISO(),
      offsetSeconds: newOffset,
      isTestClock: true,
      movedBackwards,
      ...(movedBackwards
        ? { warning: 'Clock moved backwards; past events and stored deadlines are not undone.' }
        : {})
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * List recent audit events newest first by real recorded time.
 * @param {import('pg').Pool} pool
 * @param {number} [limit]
 */
export async function listClockEvents(pool, limit = 25) {
  const { rows } = await pool.query(
    `SELECT a.id, a.action, a.entity, a.entity_id, a.old, a.new,
            a.clock_at, a.recorded_at, u.name AS actor_name
     FROM audit_log a
     LEFT JOIN users u ON u.id = a.actor_id
     ORDER BY a.recorded_at DESC, a.id DESC
     LIMIT $1`,
    [limit]
  );

  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    entity: r.entity,
    entityId: r.entity_id,
    actorName: r.actor_name || 'System',
    old: r.old,
    new: r.new,
    clockAt: toIstDateTime(r.clock_at).toISO(),
    recordedAt: toIstDateTime(r.recorded_at).toISO()
  }));
}

/**
 * Reset test clock to real time and clear transactional grievance data (DEV_MODE admin only).
 * @param {import('pg').Pool} pool
 * @param {{ actorId: number }} params
 */
export async function resetSampleData(pool, { actorId }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: updatedRows } = await client.query(
      `UPDATE app_clock
       SET offset_seconds = 0
       WHERE id = 1
       RETURNING offset_seconds,
                 (clock_timestamp() + (offset_seconds * interval '1 second')) AS clock_at`
    );
    const clockAt = toIstDateTime(updatedRows[0].clock_at).toISO();

    await client.query('DELETE FROM outbox');
    await client.query('DELETE FROM escalations');
    await client.query('DELETE FROM assignments');
    await client.query('DELETE FROM internal_attachments');
    await client.query('DELETE FROM internal_notes');
    await client.query('DELETE FROM attachments');
    await client.query('DELETE FROM messages');
    await client.query('DELETE FROM grievances');

    await client.query(
      `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
       VALUES ($1, 'admin.reset_sample_data', 'app_clock', '1', NULL, $2, $3, 'staff')`,
      [actorId, JSON.stringify({ offsetSeconds: 0, clockAt }), clockAt]
    );

    await client.query('COMMIT');
    return {
      clockAt,
      offsetSeconds: 0,
      isTestClock: true,
      reset: true
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
