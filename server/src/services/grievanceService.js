import { startDateForEvent } from '../domain/calendar.js';
import { toIstDateString, toIstDateTime } from '../domain/clock.js';
import {
  computeDisputeWindow,
  computeInitialDeadlines,
  computePausedExtension,
  computeReopenDeadline,
  computeTimeLeftSummary,
  explainDeadline,
  isOverdue
} from '../domain/sla.js';
import { ACTION_OWNER, getCurrentOfficerId, validateTransition } from '../domain/transitions.js';
import { determineInitialLevel } from '../domain/variant/index.js';
import { loadHolidayMap, loadHolidays, loadSlaPolicy, readClockNow } from './clockService.js';
import { AppError } from './errors.js';
import { escalateIfDue, findMissedDeadline } from './escalationService.js';
import { notifyStatusChange } from './notificationService.js';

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
    currentOfficerId: getCurrentOfficerId(row),
    currentOfficerName: row.current_officer_name ?? null
  };
}

function serializeForActor(row, actor) {
  return actor.role === 'contractor'
    ? serializeGrievanceForContractor(row)
    : serializeGrievanceForStaff(row);
}

const GRIEVANCE_SELECT = `
  SELECT g.*, p.code AS package_code, p.name AS package_name, c.name AS company_name,
         cu.name AS current_officer_name
  FROM grievances g
  JOIN packages p ON p.id = g.package_id
  JOIN companies c ON c.id = g.company_id
  LEFT JOIN users cu ON cu.id = CASE g.level
    WHEN 1 THEN g.l1_id
    WHEN 2 THEN g.l2_id
    ELSE g.l3_id
  END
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

    const duplicateReason =
      typeof input.duplicateReason === 'string' ? input.duplicateReason.trim() : '';
    if (input.confirmDuplicates && !duplicateReason) {
      throw new AppError(
        400,
        'invalid_input',
        'A reason is required to raise a grievance when similar grievances exist.'
      );
    }

    let linkedToId = null;
    if (input.linkedTo != null) {
      const { rows: linkedRows } = await client.query(
        'SELECT id, company_id FROM grievances WHERE id = $1',
        [input.linkedTo]
      );
      if (linkedRows.length === 0 || linkedRows[0].company_id !== actor.companyId) {
        throw new AppError(404, 'not_found', 'Linked grievance not found.');
      }
      linkedToId = linkedRows[0].id;
    }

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
         submitted_at, start_date, ack_due_at, original_due_at, current_due_at, linked_to
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7,
         $8, $9, 'Submitted', $10, $11, $12, $13,
         $14, $15, $16, $17, $18, $19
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
        dueAt.toISO(),
        linkedToId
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
          category: input.category,
          ...(linkedToId ? { linkedTo: linkedToId } : {}),
          ...(duplicateReason ? { duplicateReason } : {})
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

const ACTION_BUTTON_LABELS = {
  acknowledge: 'Acknowledge',
  start_review: 'Start review',
  ask: 'Ask contractor',
  resolve: 'Resolve with written reply',
  reply: 'Send reply',
  accept: 'Accept and close',
  dispute: 'Submit dispute'
};

function computeNextText(row, actorRole, timeSummary, clockAt) {
  switch (row.status) {
    case 'Submitted':
      return actorRole === 'contractor' ? 'Awaiting officer acknowledgement' : 'Acknowledge receipt';
    case 'Acknowledged':
      return actorRole === 'contractor' ? 'Awaiting officer review' : 'Start review';
    case 'Under review':
      return actorRole === 'contractor'
        ? 'Officer reviewing your grievance'
        : 'Resolve with written reply or ask contractor';
    case 'Awaiting contractor':
      return actorRole === 'contractor'
        ? 'Reply with requested details'
        : 'Waiting for contractor reply';
    case 'Resolved': {
      const windowOpen =
        row.dispute_until != null &&
        toIstDateTime(clockAt).toMillis() <= toIstDateTime(row.dispute_until).toMillis();
      if (!windowOpen) {
        return 'Dispute window closed';
      }
      return actorRole === 'contractor'
        ? 'Accept or dispute resolution'
        : 'Awaiting contractor acceptance';
    }
    case 'Reopened':
      return actorRole === 'contractor'
        ? 'Reopened — awaiting officer review'
        : 'Start review';
    case 'Closed':
      return 'Closed';
    default:
      return timeSummary.timeLeftText;
  }
}

function computeAllowedActions({ row, actor, clockAt }) {
  const actions = Object.keys(ACTION_OWNER);
  const missed = findMissedDeadline(row, clockAt).missed;
  const disputeWindowOpen =
    row.status === 'Resolved' &&
    row.dispute_until != null &&
    toIstDateTime(clockAt).toMillis() <= toIstDateTime(row.dispute_until).toMillis();

  return actions.map((action) => {
    const label = ACTION_BUTTON_LABELS[action] || action;
    if (ACTION_OWNER[action] === 'current_officer' && missed) {
      return {
        action,
        label,
        allowed: false,
        reason: 'The deadline for this grievance has passed and it is pending escalation.'
      };
    }
    const check = validateTransition({ grievance: row, action, actor });
    if (!check.ok) {
      return {
        action,
        label,
        allowed: false,
        reason: check.reason
      };
    }
    if ((action === 'accept' || action === 'dispute') && !disputeWindowOpen) {
      return {
        action,
        label,
        allowed: false,
        reason: 'The 10-working-day dispute window has closed.'
      };
    }
    return { action, label, allowed: true, reason: null };
  });
}

async function buildPausedIntervals(pool, grievanceId) {
  const { rows } = await pool.query(
    `SELECT action, new, clock_at
     FROM audit_log
     WHERE entity = 'grievance'
       AND entity_id = $1
       AND action IN ('grievance.ask', 'grievance.reply')
       AND id >= COALESCE(
         (SELECT MAX(id) FROM audit_log
          WHERE entity = 'grievance' AND entity_id = $1 AND action = 'grievance.create'),
         0
       )
     ORDER BY id ASC`,
    [String(grievanceId)]
  );

  const intervals = [];
  let openPause = null;
  for (const r of rows) {
    const data = r.new || {};
    if (r.action === 'grievance.ask') {
      openPause = {
        start: data.pauseStartDate || toIstDateString(r.clock_at),
        end: null,
        workingDays: 0
      };
    } else if (r.action === 'grievance.reply' && openPause) {
      openPause.end = data.replyStartDate || toIstDateString(r.clock_at);
      openPause.workingDays = Number(data.pausedWorkingDays || 0);
      intervals.push(openPause);
      openPause = null;
    }
  }
  if (openPause) {
    intervals.push(openPause);
  }
  return intervals;
}

function computeStaffActability(row, actor, clockAt) {
  if (actor.role === 'contractor') {
    return {};
  }
  if (row.status === 'Closed') {
    return { canAct: false, cantActReason: 'This grievance is closed.' };
  }
  if (row.status === 'Resolved') {
    return { canAct: false, cantActReason: 'Awaiting contractor acceptance or dispute.' };
  }
  if (row.status === 'Awaiting contractor') {
    return { canAct: false, cantActReason: 'Awaiting contractor reply.' };
  }
  if (findMissedDeadline(row, clockAt).missed) {
    return {
      canAct: false,
      cantActReason: 'Deadline passed; pending escalation.'
    };
  }
  if (getCurrentOfficerId(row) !== actor.id) {
    const holder = row.current_officer_name
      ? `${row.current_officer_name} (Level ${row.level})`
      : `Level ${row.level} officer`;
    return { canAct: false, cantActReason: `Moved to ${holder}.` };
  }
  return { canAct: true, cantActReason: null };
}

function enrichRowSummary(row, actor, clockAt, holidays) {
  const base = serializeForActor(row, actor);
  const timeSummary = computeTimeLeftSummary({
    now: clockAt,
    dueAt: row.current_due_at,
    pausedAt: row.paused_at,
    status: row.status,
    disputeUntil: row.dispute_until,
    holidays
  });

  return {
    ...base,
    ...computeStaffActability(row, actor, clockAt),
    isOverdue: timeSummary.isOverdue,
    isPaused: row.paused_at != null,
    workingDaysLeft: timeSummary.workingDaysLeft,
    timeLeftText: timeSummary.timeLeftText,
    nextText: computeNextText(row, actor.role, timeSummary, clockAt)
  };
}

/**
 * List grievances visible to the signed-in actor with optional search, filters, tabs, and pagination.
 * @param {import('pg').Pool} pool
 * @param {{ actor: { id: number, role: string, companyId: number | null }, filters?: object }} params
 */
export async function listGrievances(pool, { actor, filters = {} }) {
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

  const [{ rows }, clockAt, holidays] = await Promise.all([
    pool.query(`${GRIEVANCE_SELECT} ${whereClause} ORDER BY g.id DESC`, params),
    readClockNow(pool),
    loadHolidays(pool)
  ]);

  const enriched = rows.map((row) => enrichRowSummary(row, actor, clockAt, holidays));

  const tabCounts = {
    all: enriched.length,
    needs_reply: enriched.filter((g) => g.status === 'Awaiting contractor').length,
    confirm_resolution: enriched.filter((g) => g.status === 'Resolved').length,
    in_progress: enriched.filter((g) =>
      ['Submitted', 'Acknowledged', 'Under review', 'Reopened'].includes(g.status)
    ).length,
    closed: enriched.filter((g) => g.status === 'Closed').length,
    overdue: enriched.filter((g) => g.status !== 'Closed' && g.status !== 'Resolved' && g.isOverdue).length,
    due_today: enriched.filter(
      (g) => g.status !== 'Closed' && g.status !== 'Resolved' && !g.isOverdue && !g.isPaused && g.workingDaysLeft === 0
    ).length,
    due_soon: enriched.filter(
      (g) =>
        g.status !== 'Closed' &&
        g.status !== 'Resolved' &&
        !g.isOverdue &&
        !g.isPaused &&
        g.workingDaysLeft != null &&
        g.workingDaysLeft >= 1 &&
        g.workingDaysLeft <= 3
    ).length,
    awaiting: enriched.filter((g) => g.status === 'Awaiting contractor').length
  };

  let filtered = enriched;

  const q = typeof filters.q === 'string' ? filters.q.trim().toLowerCase() : '';
  if (q) {
    filtered = filtered.filter((g) =>
      [g.number, g.subject, g.description, g.reference, g.packageCode, g.packageName, g.companyName]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q))
    );
  }

  if (filters.status) {
    filtered = filtered.filter((g) => g.status === filters.status);
  }
  if (filters.level) {
    const lvl = Number(filters.level);
    if (Number.isInteger(lvl)) {
      filtered = filtered.filter((g) => g.level === lvl);
    }
  }
  if (filters.category) {
    filtered = filtered.filter((g) => g.category === filters.category);
  }
  if (filters.packageId) {
    const pkgId = Number(filters.packageId);
    if (Number.isInteger(pkgId)) {
      filtered = filtered.filter((g) => g.packageId === pkgId);
    }
  }

  if (filters.tab && filters.tab !== 'all') {
    switch (filters.tab) {
      case 'needs_reply':
      case 'awaiting':
        filtered = filtered.filter((g) => g.status === 'Awaiting contractor');
        break;
      case 'confirm_resolution':
        filtered = filtered.filter((g) => g.status === 'Resolved');
        break;
      case 'in_progress':
        filtered = filtered.filter((g) =>
          ['Submitted', 'Acknowledged', 'Under review', 'Reopened'].includes(g.status)
        );
        break;
      case 'closed':
        filtered = filtered.filter((g) => g.status === 'Closed');
        break;
      case 'overdue':
        filtered = filtered.filter((g) => g.status !== 'Closed' && g.status !== 'Resolved' && g.isOverdue);
        break;
      case 'due-today':
      case 'due_today':
        filtered = filtered.filter(
          (g) => g.status !== 'Closed' && g.status !== 'Resolved' && !g.isOverdue && !g.isPaused && g.workingDaysLeft === 0
        );
        break;
      case 'due-soon':
      case 'due_soon':
        filtered = filtered.filter(
          (g) =>
            g.status !== 'Closed' &&
            g.status !== 'Resolved' &&
            !g.isOverdue &&
            !g.isPaused &&
            g.workingDaysLeft != null &&
            g.workingDaysLeft >= 1 &&
            g.workingDaysLeft <= 3
        );
        break;
      default:
        break;
    }
  }

  const page = Math.max(1, Number(filters.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(filters.pageSize) || 20));
  const totalCount = filtered.length;
  const start = (page - 1) * pageSize;
  const grievances = filtered.slice(start, start + pageSize);

  return {
    grievances,
    totalCount,
    page,
    pageSize,
    tabCounts
  };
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

  const [clockAt, holidays, holidayNames, pausedIntervals] = await Promise.all([
    readClockNow(pool),
    loadHolidays(pool),
    loadHolidayMap(pool),
    buildPausedIntervals(pool, grievanceId)
  ]);

  let linkedGrievance = null;
  if (row.linked_to) {
    const { rows: linkedRows } = await pool.query(
      'SELECT id, number, subject, status, company_id FROM grievances WHERE id = $1',
      [row.linked_to]
    );
    if (
      linkedRows.length > 0 &&
      (actor.role !== 'contractor' || linkedRows[0].company_id === actor.companyId)
    ) {
      linkedGrievance = {
        id: linkedRows[0].id,
        number: linkedRows[0].number,
        subject: linkedRows[0].subject,
        status: linkedRows[0].status
      };
    }
  }

  const enriched = enrichRowSummary(row, actor, clockAt, holidays);
  const disputeWindowOpen =
    row.status === 'Resolved' &&
    row.dispute_until != null &&
    toIstDateTime(clockAt).toMillis() <= toIstDateTime(row.dispute_until).toMillis();

  return {
    ...enriched,
    disputeWindowOpen,
    allowedActions: computeAllowedActions({ row, actor, clockAt }),
    deadlineExplain: explainDeadline({
      startDate: row.start_date,
      dueAt: row.current_due_at,
      holidays,
      holidayNames,
      paused: pausedIntervals
    }),
    linkedGrievance
  };
}

/**
 * Execute a status transition on a grievance inside a single transaction.
 * @param {import('pg').Pool} pool
 * @param {{ actor: object, grievanceId: number, action: string, payload?: object }} params
 */
export async function transitionGrievance(pool, { actor, grievanceId, action, payload = {} }) {
  const escResult = await escalateIfDue(pool, grievanceId);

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

    const clockAt = await readClockNow(client);
    if ((escResult.escalated && actor.role === 'officer') || findMissedDeadline(grievance, clockAt).missed) {
      throw new AppError(
        409,
        'overdue_escalated',
        'The deadline for this grievance has passed and it has been escalated.'
      );
    }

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

    const holidays = await loadHolidays(client);
    const updates = ['status = $1', 'version = version + 1'];
    const values = [check.toStatus];
    const auditExtra = {};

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
      const pauseStartDate = startDateForEvent(clockAt, holidays);
      pushParam('paused_at', clockAt.toISO());
      pushParam('pause_start_date', pauseStartDate);
      auditExtra.pauseStartDate = pauseStartDate;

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
      const { pausedWorkingDays, newDueAt } = computePausedExtension({
        currentDueAt: grievance.current_due_at,
        pauseStartDate: grievance.pause_start_date,
        replyAt: clockAt,
        holidays
      });
      pushParam('current_due_at', newDueAt.toISO());
      pushParam('paused_at', null);
      pushParam('pause_start_date', null);
      auditExtra.pausedWorkingDays = pausedWorkingDays;
      auditExtra.currentDueAt = newDueAt.toISO();

      await client.query(
        `UPDATE assignments
         SET due_at = $1
         WHERE grievance_id = $2 AND cycle = $3 AND level = $4 AND ended_at IS NULL`,
        [newDueAt.toISO(), grievanceId, grievance.cycle, grievance.level]
      );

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
      const disputeUntil = computeDisputeWindow({ resolvedAt: clockAt, holidays });
      pushParam('resolved_at', clockAt.toISO());
      pushParam('resolution_text', resolutionText);
      pushParam('dispute_until', disputeUntil.toISO());
      auditExtra.disputeUntil = disputeUntil.toISO();

      const outcome = grievance.breached_at ? 'missed' : 'met';
      await client.query(
        `UPDATE assignments
         SET ended_at = $1, outcome = $2
         WHERE grievance_id = $3 AND cycle = $4 AND level = $5 AND ended_at IS NULL`,
        [clockAt.toISO(), outcome, grievanceId, grievance.cycle, grievance.level]
      );
    } else if (action === 'accept') {
      pushParam('closed_at', clockAt.toISO());
    } else if (action === 'dispute') {
      const reason = typeof payload.reason === 'string' ? payload.reason.trim() : '';
      if (!reason) {
        throw new AppError(400, 'invalid_input', 'A dispute reason is required.');
      }
      if (grievance.dispute_until && isOverdue(clockAt, grievance.dispute_until)) {
        throw new AppError(
          409,
          'dispute_window_expired',
          'The dispute window has closed.'
        );
      }

      const policyByLevel = await loadSlaPolicy(client);
      const { dueAt } = computeReopenDeadline({
        disputedAt: clockAt,
        level: grievance.level,
        policyByLevel,
        holidays
      });
      const nextCycle = grievance.cycle + 1;
      const officerId = getCurrentOfficerId(grievance);

      updates.push('cycle = cycle + 1', 'reopen_count = reopen_count + 1');
      pushParam('original_due_at', dueAt.toISO());
      pushParam('current_due_at', dueAt.toISO());
      pushParam('resolved_at', null);
      pushParam('resolution_text', null);
      pushParam('dispute_until', null);
      pushParam('paused_at', null);
      pushParam('pause_start_date', null);
      pushParam('breached_at', null);
      auditExtra.cycle = nextCycle;
      auditExtra.currentDueAt = dueAt.toISO();

      await client.query(
        `INSERT INTO assignments (
           grievance_id, cycle, level, officer_id, started_at, due_at, original_due_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [grievanceId, nextCycle, grievance.level, officerId, clockAt.toISO(), dueAt.toISO(), dueAt.toISO()]
      );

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
        JSON.stringify({ status: check.toStatus, version: grievance.version + 1, ...auditExtra }),
        clockAt.toISO()
      ]
    );

    const { rows: updatedRows } = await client.query(`${GRIEVANCE_SELECT} WHERE g.id = $1`, [
      grievanceId
    ]);
    const updatedRow = updatedRows[0];

    await notifyStatusChange(client, {
      grievance: updatedRow,
      actorId: actor.id,
      event: `grievance.${action}`,
      title: `Grievance ${updatedRow.number}: ${updatedRow.status}`,
      body: `Grievance ${updatedRow.number} (${updatedRow.subject}) moved from ${grievance.status} to ${updatedRow.status}.`,
      createdAt: clockAt.toISO()
    });

    await client.query('COMMIT');
    return serializeForActor(updatedRow, actor);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Auto-close Resolved grievances whose dispute window has expired (clockAt > dispute_until).
 * Uses FOR UPDATE SKIP LOCKED so concurrent workers do not double-close.
 * @param {import('pg').Pool} pool
 * @returns {Promise<number>} Number of grievances closed.
 */
