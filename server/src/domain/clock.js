import { DateTime } from 'luxon';

export const IST_ZONE = 'Asia/Kolkata';

/**
 * Convert an ISO string, Luxon DateTime, or JS Date (e.g. from pg timestamptz) to an IST DateTime.
 * @param {string | DateTime | Date} input
 * @returns {DateTime}
 */
export function toIstDateTime(input) {
  let dt;
  if (DateTime.isDateTime(input)) {
    dt = input.setZone(IST_ZONE);
  } else if (typeof input === 'string') {
    dt = DateTime.fromISO(input, { zone: IST_ZONE }).setZone(IST_ZONE);
  } else if (input instanceof Date) {
    dt = DateTime.fromJSDate(input, { zone: IST_ZONE });
  } else {
    throw new TypeError('Unsupported timestamp input for toIstDateTime');
  }

  if (!dt.isValid) {
    throw new Error(`Invalid timestamp: ${dt.invalidExplanation || String(input)}`);
  }
  return dt;
}

/**
 * Format an IST DateTime or timestamp input as a YYYY-MM-DD calendar date string.
 * @param {string | DateTime | Date} input
 * @returns {string}
 */
export function toIstDateString(input) {
  return toIstDateTime(input).toISODate();
}

/**
 * Build a pure fixed clock for tests and deterministic domain calls.
 * @param {string | DateTime | Date} fixedTime
 * @returns {{ now: () => DateTime }}
 */
export function createFixedClock(fixedTime) {
  const fixed = toIstDateTime(fixedTime);
  return {
    now() {
      return fixed;
    }
  };
}
