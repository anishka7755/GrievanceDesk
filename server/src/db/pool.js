import pg from 'pg';
import { loadEnv } from '../config/env.js';

const { Pool, types } = pg;

// Keep DATE columns (OID 1082) as raw YYYY-MM-DD text to avoid timezone shifts.
types.setTypeParser(1082, (val) => val);

let appPool = null;
let adminPool = null;

/**
 * Build a pg connection config from ADMIN_DATABASE_URL, falling back to
 * POSTGRES_PASSWORD if the URL still holds a placeholder password.
 * @param {ReturnType<typeof loadEnv>} env
 * @param {string} [databaseOverride]
 * @returns {pg.ClientConfig}
 */
export function getAdminConnectionConfig(env, databaseOverride) {
  const url = new URL(env.ADMIN_DATABASE_URL);
  const urlPassword = decodeURIComponent(url.password);
  const useEnvPassword =
    urlPassword === 'YOUR_POSTGRES_PASSWORD' ||
    (urlPassword === 'dev_only_password' && env.POSTGRES_PASSWORD !== 'dev_only_password');

  return {
    host: url.hostname,
    port: Number(url.port || 5432),
    user: decodeURIComponent(url.username || env.POSTGRES_USER),
    password: useEnvPassword ? env.POSTGRES_PASSWORD : urlPassword,
    database: databaseOverride || url.pathname.replace(/^\//, '') || env.POSTGRES_DB
  };
}

/**
 * Return the restricted application pool (grievance_app role).
 * @returns {pg.Pool}
 */
export function getAppPool() {
  if (!appPool) {
    const env = loadEnv();
    appPool = new Pool({ connectionString: env.DATABASE_URL });
  }
  return appPool;
}

/**
 * Return the admin pool used for schema setup and migrations.
 * @returns {pg.Pool}
 */
export function getAdminPool() {
  if (!adminPool) {
    const env = loadEnv();
    adminPool = new Pool(getAdminConnectionConfig(env));
  }
  return adminPool;
}

/**
 * Close all open database pools cleanly.
 * @returns {Promise<void>}
 */
export async function closePools() {
  const closing = [];
  if (appPool) {
    closing.push(appPool.end());
    appPool = null;
  }
  if (adminPool) {
    closing.push(adminPool.end());
    adminPool = null;
  }
  await Promise.all(closing);
}
