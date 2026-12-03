import {
  addWorkingDays,
  countWorkingDaysBetween,
  endOfOfficeDay,
  explainWorkingDays,
  startDateForEvent
} from './calendar.js';
import { toIstDateString, toIstDateTime } from './clock.js';

const DEFAULT_DISPUTE_WINDOW_DAYS = 10;

/**
 * Look up the SLA policy entry for a level.
 * @param {Record<number, { level: number, ackDays: number | null, resolveDays: number }>} policyByLevel
 * @param {number} level
 */
function getLevelPolicy(policyByLevel, level) {
  const entry = policyByLevel?.[level];
  if (!entry) {
    throw new Error(`Missing SLA policy for level ${level}`);
  }
  return entry;
}

/**
 * Compute initial startDate, ackDueAt (L1 only), and dueAt for a newly submitted grievance.
 * @param {object} params
 * @param {string | import('luxon').DateTime | Date} params.submittedAt
 * @param {number} params.level
 * @param {Record<number, { level: number, ackDays: number | null, resolveDays: number }>} params.policyByLevel
 * @param {Set<string>} [params.holidays]
 * @returns {{ startDate: string, ackDueAt: import('luxon').DateTime | null, dueAt: import('luxon').DateTime }}
 */
export function computeInitialDeadlines({ submittedAt, level, policyByLevel, holidays = new Set() }) {
  const policy = getLevelPolicy(policyByLevel, level);
  const startDate = startDateForEvent(submittedAt, holidays);
  const ackDueAt = policy.ackDays == null
    ? null
    : endOfOfficeDay(addWorkingDays(startDate, policy.ackDays, holidays));
  const dueAt = endOfOfficeDay(addWorkingDays(startDate, policy.resolveDays, holidays));

  return { startDate, ackDueAt, dueAt };
}

/**
 * Compute resolve deadline for a level starting from an event timestamp.
 * @param {object} params
 * @param {string | import('luxon').DateTime | Date} params.eventAt
 * @param {number} params.level
 * @param {Record<number, { level: number, ackDays: number | null, resolveDays: number }>} params.policyByLevel
 * @param {Set<string>} [params.holidays]
 * @returns {{ startDate: string, dueAt: import('luxon').DateTime }}
 */
function computeLevelDeadline({ eventAt, level, policyByLevel, holidays = new Set() }) {
  const policy = getLevelPolicy(policyByLevel, level);
  const startDate = startDateForEvent(eventAt, holidays);
  const dueAt = endOfOfficeDay(addWorkingDays(startDate, policy.resolveDays, holidays));
  return { startDate, dueAt };
}

/**
 * Compute new dueAt when escalating to toLevel from escalation timestamp.
 * @param {object} params
 * @param {string | import('luxon').DateTime | Date} params.escalatedAt
 * @param {number} params.toLevel
 * @param {Record<number, { level: number, ackDays: number | null, resolveDays: number }>} params.policyByLevel
 * @param {Set<string>} [params.holidays]
 * @returns {{ startDate: string, dueAt: import('luxon').DateTime }}
 */
export function computeEscalationDeadline({ escalatedAt, toLevel, policyByLevel, holidays = new Set() }) {
  return computeLevelDeadline({ eventAt: escalatedAt, level: toLevel, policyByLevel, holidays });
}

/**
 * Compute new dueAt when a contractor disputes a resolution and reopens at the same level.
 * @param {object} params
 * @param {string | import('luxon').DateTime | Date} params.disputedAt
 * @param {number} params.level
 * @param {Record<number, { level: number, ackDays: number | null, resolveDays: number }>} params.policyByLevel
 * @param {Set<string>} [params.holidays]
 * @returns {{ startDate: string, dueAt: import('luxon').DateTime }}
 */
export function computeReopenDeadline({ disputedAt, level, policyByLevel, holidays = new Set() }) {
  return computeLevelDeadline({ eventAt: disputedAt, level, policyByLevel, holidays });
}

/**
 * Shift currentDueAt forward by k paused working days when contractor replies.
 * k = working days d with pauseStartDate < d <= S(replyAt).
 * @param {object} params
 * @param {string | import('luxon').DateTime | Date} params.currentDueAt
 * @param {string} params.pauseStartDate
 * @param {string | import('luxon').DateTime | Date} params.replyAt
 * @param {Set<string>} [params.holidays]
 * @returns {{ pausedWorkingDays: number, replyStartDate: string, newDueAt: import('luxon').DateTime }}
 */
export function computePausedExtension({ currentDueAt, pauseStartDate, replyAt, holidays = new Set() }) {
  const replyStartDate = startDateForEvent(replyAt, holidays);
  const pausedWorkingDays = countWorkingDaysBetween(pauseStartDate, replyStartDate, holidays);
  const currentDueDate = toIstDateString(currentDueAt);
  const newDueAt = endOfOfficeDay(addWorkingDays(currentDueDate, pausedWorkingDays, holidays));

  return { pausedWorkingDays, replyStartDate, newDueAt };
}

