export class ApiError extends Error {
  constructor(status, error, reason) {
    super(reason || 'Request failed.');
    this.name = 'ApiError';
    this.status = status;
    this.error = error || 'error';
    this.reason = reason || 'Request failed.';
  }
}

export async function apiFetch(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {})
  };

  const res = await fetch(path, {
    credentials: 'include',
    ...options,
    headers
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    throw new ApiError(
      res.status,
      data?.error || 'request_failed',
      data?.reason || `Request failed (${res.status}).`
    );
  }

  return data;
}

export function formatInr(amount) {
  if (amount == null || amount === '') return null;
  const num = Number(amount);
  if (!Number.isFinite(num)) return null;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2
  }).format(num);
}

function getIstYear(iso) {
  if (!iso) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric'
  }).formatToParts(new Date(iso));
  return parts.find((p) => p.type === 'year')?.value || null;
}

export function formatIstDateTime(iso, clockNowIso = null) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);

  const refYear = clockNowIso ? getIstYear(clockNowIso) : getIstYear(iso);
  const itemYear = getIstYear(iso);
  const includeYear = Boolean(refYear && itemYear && refYear !== itemYear);

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(includeYear ? { year: 'numeric' } : {}),
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  }).formatToParts(date);

  const get = (type) => parts.find((p) => p.type === type)?.value || '';
  const dayPart = `${get('weekday')} ${get('day')} ${get('month')}${includeYear ? ` ${get('year')}` : ''}`;
  const timePart = `${get('hour')}:${get('minute')} ${get('dayPeriod').toLowerCase()}`;
  return `${dayPart}, ${timePart}`;
}

export function formatIstDate(dateStr, clockNowIso = null) {
  if (!dateStr) return '—';
  const iso = dateStr.length === 10 ? `${dateStr}T12:00:00+05:30` : dateStr;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(dateStr);

  const refYear = clockNowIso ? getIstYear(clockNowIso) : getIstYear(iso);
  const itemYear = getIstYear(iso);
  const includeYear = Boolean(refYear && itemYear && refYear !== itemYear);

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(includeYear ? { year: 'numeric' } : {})
  }).formatToParts(date);

  const get = (type) => parts.find((p) => p.type === type)?.value || '';
  return `${get('weekday')} ${get('day')} ${get('month')}${includeYear ? ` ${get('year')}` : ''}`;
}
