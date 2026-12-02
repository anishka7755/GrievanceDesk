export const GRIEVANCE_STATUSES = [
  'Submitted',
  'Acknowledged',
  'Under review',
  'Awaiting contractor',
  'Resolved',
  'Closed',
  'Reopened'
];

export const ACTION_OWNER = {
  acknowledge: 'current_officer',
  start_review: 'current_officer',
  ask: 'current_officer',
  resolve: 'current_officer',
  reply: 'contractor',
  accept: 'contractor',
  dispute: 'contractor'
};

export const TRANSITION_RULES = {
  Submitted: {
    acknowledge: 'Acknowledged'
  },
  Acknowledged: {
    start_review: 'Under review'
  },
  'Under review': {
    ask: 'Awaiting contractor',
    resolve: 'Resolved'
  },
  'Awaiting contractor': {
    reply: 'Under review'
  },
  Resolved: {
    accept: 'Closed',
    dispute: 'Reopened'
  },
  Reopened: {
    start_review: 'Under review'
  },
  Closed: {}
};

const ACTION_LABELS = {
  acknowledge: 'acknowledge',
  start_review: 'start review on',
  ask: 'request information on',
  reply: 'reply to',
  resolve: 'resolve',
  accept: 'accept',
  dispute: 'dispute'
};

/**
 * Return the assigned officer user ID for the grievance's current level.
 * @param {{ level: number, l1_id: number | null, l2_id: number, l3_id: number }} grievance
 * @returns {number | null}
 */
export function getCurrentOfficerId(grievance) {
  if (grievance.level === 1) return grievance.l1_id;
  if (grievance.level === 2) return grievance.l2_id;
  if (grievance.level === 3) return grievance.l3_id;
  return null;
}

/**
 * Validate whether an actor can perform an action on a grievance in its current status.
 * Enforces: other company -> 404, wrong role / non-current officer -> 403, wrong state -> 409.
 * @param {object} params
 * @param {{ status: string, level: number, company_id: number, l1_id: number | null, l2_id: number, l3_id: number }} params.grievance
 * @param {string} params.action
 * @param {{ id: number, role: string, companyId: number | null }} params.actor
 * @returns {{ ok: true, toStatus: string } | { ok: false, statusCode: number, error: string, reason: string }}
 */
export function validateTransition({ grievance, action, actor }) {
  if (actor.role === 'contractor' && grievance.company_id !== actor.companyId) {
    return {
      ok: false,
      statusCode: 404,
      error: 'not_found',
      reason: 'Grievance not found.'
    };
  }

  const requiredOwner = ACTION_OWNER[action];
  if (!requiredOwner) {
    return {
      ok: false,
      statusCode: 400,
      error: 'invalid_action',
      reason: `Unknown action: ${action}.`
    };
  }

  if (actor.role === 'admin') {
    return {
      ok: false,
      statusCode: 403,
      error: 'forbidden',
      reason: 'Admins cannot perform case actions.'
    };
  }

  if (requiredOwner === 'contractor' && actor.role !== 'contractor') {
    return {
      ok: false,
      statusCode: 403,
      error: 'forbidden',
      reason: 'Only the contractor company can perform this action.'
    };
  }

  if (requiredOwner === 'current_officer') {
    if (actor.role !== 'officer') {
      return {
        ok: false,
        statusCode: 403,
        error: 'forbidden',
        reason: 'Only the assigned current-level officer can perform this action.'
      };
    }
    const currentOfficerId = getCurrentOfficerId(grievance);
    if (actor.id !== currentOfficerId) {
      return {
        ok: false,
        statusCode: 403,
        error: 'forbidden',
        reason: 'Only the current-level assigned officer can act on this grievance.'
      };
    }
  }

  const allowedForStatus = TRANSITION_RULES[grievance.status] || {};
  const toStatus = allowedForStatus[action];
  if (!toStatus) {
    const label = ACTION_LABELS[action] || action;
    return {
      ok: false,
      statusCode: 409,
      error: 'invalid_state',
      reason: `Cannot ${label} a grievance in status "${grievance.status}".`
    };
  }

  return { ok: true, toStatus };
}
