import { computeInitialDeadlines } from '../domain/sla.js';
import { getCurrentOfficerId, validateTransition } from '../domain/transitions.js';
import { determineInitialLevel } from '../domain/variant/index.js';
import { loadHolidays, loadSlaPolicy, readClockNow } from './clockService.js';
import { AppError } from './errors.js';

/**
 * Allow-list serializer for contractor responses. Never includes staff-only or internal fields.
 * @param {object} row
 */
export function serializeGrievanceForContractor(row) {
  return {
    id: row.id,
    number: row.number,
    companyId: row.company_id,
    packageId: row.package_id,
    packageCode: row.package_code ?? null,
    packageName: row.package_name ?? null,
    category: row.category,
    subject: row.subject,
    description: row.description,
    amount: row.amount != null ? String(row.amount) : null,
    reference: row.reference ?? null,
    status: row.status,
    level: row.level,
    submittedAt: row.submitted_at,
    startDate: row.start_date,
    ackDueAt: row.ack_due_at ?? null,
    ackedAt: row.acked_at ?? null,
    originalDueAt: row.original_due_at,
    currentDueAt: row.current_due_at,
    pausedAt: row.paused_at ?? null,
    resolvedAt: row.resolved_at ?? null,
    resolutionText: row.resolution_text ?? null,
    disputeUntil: row.dispute_until ?? null,
    closedAt: row.closed_at ?? null,
    breachedAt: row.breached_at ?? null,
    cycle: row.cycle,
    reopenCount: row.reopen_count,
    linkedTo: row.linked_to ?? null,
    version: row.version
  };
}

/**
 * Staff serializer (officers and admins).
 * @param {object} row
 */
export function serializeGrievanceForStaff(row) {
  return {
    ...serializeGrievanceForContractor(row),
    createdBy: row.created_by,
    companyName: row.company_name ?? null,
    l1Id: row.l1_id ?? null,
    l2Id: row.l2_id,
    l3Id: row.l3_id,
    currentOfficerId: getCurrentOfficerId(row)
  };
}

function serializeForActor(row, actor) {
  return actor.role === 'contractor'
    ? serializeGrievanceForContractor(row)
    : serializeGrievanceForStaff(row);
}

const GRIEVANCE_SELECT = `
  SELECT g.*, p.code AS package_code, p.name AS package_name, c.name AS company_name
  FROM grievances g
  JOIN packages p ON p.id = g.package_id
  JOIN companies c ON c.id = g.company_id
`;

/**
 * Create a new grievance for a contractor, copying L1/L2/L3 officers from routing_rules.
 * @param {import('pg').Pool} pool
 * @param {{ actor: { id: number, role: string, companyId: number | null }, input: object }} params
 */
