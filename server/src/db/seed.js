import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcrypt';
import { getAdminPool, closePools } from './pool.js';

export const CATEGORIES = [
  'payment delay',
  'RFI or inspection delay',
  'drawing approval delay',
  'land or site hindrance',
  'utility shifting',
  'extension of time',
  'other'
];

const DEV_PASSWORD = 'Password@123';

/**
 * Seed baseline reference data, sample users, routing rules, and holidays idempotently.
 * @param {import('pg').Pool} pool
 * @returns {Promise<void>}
 */
export async function seedDatabase(pool) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // SLA policy: L1 2/7, L2 -/5, L3 -/5
    const slaRows = [
      [1, 2, 7],
      [2, null, 5],
      [3, null, 5]
    ];
    for (const [level, ackDays, resolveDays] of slaRows) {
      await client.query(
        `INSERT INTO sla_policy (level, ack_days, resolve_days)
         VALUES ($1, $2, $3)
         ON CONFLICT (level) DO NOTHING`,
        [level, ackDays, resolveDays]
      );
    }

    // Companies
    const companies = ['Apex Road Builders Ltd', 'Bharat Infra Projects Pvt Ltd'];
    for (const name of companies) {
      await client.query(
        `INSERT INTO companies (name) VALUES ($1) ON CONFLICT (name) DO NOTHING`,
        [name]
      );
    }
    const { rows: companyRows } = await client.query('SELECT id, name FROM companies ORDER BY id');
    const companyByName = Object.fromEntries(companyRows.map((r) => [r.name, r.id]));

    // Packages
    const packages = [
      ['PKG-1', 'Highway Section A (Km 0-45)'],
      ['PKG-2', 'Bridge and Interchange B (Km 45-80)']
    ];
    for (const [code, name] of packages) {
      await client.query(
        `INSERT INTO packages (code, name) VALUES ($1, $2) ON CONFLICT (code) DO NOTHING`,
        [code, name]
      );
    }
    const { rows: packageRows } = await client.query('SELECT id, code FROM packages ORDER BY id');

    // Users
    const passwordHash = await bcrypt.hash(DEV_PASSWORD, 10);
    const users = [
      ['Asha Mehta', 'asha@apexroads.example', 'contractor', companyByName['Apex Road Builders Ltd'], null],
      ['Vikram Rao', 'vikram@apexroads.example', 'contractor', companyByName['Apex Road Builders Ltd'], null],
      ['Neha Kulkarni', 'neha@bharatinfra.example', 'contractor', companyByName['Bharat Infra Projects Pvt Ltd'], null],
      ['Rohan Verma', 'l1.pkg1@client.example', 'officer', null, 1],
      ['Priya Nair', 'l1.pkg2@client.example', 'officer', null, 1],
      ['Suresh Iyer', 'l2.director@client.example', 'officer', null, 2],
      ['Kavita Deshmukh', 'l3.chief@client.example', 'officer', null, 3],
      ['System Admin', 'admin@client.example', 'admin', null, null]
    ];

    for (const [name, email, role, companyId, officerLevel] of users) {
      await client.query(
        `INSERT INTO users (name, email, password_hash, role, company_id, officer_level)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (email) DO NOTHING`,
        [name, email, passwordHash, role, companyId, officerLevel]
      );
    }

    const { rows: userRows } = await client.query('SELECT id, email FROM users');
    const userByEmail = Object.fromEntries(userRows.map((r) => [r.email, r.id]));

    // Routing rules: every category x every package
    const l2Id = userByEmail['l2.director@client.example'];
    const l3Id = userByEmail['l3.chief@client.example'];
    for (const pkg of packageRows) {
      const l1Id = pkg.code === 'PKG-1'
        ? userByEmail['l1.pkg1@client.example']
        : userByEmail['l1.pkg2@client.example'];

      for (const category of CATEGORIES) {
        await client.query(
          `INSERT INTO routing_rules (category, package_id, l1_id, l2_id, l3_id)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (category, package_id) DO NOTHING`,
          [category, pkg.id, l1Id, l2Id, l3Id]
        );
      }
    }

    // Sample holidays (from TEST_PLAN.md: 7, 14, 25 Dec 2026)
    const holidays = [
      ['2026-12-07', 'Local Project Holiday'],
      ['2026-12-14', 'Regional Foundation Day'],
      ['2026-12-25', 'Christmas Day']
    ];
    for (const [date, name] of holidays) {
      await client.query(
        `INSERT INTO holidays (date, name) VALUES ($1, $2) ON CONFLICT (date) DO NOTHING`,
        [date, name]
      );
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const pool = getAdminPool();
  seedDatabase(pool)
    .then(() => {
      console.log('Seed completed.');
      return closePools();
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await closePools();
      process.exit(1);
    });
}