/**
 * Compute dispute_until deadline: 18:00:00 IST on the Nth working day after S(resolvedAt).
 * @param {object} params
 * @param {string | import('luxon').DateTime | Date} params.resolvedAt
 * @param {Set<string>} [params.holidays]
 * @param {number} [params.windowDays]
 * @returns {import('luxon').DateTime}
 */
export function computeDisputeWindow({
  resolvedAt,
  holidays = new Set(),
  windowDays = DEFAULT_DISPUTE_WINDOW_DAYS
}) {
  const startDate = startDateForEvent(resolvedAt, holidays);
  return endOfOfficeDay(addWorkingDays(startDate, windowDays, holidays));
}

/**
 * Return true strictly when now > dueAt (exact deadline second is not overdue).
 * @param {string | import('luxon').DateTime | Date} now
 * @param {string | import('luxon').DateTime | Date} dueAt
 * @returns {boolean}
 */
export function isOverdue(now, dueAt) {
  return toIstDateTime(now).toMillis() > toIstDateTime(dueAt).toMillis();
}

/**
 * Build a deadline explanation object for the "Why this deadline?" panel.
 * @param {object} params
 * @param {string} params.startDate
 * @param {string | import('luxon').DateTime | Date} params.dueAt
 * @param {Set<string>} [params.holidays]
 * @param {Map<string, string>} [params.holidayNames]
 * @param {Array<{ start: string, end: string | null, workingDays: number }>} [params.paused]
 */
export function explainDeadline({
  startDate,
  dueAt,
  holidays = new Set(),
  holidayNames = new Map(),
  paused = []
}) {
  const endDate = toIstDateString(dueAt);
  const { startDay, counted, skipped } = explainWorkingDays({
    startDate,
    endDate,
    holidays,
    holidayNames
  });
  return { startDay, counted, skipped, paused };
}

/**
 * Compute human-readable deadline status text from the injected clock.
 * @param {object} params
 * @param {string | import('luxon').DateTime | Date} params.now
 * @param {string | import('luxon').DateTime | Date} params.dueAt
 * @param {string | null} [params.pausedAt]
 * @param {string} params.status
 * @param {string | import('luxon').DateTime | Date | null} [params.disputeUntil]
 * @param {Set<string>} [params.holidays]
 * @returns {{ isOverdue: boolean, workingDaysLeft: number | null, timeLeftText: string }}
 */
export function computeTimeLeftSummary({
  now,
  dueAt,
  pausedAt = null,
  status,
  disputeUntil = null,
  holidays = new Set()
}) {
  if (status === 'Closed') {
    return { isOverdue: false, workingDaysLeft: null, timeLeftText: 'Closed' };
  }

  const nowDt = toIstDateTime(now);
  const nowDate = nowDt.toISODate();

  if (status === 'Resolved') {
    if (!disputeUntil) {
      return { isOverdue: false, workingDaysLeft: null, timeLeftText: 'Resolved' };
    }
    const windowDt = toIstDateTime(disputeUntil);
    if (nowDt.toMillis() > windowDt.toMillis()) {
      return { isOverdue: false, workingDaysLeft: 0, timeLeftText: 'Dispute window closed' };
    }
    const windowDate = windowDt.toISODate();
    if (nowDate === windowDate) {
      return { isOverdue: false, workingDaysLeft: 0, timeLeftText: 'Window closes today, 6:00 pm' };
    }
    const days = countWorkingDaysBetween(nowDate, windowDate, holidays);
    return {
      isOverdue: false,
      workingDaysLeft: days,
      timeLeftText: `${days} working ${days === 1 ? 'day' : 'days'} left to accept or dispute`
    };
  }

  if (pausedAt) {
    return { isOverdue: false, workingDaysLeft: null, timeLeftText: 'Clock paused' };
  }

  const dueDt = toIstDateTime(dueAt);
  if (nowDt.toMillis() > dueDt.toMillis()) {
    const dueDate = dueDt.toISODate();
    const overdueDays = countWorkingDaysBetween(dueDate, nowDate, holidays);
    return {
      isOverdue: true,
      workingDaysLeft: -overdueDays,
      timeLeftText: overdueDays > 0
        ? `Overdue by ${overdueDays} working ${overdueDays === 1 ? 'day' : 'days'}`
        : 'Overdue'
    };
  }

  const dueDate = dueDt.toISODate();
  if (nowDate === dueDate) {
    return { isOverdue: false, workingDaysLeft: 0, timeLeftText: 'Due today, 6:00 pm' };
  }

  const days = countWorkingDaysBetween(nowDate, dueDate, holidays);
  return {
    isOverdue: false,
    workingDaysLeft: days,
    timeLeftText: `${days} working ${days === 1 ? 'day' : 'days'} left`
  };
}