export async function autoCloseExpiredResolved(pool) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const clockAt = await readClockNow(client);

    const { rows } = await client.query(
      `SELECT id, number, subject, company_id, level, l1_id, l2_id, l3_id,
              status, version, dispute_until
       FROM grievances
       WHERE status = 'Resolved'
         AND dispute_until IS NOT NULL
         AND dispute_until < $1::timestamptz
       FOR UPDATE SKIP LOCKED`,
      [clockAt.toISO()]
    );

    let closedCount = 0;
    for (const row of rows) {
      if (!isOverdue(clockAt, row.dispute_until)) {
        continue;
      }

      await client.query(
        `UPDATE grievances
         SET status = 'Closed',
             closed_at = $1,
             version = version + 1
         WHERE id = $2`,
        [clockAt.toISO(), row.id]
      );

      await client.query(
        `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
         VALUES (NULL, 'grievance.auto_close', 'grievance', $1, $2, $3, $4, 'all')`,
        [
          String(row.id),
          JSON.stringify({ status: row.status, version: row.version }),
          JSON.stringify({ status: 'Closed', version: row.version + 1, closedAt: clockAt.toISO() }),
          clockAt.toISO()
        ]
      );

      await notifyStatusChange(client, {
        grievance: row,
        actorId: null,
        event: 'grievance.auto_close',
        title: `Grievance ${row.number}: Closed`,
        body: `Grievance ${row.number} (${row.subject}) auto-closed after the 10-working-day dispute window ended.`,
        createdAt: clockAt.toISO()
      });

      closedCount += 1;
    }

    await client.query('COMMIT');
    return closedCount;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Find potential duplicate grievances for the same company, package, and category
 * within the last 30 calendar days using pg_trgm similarity >= 0.4.
 * @param {import('pg').Pool} pool
 * @param {{ actor: { id: number, role: string, companyId: number | null }, input: { packageId: number, category: string, subject: string } }} params
 */
