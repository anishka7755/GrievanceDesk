import { DateTime } from 'luxon';
import { IST_ZONE, toIstDateTime } from './clock.js';

const OFFICE_END_HOUR = 18;

/**
 * Parse a YYYY-MM-DD calendar date into an IST midnight DateTime.
 * @param {string} dateStr
 * @returns {DateTime}
 */
function parseIstDate(dateStr) {
  const dt = DateTime.fromISO(dateStr, { zone: IST_ZONE }).startOf('day');
  if (!dt.isValid) {
    throw new Error(`Invalid YYYY-MM-DD date: ${dateStr}`);
  }
  return dt;
}

/**
 * Check whether a YYYY-MM-DD date is a working day in IST.
 * Skips Sundays, 2nd and 4th Saturdays of the month, and dates in holidays.
 * @param {string} dateStr
 * @param {Set<string>} [holidays]
 * @returns {boolean}
 */
export function isWorkingDay(dateStr, holidays = new Set()) {
  const dt = parseIstDate(dateStr);
  if (dt.weekday === 7) {
    return false;
  }
  if (dt.weekday === 6) {
    const saturdayIndex = Math.floor((dt.day - 1) / 7) + 1;
    if (saturdayIndex === 2 || saturdayIndex === 4) {
      return false;
    }
  }
  return !holidays.has(dateStr);
}

/**
 * Return the first working day strictly after dateStr.
 * @param {string} dateStr
 * @param {Set<string>} [holidays]
 * @returns {string}
 */
export function nextWorkingDay(dateStr, holidays = new Set()) {
  let cursor = parseIstDate(dateStr).plus({ days: 1 });
  while (!isWorkingDay(cursor.toISODate(), holidays)) {
    cursor = cursor.plus({ days: 1 });
  }
  return cursor.toISODate();
}

/**
 * Compute start date S (day 0) for an event at timestamp t.
 * If t's IST date is a working day and t <= 18:00:00, returns that date; otherwise next working day.
 * @param {string | DateTime | Date} timestamp
 * @param {Set<string>} [holidays]
 * @returns {string}
 */
export function startDateForEvent(timestamp, holidays = new Set()) {
  const dt = toIstDateTime(timestamp);
  const dateStr = dt.toISODate();
  const cutoff = dt.set({ hour: OFFICE_END_HOUR, minute: 0, second: 0, millisecond: 0 });
  if (isWorkingDay(dateStr, holidays) && dt.toMillis() <= cutoff.toMillis()) {
    return dateStr;
  }
  return nextWorkingDay(dateStr, holidays);
}

/**
 * Return the Nth working day strictly after startDateStr (day 0 not counted).
 * When n === 0, returns startDateStr unchanged.
 * @param {string} startDateStr
 * @param {number} n
 * @param {Set<string>} [holidays]
 * @returns {string}
 */
export function addWorkingDays(startDateStr, n, holidays = new Set()) {
  if (!Number.isInteger(n) || n < 0) {
    throw new RangeError(`Working day count must be a non-negative integer, got ${n}`);
  }
  let current = parseIstDate(startDateStr).toISODate();
  for (let i = 0; i < n; i += 1) {
    current = nextWorkingDay(current, holidays);
  }
  return current;
}

/**
 * Return 18:00:00 IST on the given YYYY-MM-DD date.
 * @param {string} dateStr
 * @returns {DateTime}
 */
export function endOfOfficeDay(dateStr) {
  return parseIstDate(dateStr).set({
    hour: OFFICE_END_HOUR,
    minute: 0,
    second: 0,
    millisecond: 0
  });
}

/**
 * Count working days d with startExclusiveStr < d <= endInclusiveStr.
 * Returns 0 if endInclusiveStr <= startExclusiveStr.
 * @param {string} startExclusiveStr
 * @param {string} endInclusiveStr
 * @param {Set<string>} [holidays]
 * @returns {number}
 */
export function countWorkingDaysBetween(startExclusiveStr, endInclusiveStr, holidays = new Set()) {
  const start = parseIstDate(startExclusiveStr);
  const end = parseIstDate(endInclusiveStr);
  if (end.toMillis() <= start.toMillis()) {
    return 0;
  }

  let count = 0;
  let cursor = start.plus({ days: 1 });
  while (cursor.toMillis() <= end.toMillis()) {
    if (isWorkingDay(cursor.toISODate(), holidays)) {
      count += 1;
    }
    cursor = cursor.plus({ days: 1 });
  }
  return count;
}

/**
 * Explain which calendar days between startDate and endDate were counted vs skipped.
 * @param {object} params
 * @param {string} params.startDate
 * @param {string} params.endDate
 * @param {Set<string>} [params.holidays]
 * @param {Map<string, string>} [params.holidayNames]
 * @returns {{ startDay: string, counted: string[], skipped: Array<{ date: string, reason: string }> }}
 */
export function explainWorkingDays({
  startDate,
  endDate,
  holidays = new Set(),
  holidayNames = new Map()
}) {
  const start = parseIstDate(startDate);
  const end = parseIstDate(endDate);
  const counted = [];
  const skipped = [];

  if (end.toMillis() <= start.toMillis()) {
    return { startDay: startDate, counted, skipped };
  }

  let cursor = start.plus({ days: 1 });
  while (cursor.toMillis() <= end.toMillis()) {
    const dateStr = cursor.toISODate();
    if (isWorkingDay(dateStr, holidays)) {
      counted.push(dateStr);
    } else if (holidays.has(dateStr)) {
      skipped.push({ date: dateStr, reason: holidayNames.get(dateStr) || 'Public holiday' });
    } else if (cursor.weekday === 7) {
      skipped.push({ date: dateStr, reason: 'Sunday' });
    } else if (cursor.weekday === 6) {
      const satIndex = Math.floor((cursor.day - 1) / 7) + 1;
      skipped.push({ date: dateStr, reason: satIndex === 2 ? '2nd Saturday' : '4th Saturday' });
    }
    cursor = cursor.plus({ days: 1 });
  }

  return { startDay: startDate, counted, skipped };
}
