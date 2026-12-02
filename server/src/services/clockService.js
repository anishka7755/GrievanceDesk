import { toIstDateTime } from '../domain/clock.js';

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