export async function checkDuplicates(pool, { actor, input }) {
  if (actor.role !== 'contractor' || !actor.companyId) {
    throw new AppError(403, 'forbidden', 'Only contractors can check for duplicates.');
  }

  const clockAt = await readClockNow(pool);
  const clockDate = clockAt.setZone('Asia/Kolkata').toISODate();
  const subject = input.subject.trim();

  const { rows } = await pool.query(
    `SELECT id, number, subject, status, level, submitted_at,
            similarity(subject, $1) AS sim
     FROM grievances
     WHERE company_id = $2
       AND package_id = $3
       AND category = $4
       AND (submitted_at AT TIME ZONE 'Asia/Kolkata')::date >= ($5::date - 30)
       AND similarity(subject, $1) >= 0.4
     ORDER BY sim DESC, id DESC
     LIMIT 10`,
    [subject, actor.companyId, input.packageId, input.category, clockDate]
  );

  return rows.map((row) => ({
    id: row.id,
    number: row.number,
    subject: row.subject,
    status: row.status,
    level: row.level,
    submittedAt: row.submitted_at,
    similarity: Number(row.sim)
  }));
}

/**
 * Add a link note to an existing own-company grievance instead of raising a duplicate.
 * @param {import('pg').Pool} pool
 * @param {{ actor: { id: number, role: string, companyId: number | null }, grievanceId: number, body: string }} params
 */
