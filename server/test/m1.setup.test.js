import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { closePools, getAdminPool, getAppPool } from '../src/db/pool.js';
import { seedDatabase } from '../src/db/seed.js';
import { setupDatabase } from '../src/db/setup.js';

describe('M1 setup, idempotent seed, health route, and audit role', () => {
  beforeAll(async () => {
    await setupDatabase();
    await getAdminPool().query('UPDATE app_clock SET offset_seconds = 0 WHERE id = 1');
  });

  afterAll(async () => {
    await closePools();
  });

  it('applies schema and seeds idempotently when run twice', async () => {
    const adminPool = getAdminPool();
    await seedDatabase(adminPool);

    const companies = await adminPool.query('SELECT COUNT(*)::int AS count FROM companies');
    const packages = await adminPool.query('SELECT COUNT(*)::int AS count FROM packages');
    const users = await adminPool.query('SELECT COUNT(*)::int AS count FROM users');
    const rules = await adminPool.query('SELECT COUNT(*)::int AS count FROM routing_rules');
    const sla = await adminPool.query('SELECT COUNT(*)::int AS count FROM sla_policy');
    const holidays = await adminPool.query('SELECT COUNT(*)::int AS count FROM holidays');

    expect(companies.rows[0].count).toBe(2);
    expect(packages.rows[0].count).toBe(2);
    expect(users.rows[0].count).toBe(8);
    expect(rules.rows[0].count).toBe(14);
    expect(sla.rows[0].count).toBe(3);
    expect(holidays.rows[0].count).toBe(3);
  });

  it('returns 200 and db connected from GET /health', async () => {
    const app = createApp();
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ok: true,
      db: 'connected',
      clockOffsetSeconds: 0
    });
  });

  it('blocks UPDATE, DELETE, and TRUNCATE on audit_log for grievance_app', async () => {
    const appPool = getAppPool();

    const insertRes = await appPool.query(
      `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
       VALUES (NULL, 'm1_probe', 'system', '1', NULL, '{"ok":true}'::jsonb, clock_timestamp(), 'staff')
       RETURNING id`
    );
    const id = insertRes.rows[0].id;

    await expect(
      appPool.query(`UPDATE audit_log SET action = 'tampered' WHERE id = $1`, [id])
    ).rejects.toThrow();

    await expect(
      appPool.query('DELETE FROM audit_log WHERE id = $1', [id])
    ).rejects.toThrow();

    await expect(
      appPool.query('TRUNCATE audit_log')
    ).rejects.toThrow();
  });
});
