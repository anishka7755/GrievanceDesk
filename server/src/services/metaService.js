import { loadEnv } from '../config/env.js';
import { CATEGORIES } from '../db/seed.js';
import { getClockState } from './clockService.js';
import { toIstDateTime } from '../domain/clock.js';

/**
 * Format IST timestamp for banner/display.
 * @param {string} iso
 */
function formatBannerDateTime(iso) {
  return toIstDateTime(iso).toFormat('ccc d LLL yyyy, h:mm a');
}

/**
 * Load application metadata for signed-in users.
 * @param {import('pg').Pool} pool
 * @param {{ devMode?: boolean }} [options]
 */
export async function getMeta(pool, options = {}) {
  const env = loadEnv();
  const devMode = options.devMode ?? env.DEV_MODE;

  const [settingsResult, packagesResult, clockState] = await Promise.all([
    pool.query("SELECT value FROM app_settings WHERE key = 'project_name'"),
    pool.query('SELECT id, code, name FROM packages ORDER BY code ASC'),
    getClockState(pool)
  ]);

  const projectName = settingsResult.rows[0]?.value || 'Grievance Desk';
  const isClockShifted = clockState.offsetSeconds !== 0;

  return {
    projectName,
    categories: CATEGORIES,
    packages: packagesResult.rows,
    uploadLimits: {
      maxUploadMb: env.MAX_UPLOAD_MB,
      allowedTypes: ['application/pdf', 'image/jpeg', 'image/png'],
      allowedExtensions: ['.pdf', '.jpg', '.jpeg', '.png']
    },
    devMode,
    clockNowIso: clockState.clockAt,
    isClockShifted,
    clockBannerText: devMode
      ? `Test time: ${formatBannerDateTime(clockState.clockAt)} IST`
      : null
  };
}

/**
 * List sample accounts for the sign-in picker when DEV_MODE is enabled.
 * @param {import('pg').Pool} pool
 */
export async function getDevSignInInfo(pool) {
  const [settingsResult, usersResult] = await Promise.all([
    pool.query("SELECT value FROM app_settings WHERE key = 'project_name'"),
    pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.officer_level, c.name AS company_name
       FROM users u
       LEFT JOIN companies c ON c.id = u.company_id
       WHERE u.active = true
       ORDER BY
         CASE u.role
           WHEN 'contractor' THEN 1
           WHEN 'officer' THEN 2
           ELSE 3
         END,
         u.officer_level NULLS LAST,
         u.id ASC`
    )
  ]);

  return {
    devMode: true,
    projectName: settingsResult.rows[0]?.value || 'Grievance Desk',
    accounts: usersResult.rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      role: r.role,
      level: r.officer_level,
      companyName: r.company_name ?? null
    }))
  };
}