export async function linkDuplicateNote(pool, { actor, grievanceId, body }) {
  if (actor.role !== 'contractor' || !actor.companyId) {
    throw new AppError(403, 'forbidden', 'Only contractors can link a note to a grievance.');
  }

  const text = typeof body === 'string' ? body.trim() : '';
  if (!text) {
    throw new AppError(400, 'invalid_input', 'A note body is required.');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: grvRows } = await client.query(
      'SELECT id, company_id FROM grievances WHERE id = $1 FOR UPDATE',
      [grievanceId]
    );
    if (grvRows.length === 0 || grvRows[0].company_id !== actor.companyId) {
      throw new AppError(404, 'not_found', 'Grievance not found.');
    }

    const clockAt = await readClockNow(client);
    const { rows: msgRows } = await client.query(
      `INSERT INTO messages (grievance_id, author_id, kind, body, created_at)
       VALUES ($1, $2, 'link_note', $3, $4)
       RETURNING id, grievance_id, author_id, kind, body, created_at`,
      [grievanceId, actor.id, text, clockAt.toISO()]
    );
    const msg = msgRows[0];

    await client.query(
      `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
       VALUES ($1, 'grievance.link_note', 'grievance', $2, NULL, $3, $4, 'all')`,
      [
        actor.id,
        String(grievanceId),
        JSON.stringify({ messageId: msg.id, kind: 'link_note' }),
        clockAt.toISO()
      ]
    );

    await client.query('COMMIT');
    return {
      id: msg.id,
      grievanceId: msg.grievance_id,
      authorId: msg.author_id,
      kind: msg.kind,
      body: msg.body,
      createdAt: msg.created_at
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
