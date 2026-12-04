import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { loadEnv } from '../config/env.js';
import { getAdminConnectionConfig, getAdminPool, closePools } from './pool.js';
import { seedDatabase } from './seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.resolve(__dirname, '../../../docs/schema.sql');

/**
 * Ensure the target database exists when connecting to a local PostgreSQL server.
 * @param {ReturnType<typeof loadEnv>} env
 */
async function ensureDatabaseExists(env) {
  const targetConfig = getAdminConnectionConfig(env);
  const targetDb = targetConfig.database;

  const probe = new pg.Client(targetConfig);
  try {
    await probe.connect();
    await probe.end();
    return;
  } catch (err) {
    try { await probe.end(); } catch { /* ignore */ }
    if (err?.code !== '3D000') {
      throw err;
    }
  }

  const client = new pg.Client(getAdminConnectionConfig(env, 'postgres'));
  await client.connect();
  try {
    const res = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [targetDb]);
    if (res.rowCount === 0) {
      const safeName = targetDb.replace(/[^a-zA-Z0-9_]/g, '');
      if (safeName !== targetDb) {
        throw new Error(`Invalid database name: ${targetDb}`);
      }
      await client.query(`CREATE DATABASE "${safeName}"`);
    }
  } finally {
    await client.end();
  }
}

/**
 * Apply docs/schema.sql, set the restricted role password, and run idempotent seeding.
 * @returns {Promise<void>}
 */
export async function setupDatabase() {
  const env = loadEnv();
  await ensureDatabaseExists(env);

  const pool = getAdminPool();
  const schemaSql = await fs.readFile(SCHEMA_PATH, 'utf8');

  await pool.query(schemaSql);
  const escapedPass = env.APP_DB_PASSWORD.replace(/'/g, "''");
  await pool.query(`ALTER ROLE grievance_app WITH PASSWORD '${escapedPass}'`);

  await seedDatabase(pool);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  setupDatabase()
    .then(() => {
      console.log('Database schema and seed applied.');
      return closePools();
    })
    .catch(async (err) => {
      console.error('Database setup failed:', err);
      await closePools();
      process.exit(1);
    });
}
