import { getSessionUser } from '../services/authService.js';
import { AppError } from '../services/errors.js';

export const SESSION_COOKIE_NAME = 'gd_session';

/**
 * Parse a Cookie header string into a key-value map.
 * @param {string | undefined} header
 * @returns {Record<string, string>}
 */
export function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;

  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      cookies[key] = decodeURIComponent(val);
    }
  }
  return cookies;
}

/**
 * Attach req.user and req.sessionId from the session cookie if present and valid.
 * @param {import('pg').Pool} pool
 */
export function attachUser(pool) {
  return async (req, _res, next) => {
    try {
      const cookies = parseCookies(req.headers.cookie);
      const sessionId = cookies[SESSION_COOKIE_NAME] || null;
      req.sessionId = sessionId;
      req.user = sessionId ? await getSessionUser(pool, sessionId) : null;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Require an authenticated session.
 */
export function requireAuth(req, _res, next) {
  if (!req.user) {
    if (req.sessionId) {
      return next(new AppError(401, 'session_expired', 'Your session has expired. Please sign in again.'));
    }
    return next(new AppError(401, 'unauthorized', 'Authentication required.'));
  }
  return next();
}

/**
 * Require the authenticated user to have one of the allowed roles.
 * @param {...string} roles
 */
export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) {
      if (req.sessionId) {
        return next(new AppError(401, 'session_expired', 'Your session has expired. Please sign in again.'));
      }
      return next(new AppError(401, 'unauthorized', 'Authentication required.'));
    }
    if (!roles.includes(req.user.role)) {
      return next(
        new AppError(403, 'forbidden', 'You do not have permission to perform this action.')
      );
    }
    return next();
  };
}

/**
 * Reject cross-origin state-changing requests when Origin or Referer is supplied.
 */
export function requireSameOrigin(req, _res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }

  const host = req.get('host');
  const origin = req.get('origin');
  const referer = req.get('referer');

  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) {
        return next(new AppError(403, 'forbidden', 'Cross-origin write request rejected.'));
      }
    } catch {
      return next(new AppError(403, 'forbidden', 'Invalid Origin header.'));
    }
  } else if (referer) {
    try {
      const refererHost = new URL(referer).host;
      if (refererHost !== host) {
        return next(new AppError(403, 'forbidden', 'Cross-origin write request rejected.'));
      }
    } catch {
      return next(new AppError(403, 'forbidden', 'Invalid Referer header.'));
    }
  }

  return next();
}

/**
 * Create an in-memory login rate limiter keyed by client IP.
 * @param {{ maxAttempts?: number, windowMs?: number }} [options]
 */
export function createLoginRateLimiter({ maxAttempts = 10, windowMs = 60_000 } = {}) {
  const buckets = new Map();

  const middleware = (req, _res, next) => {
    const key = req.ip || 'unknown';
    const now = performance.now();
    const entry = buckets.get(key);

    if (!entry || now - entry.windowStart >= windowMs) {
      buckets.set(key, { count: 1, windowStart: now });
      return next();
    }

    entry.count += 1;
    if (entry.count > maxAttempts) {
      return next(
        new AppError(429, 'rate_limited', 'Too many login attempts. Please try again later.')
      );
    }
    return next();
  };

  middleware.reset = () => buckets.clear();
  return middleware;
}
