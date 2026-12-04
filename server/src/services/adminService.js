import bcrypt from 'bcrypt';
import { DateTime } from 'luxon';
import { IST_ZONE } from '../domain/clock.js';
import { readClockNow } from './clockService.js';
import { AppError } from './errors.js';

function mapUserRow(u) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    companyId: u.company_id,
    companyName: u.company_name || null,
    officerLevel: u.officer_level,
    active: u.active
  };
}

/**
 * List all configured project holidays ordered by date ascending.
 * @param {import('pg').Pool} pool
 */
export async function listHolidays(pool) {
  const { rows } = await pool.query(
    `SELECT id, date::text AS date, name
     FROM holidays
     ORDER BY date ASC, id ASC`
  );
  return rows;
}

/**
 * Add a project holiday and record an audit log entry.
 * @param {import('pg').Pool} pool
 * @param {{ date: string, name: string, actorId: number }} params
 */
export async function createHoliday(pool, { date, name, actorId }) {
  const dt = DateTime.fromISO(date, { zone: IST_ZONE });
  if (!dt.isValid || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new AppError(400, 'invalid_input', 'Date must be a valid YYYY-MM-DD value.');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const clockAt = await readClockNow(client);

    const { rows: existing } = await client.query(
      'SELECT id FROM holidays WHERE date = $1',
      [date]
    );
    if (existing.length > 0) {
      throw new AppError(409, 'duplicate_holiday', `A holiday is already scheduled on ${date}.`);
    }

    const { rows } = await client.query(
      `INSERT INTO holidays (date, name)
       VALUES ($1, $2)
       RETURNING id, date::text AS date, name`,
      [date, name.trim()]
    );
    const holiday = rows[0];

    await client.query(
      `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
       VALUES ($1, 'holiday.create', 'holiday', $2, NULL, $3, $4, 'staff')`,
      [actorId, String(holiday.id), JSON.stringify(holiday), clockAt.toISO()]
    );

    await client.query('COMMIT');
    return holiday;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Remove a project holiday and record an audit log entry.
 * @param {import('pg').Pool} pool
 * @param {{ id: number, actorId: number }} params
 */
export async function deleteHoliday(pool, { id, actorId }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const clockAt = await readClockNow(client);

    const { rows } = await client.query(
      `DELETE FROM holidays
       WHERE id = $1
       RETURNING id, date::text AS date, name`,
      [id]
    );
    if (rows.length === 0) {
      throw new AppError(404, 'not_found', 'Holiday not found.');
    }
    const deleted = rows[0];

    await client.query(
      `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
       VALUES ($1, 'holiday.delete', 'holiday', $2, $3, NULL, $4, 'staff')`,
      [actorId, String(id), JSON.stringify(deleted), clockAt.toISO()]
    );

    await client.query('COMMIT');
    return { deleted: true, id };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * List all users (without password_hash) and companies.
 * @param {import('pg').Pool} pool
 */
export async function listUsersAndCompanies(pool) {
  const [{ rows: userRows }, { rows: companies }] = await Promise.all([
    pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.company_id, c.name AS company_name,
              u.officer_level, u.active
       FROM users u
       LEFT JOIN companies c ON c.id = u.company_id
       ORDER BY u.active DESC, u.role ASC, u.officer_level ASC NULLS LAST, u.name ASC`
    ),
    pool.query('SELECT id, name FROM companies ORDER BY name ASC')
  ]);

  return {
    users: userRows.map(mapUserRow),
    companies
  };
}

/**
 * Create a new user with role constraints and password hashing.
 * @param {import('pg').Pool} pool
 */
export async function createUser(pool, { name, email, password, role, companyId, officerLevel, actorId }) {
  const normalizedEmail = email.trim().toLowerCase();
  if (role === 'contractor' && !companyId) {
    throw new AppError(400, 'invalid_input', 'Contractor users must belong to a company.');
  }
  if (role === 'officer' && (!officerLevel || officerLevel < 1 || officerLevel > 3)) {
    throw new AppError(400, 'invalid_input', 'Officer users must have an officer level between 1 and 3.');
  }

  const resolvedCompanyId = role === 'contractor' ? companyId : null;
  const resolvedLevel = role === 'officer' ? officerLevel : null;
  const passwordHash = await bcrypt.hash(password, 10);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const clockAt = await readClockNow(client);

    const { rows: existing } = await client.query(
      'SELECT id FROM users WHERE lower(email) = $1',
      [normalizedEmail]
    );
    if (existing.length > 0) {
      throw new AppError(409, 'duplicate_email', 'A user with this email already exists.');
    }

    if (resolvedCompanyId !== null) {
      const { rows: companyRows } = await client.query(
        'SELECT id FROM companies WHERE id = $1',
        [resolvedCompanyId]
      );
      if (companyRows.length === 0) {
        throw new AppError(400, 'invalid_input', 'Selected company does not exist.');
      }
    }

    const { rows: inserted } = await client.query(
      `INSERT INTO users (name, email, password_hash, role, company_id, officer_level, active)
       VALUES ($1, $2, $3, $4, $5, $6, true)
       RETURNING id`,
      [name.trim(), normalizedEmail, passwordHash, role, resolvedCompanyId, resolvedLevel]
    );

    const { rows: fullRows } = await client.query(
      `SELECT u.id, u.name, u.email, u.role, u.company_id, c.name AS company_name,
              u.officer_level, u.active
       FROM users u
       LEFT JOIN companies c ON c.id = u.company_id
       WHERE u.id = $1`,
      [inserted[0].id]
    );
    const created = mapUserRow(fullRows[0]);

    await client.query(
      `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
       VALUES ($1, 'user.create', 'user', $2, NULL, $3, $4, 'staff')`,
      [actorId, String(created.id), JSON.stringify(created), clockAt.toISO()]
    );

    await client.query('COMMIT');
    return created;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Update a user's active status or name.
 * @param {import('pg').Pool} pool
 */
export async function updateUser(pool, { id, active, name, actorId }) {
  if (active === false && id === actorId) {
    throw new AppError(400, 'cannot_deactivate_self', 'You cannot deactivate your own account.');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const clockAt = await readClockNow(client);

    const { rows: existingRows } = await client.query(
      `SELECT u.id, u.name, u.email, u.role, u.company_id, c.name AS company_name,
              u.officer_level, u.active
       FROM users u
       LEFT JOIN companies c ON c.id = u.company_id
       WHERE u.id = $1
       FOR UPDATE OF u`,
      [id]
    );
    if (existingRows.length === 0) {
      throw new AppError(404, 'not_found', 'User not found.');
    }
    const oldUser = mapUserRow(existingRows[0]);

    const nextName = name !== undefined ? name.trim() : oldUser.name;
    const nextActive = active !== undefined ? active : oldUser.active;

    await client.query(
      `UPDATE users SET name = $1, active = $2 WHERE id = $3`,
      [nextName, nextActive, id]
    );

    const newUser = { ...oldUser, name: nextName, active: nextActive };

    await client.query(
      `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
       VALUES ($1, 'user.update', 'user', $2, $3, $4, $5, 'staff')`,
      [actorId, String(id), JSON.stringify(oldUser), JSON.stringify(newUser), clockAt.toISO()]
    );

    await client.query('COMMIT');
    return newUser;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * List all packages ordered by id ascending.
 * @param {import('pg').Pool} pool
 */
export async function listPackages(pool) {
  const { rows } = await pool.query('SELECT id, code, name FROM packages ORDER BY id ASC');
  return rows;
}

/**
 * Create a new package and record an audit log entry.
 * @param {import('pg').Pool} pool
 * @param {{ code: string, name: string, actorId: number }} params
 */
export async function createPackage(pool, { code, name, actorId }) {
  const cleanCode = code.trim().toUpperCase();
  const cleanName = name.trim();

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const clockAt = await readClockNow(client);

    const { rows: existing } = await client.query(
      'SELECT id FROM packages WHERE upper(code) = $1',
      [cleanCode]
    );
    if (existing.length > 0) {
      throw new AppError(409, 'duplicate_package', `Package code ${cleanCode} already exists.`);
    }

    const { rows } = await client.query(
      `INSERT INTO packages (code, name)
       VALUES ($1, $2)
       RETURNING id, code, name`,
      [cleanCode, cleanName]
    );
    const pkg = rows[0];

    await client.query(
      `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
       VALUES ($1, 'package.create', 'package', $2, NULL, $3, $4, 'staff')`,
      [actorId, String(pkg.id), JSON.stringify(pkg), clockAt.toISO()]
    );

    await client.query('COMMIT');
    return pkg;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Create a new contractor company and record an audit log entry.
 * @param {import('pg').Pool} pool
 * @param {{ name: string, actorId: number }} params
 */
export async function createCompany(pool, { name, actorId }) {
  const cleanName = name.trim();

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const clockAt = await readClockNow(client);

    const { rows: existing } = await client.query(
      'SELECT id FROM companies WHERE lower(name) = lower($1)',
      [cleanName]
    );
    if (existing.length > 0) {
      throw new AppError(409, 'duplicate_company', `Company "${cleanName}" already exists.`);
    }

    const { rows } = await client.query(
      `INSERT INTO companies (name)
       VALUES ($1)
       RETURNING id, name`,
      [cleanName]
    );
    const company = rows[0];

    await client.query(
      `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
       VALUES ($1, 'company.create', 'company', $2, NULL, $3, $4, 'staff')`,
      [actorId, String(company.id), JSON.stringify(company), clockAt.toISO()]
    );

    await client.query('COMMIT');
    return company;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