export async function createGrievance(pool, { actor, input }) {
  if (actor.role !== 'contractor' || !actor.companyId) {
    throw new AppError(403, 'forbidden', 'Only contractors can submit grievances.');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const clockAt = await readClockNow(client);
    const holidays = await loadHolidays(client);
    const policyByLevel = await loadSlaPolicy(client);

    const { rows: routeRows } = await client.query(
      `SELECT l1_id, l2_id, l3_id
       FROM routing_rules
       WHERE category = $1 AND package_id = $2`,
      [input.category, input.packageId]
    );
    if (routeRows.length === 0) {
      throw new AppError(
        409,
        'missing_routing_rule',
        'No routing rule is configured for this category and package.'
      );
    }
    const route = routeRows[0];

    const initialLevel = determineInitialLevel({ amount: input.amount });
    const { startDate, ackDueAt, dueAt } = computeInitialDeadlines({
      submittedAt: clockAt,
      level: initialLevel,
      policyByLevel,
      holidays
    });

    const { rows: seqRows } = await client.query("SELECT nextval('grievance_number_seq') AS seq");
    const seq = Number(seqRows[0].seq);
    const number = `GRV-${clockAt.year}-${String(seq).padStart(4, '0')}`;

    const { rows: insertedRows } = await client.query(
      `INSERT INTO grievances (
         number, company_id, created_by, package_id, category, subject, description,
         amount, reference, status, level, l1_id, l2_id, l3_id,
         submitted_at, start_date, ack_due_at, original_due_at, current_due_at
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7,
         $8, $9, 'Submitted', $10, $11, $12, $13,
         $14, $15, $16, $17, $18
       )
       RETURNING id`,
      [
        number,
        actor.companyId,
        actor.id,
        input.packageId,
        input.category,
        input.subject.trim(),
        input.description.trim(),
        input.amount ?? null,
        input.reference ? input.reference.trim() : null,
        initialLevel,
        initialLevel === 1 ? route.l1_id : null,
        route.l2_id,
        route.l3_id,
        clockAt.toISO(),
        startDate,
        ackDueAt ? ackDueAt.toISO() : null,
        dueAt.toISO(),
        dueAt.toISO()
      ]
    );
    const grievanceId = insertedRows[0].id;

    const assignedOfficerId = initialLevel === 1 ? route.l1_id : route.l2_id;
    await client.query(
      `INSERT INTO assignments (
         grievance_id, cycle, level, officer_id, started_at, due_at, original_due_at
       ) VALUES ($1, 1, $2, $3, $4, $5, $6)`,
      [grievanceId, initialLevel, assignedOfficerId, clockAt.toISO(), dueAt.toISO(), dueAt.toISO()]
    );

    await client.query(
      `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
       VALUES ($1, 'grievance.create', 'grievance', $2, NULL, $3, $4, 'all')`,
      [
        actor.id,
        String(grievanceId),
        JSON.stringify({
          number,
          status: 'Submitted',
          level: initialLevel,
          packageId: input.packageId,
          category: input.category
        }),
        clockAt.toISO()
      ]
    );

    const { rows: fullRows } = await client.query(`${GRIEVANCE_SELECT} WHERE g.id = $1`, [grievanceId]);
    await client.query('COMMIT');
    return serializeForActor(fullRows[0], actor);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * List grievances visible to the signed-in actor.
 * @param {import('pg').Pool} pool
 * @param {{ actor: { id: number, role: string, companyId: number | null } }} params
 */
export async function listGrievances(pool, { actor }) {
  let whereClause = '';
  let params = [];

  if (actor.role === 'contractor') {
    whereClause = 'WHERE g.company_id = $1';
    params = [actor.companyId];
  } else if (actor.role === 'officer') {
    whereClause = `
      WHERE (
        g.l1_id = $1 OR g.l2_id = $1 OR g.l3_id = $1
        OR EXISTS (SELECT 1 FROM assignments a WHERE a.grievance_id = g.id AND a.officer_id = $1)
      )
    `;
    params = [actor.id];
  }

  const { rows } = await pool.query(
    `${GRIEVANCE_SELECT} ${whereClause} ORDER BY g.id DESC`,
    params
  );
  return rows.map((row) => serializeForActor(row, actor));
}

/**
 * Fetch a single grievance by ID with role-based visibility enforcement.
 * Other company's record always returns 404.
 * @param {import('pg').Pool} pool
 * @param {{ actor: { id: number, role: string, companyId: number | null }, grievanceId: number }} params
 */
export async function getGrievanceById(pool, { actor, grievanceId }) {
  const { rows } = await pool.query(`${GRIEVANCE_SELECT} WHERE g.id = $1`, [grievanceId]);
  if (rows.length === 0) {
    throw new AppError(404, 'not_found', 'Grievance not found.');
  }
  const row = rows[0];

  if (actor.role === 'contractor' && row.company_id !== actor.companyId) {
    throw new AppError(404, 'not_found', 'Grievance not found.');
  }

  if (actor.role === 'officer') {
    const isAssigned =
      row.l1_id === actor.id || row.l2_id === actor.id || row.l3_id === actor.id;
    if (!isAssigned) {
      const { rows: historyRows } = await pool.query(
        'SELECT 1 FROM assignments WHERE grievance_id = $1 AND officer_id = $2 LIMIT 1',
        [grievanceId, actor.id]
      );
      if (historyRows.length === 0) {
        throw new AppError(403, 'forbidden', 'You are not assigned to this grievance.');
      }
    }
  }

  return serializeForActor(row, actor);
}

/**
 * Execute a status transition on a grievance inside a single transaction.
 * @param {import('pg').Pool} pool
 * @param {{ actor: object, grievanceId: number, action: string, payload?: object }} params
 */
export async function transitionGrievance(pool, { actor, grievanceId, action, payload = {} }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      'SELECT * FROM grievances WHERE id = $1 FOR UPDATE',
      [grievanceId]
    );
    if (rows.length === 0) {
      throw new AppError(404, 'not_found', 'Grievance not found.');
    }
    const grievance = rows[0];

    const check = validateTransition({ grievance, action, actor });
    if (!check.ok) {
      throw new AppError(check.statusCode, check.error, check.reason);
    }

    if (payload.version !== undefined && Number(payload.version) !== grievance.version) {
      throw new AppError(
        409,
        'version_conflict',
        'Grievance was modified by another request. Please refresh and try again.'
      );
    }

    const clockAt = await readClockNow(client);
    const updates = ['status = $1', 'version = version + 1'];
    const values = [check.toStatus];

    const pushParam = (col, val) => {
      values.push(val);
      updates.push(`${col} = $${values.length}`);
    };

    if (action === 'acknowledge') {
      pushParam('acked_at', clockAt.toISO());
    } else if (action === 'ask') {
      const msg = typeof payload.message === 'string' ? payload.message.trim() : '';
      if (!msg) {
        throw new AppError(400, 'invalid_input', 'A question message is required.');
      }
      await client.query(
        `INSERT INTO messages (grievance_id, author_id, kind, body, created_at)
         VALUES ($1, $2, 'question', $3, $4)`,
        [grievanceId, actor.id, msg, clockAt.toISO()]
      );
    } else if (action === 'reply') {
      const msg = typeof payload.message === 'string' ? payload.message.trim() : '';
      if (!msg) {
        throw new AppError(400, 'invalid_input', 'A reply message is required.');
      }
      await client.query(
        `INSERT INTO messages (grievance_id, author_id, kind, body, created_at)
         VALUES ($1, $2, 'reply', $3, $4)`,
        [grievanceId, actor.id, msg, clockAt.toISO()]
      );
    } else if (action === 'resolve') {
      const resolutionText =
        typeof payload.resolutionText === 'string' ? payload.resolutionText.trim() : '';
      if (!resolutionText) {
        throw new AppError(400, 'invalid_input', 'Resolution reply text is required.');
      }
      pushParam('resolved_at', clockAt.toISO());
      pushParam('resolution_text', resolutionText);
    } else if (action === 'accept') {
      pushParam('closed_at', clockAt.toISO());
    } else if (action === 'dispute') {
      const reason = typeof payload.reason === 'string' ? payload.reason.trim() : '';
      if (!reason) {
        throw new AppError(400, 'invalid_input', 'A dispute reason is required.');
      }
      updates.push('cycle = cycle + 1', 'reopen_count = reopen_count + 1');
      await client.query(
        `INSERT INTO messages (grievance_id, author_id, kind, body, created_at)
         VALUES ($1, $2, 'dispute', $3, $4)`,
        [grievanceId, actor.id, reason, clockAt.toISO()]
      );
    }

    values.push(grievanceId);
    await client.query(
      `UPDATE grievances SET ${updates.join(', ')} WHERE id = $${values.length}`,
      values
    );

    await client.query(
      `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
       VALUES ($1, $2, 'grievance', $3, $4, $5, $6, 'all')`,
      [
        actor.id,
        `grievance.${action}`,
        String(grievanceId),
        JSON.stringify({ status: grievance.status, version: grievance.version }),
        JSON.stringify({ status: check.toStatus, version: grievance.version + 1 }),
        clockAt.toISO()
      ]
    );

    const { rows: updatedRows } = await client.query(`${GRIEVANCE_SELECT} WHERE g.id = $1`, [
      grievanceId
    ]);
    await client.query('COMMIT');
    return serializeForActor(updatedRows[0], actor);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
