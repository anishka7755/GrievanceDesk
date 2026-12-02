import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { AppError } from './errors.js';
import { readClockNow } from './clockService.js';

const SESSION_TTL_HOURS = 24;

/**
 * Strip sensitive fields from a user row.
 * @param {object} row
 * @returns {{ id: number, name: string, email: string, role: string, companyId: number | null, companyName: string | null, officerLevel: number | null }}
 */
export function sanitizeUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    companyId: row.company_id ?? null,
    companyName: row.company_name ?? null,
    officerLevel: row.officer_level ?? null
  };
}

/**
 * Authenticate a user by email and password and create a database session.
 * @param {import('pg').Pool} pool
 * @param {{ email: string, password: string }} params
 */
export async function loginWithPassword(pool, { email, password }) {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, u.password_hash, u.role, u.company_id, u.officer_level, u.active,
            c.name AS company_name
     FROM users u
     LEFT JOIN companies c ON c.id = u.company_id
     WHERE LOWER(u.email) = LOWER($1)`,
    [email.trim()]
  );

  const user = rows[0];
  if (!user || !user.active) {
    throw new AppError(401, 'invalid_credentials', 'Invalid email or password.');
  }

  const matches = await bcrypt.compare(password, user.password_hash);
  if (!matches) {
    throw new AppError(401, 'invalid_credentials', 'Invalid email or password.');
  }

  const clockAt = await readClockNow(pool);
  const expiresAt = clockAt.plus({ hours: SESSION_TTL_HOURS });
  const sessionId = crypto.randomBytes(32).toString('hex');

  await pool.query(
    `INSERT INTO sessions (id, user_id, created_at, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [sessionId, user.id, clockAt.toISO(), expiresAt.toISO()]
  );

  return {
    sessionId,
    expiresAt: expiresAt.toJSDate(),
    user: sanitizeUser(user)
  };
}

/**
 * Look up an active, non-expired session and return the sanitized user or null.
 * @param {import('pg').Pool} pool
 * @param {string | null | undefined} sessionId
 */
export async function getSessionUser(pool, sessionId) {
  if (!sessionId || typeof sessionId !== 'string') {
    return null;
  }

  const clockAt = await readClockNow(pool);
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, u.role, u.company_id, u.officer_level, u.active,
            c.name AS company_name
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN companies c ON c.id = u.company_id
     WHERE s.id = $1 AND s.expires_at > $2 AND u.active = true`,
    [sessionId, clockAt.toISO()]
  );

  if (rows.length === 0) {
    return null;
  }
  return sanitizeUser(rows[0]);
}

/**
 * Delete a session row on logout.
 * @param {import('pg').Pool} pool
 * @param {string | null | undefined} sessionId
 */
export async function logoutSession(pool, sessionId) {
  if (!sessionId) return;
  await pool.query('DELETE FROM sessions WHERE id = $1', [sessionId]);
}
