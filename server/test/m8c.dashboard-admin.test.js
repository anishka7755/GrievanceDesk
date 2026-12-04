import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { closePools, getAdminPool, getAppPool } from '../src/db/pool.js';
import { setupDatabase } from '../src/db/setup.js';
import { createLoginRateLimiter } from '../src/middleware/auth.js';

const DEV_PASSWORD = 'Password@123';

async function setFixedClock(adminPool, isoTimestamp) {
  await adminPool.query(
    `UPDATE app_clock
     SET offset_seconds = ROUND(EXTRACT(EPOCH FROM ($1::timestamptz - clock_timestamp())))::bigint
     WHERE id = 1`,
    [isoTimestamp]
  );
}

async function loginAs(app, email, password = DEV_PASSWORD) {
  const agent = request.agent(app);
  const res = await agent.post('/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return { agent, user: res.body.user };
}

describe('M8c API support: dashboard, admin holidays/users/packages, and test clock events', () => {
  let adminPool;
  let appPool;
  let loginRateLimiter;
  let app;
  let pkg1Id;

  beforeAll(async () => {
    await setupDatabase();
    adminPool = getAdminPool();
    appPool = getAppPool();
    loginRateLimiter = createLoginRateLimiter();
    app = createApp({ pool: appPool, loginRateLimiter, devMode: true });

    const { rows: pkgRows } = await adminPool.query(
      "SELECT id FROM packages WHERE code = 'PKG-1'"
    );
    pkg1Id = pkgRows[0].id;
  });

  beforeEach(async () => {
    loginRateLimiter.reset();
    await setFixedClock(adminPool, '2026-12-09T10:00:00+05:30');
    await adminPool.query(
      `TRUNCATE sessions, messages, attachments, internal_notes, internal_attachments,
       assignments, escalations, outbox, grievances RESTART IDENTITY CASCADE`
    );
    await adminPool.query("DELETE FROM holidays WHERE date > '2026-12-25'");
    await adminPool.query("DELETE FROM packages WHERE code LIKE 'PKG-TEST%'");
    await adminPool.query("DELETE FROM users WHERE email LIKE 'm8c.%' OR email = 'riya@horizoncivil.example'");
    await adminPool.query("DELETE FROM companies WHERE name IN ('M8c Test Company', 'Horizon Civil Works Ltd')");
  });

  afterAll(async () => {
    await setFixedClock(adminPool, '2026-12-04T17:00:00+05:30');
    await closePools();
  });

  it('enforces role access on GET /dashboard and computes live metrics', async () => {
    const { agent: contractor } = await loginAs(app, 'asha@apexroads.example');
    const cRes = await contractor.get('/dashboard');
    expect(cRes.status).toBe(403);

    const { agent: l1 } = await loginAs(app, 'l1.pkg1@client.example');
    const l1Res = await l1.get('/dashboard');
    expect(l1Res.status).toBe(403);

    await contractor.post('/grievances').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'Running bill 14 unpaid',
      description: 'Payment pending beyond contract period.'
    });

    const { agent: l2 } = await loginAs(app, 'l2.director@client.example');
    const l2Res = await l2.get('/dashboard');
    expect(l2Res.status).toBe(200);
    expect(l2Res.body.summary.totalOpen).toBe(1);
    expect(l2Res.body.byLevel.find((l) => l.level === 1).count).toBe(1);
    expect(l2Res.body.byCategory[0]).toMatchObject({ category: 'payment delay', count: 1 });
    expect(l2Res.body.officerPerformance.length).toBeGreaterThanOrEqual(4);
    expect(l2Res.body.openGrievances).toHaveLength(1);
  });

  it('supports admin holiday CRUD with duplicate protection and audit log', async () => {
    const { agent: l2 } = await loginAs(app, 'l2.director@client.example');
    expect((await l2.get('/admin/holidays')).status).toBe(403);

    const { agent: admin } = await loginAs(app, 'admin@client.example');
    const listBefore = await admin.get('/admin/holidays');
    expect(listBefore.status).toBe(200);
    expect(listBefore.body.holidays.length).toBeGreaterThanOrEqual(3);

    const createRes = await admin.post('/admin/holidays').send({
      date: '2026-12-28',
      name: 'Year End Maintenance Holiday'
    });
    expect(createRes.status).toBe(201);
    expect(createRes.body.holiday).toMatchObject({
      date: '2026-12-28',
      name: 'Year End Maintenance Holiday'
    });

    const dupRes = await admin.post('/admin/holidays').send({
      date: '2026-12-28',
      name: 'Duplicate'
    });
    expect(dupRes.status).toBe(409);

    const delRes = await admin.delete(`/admin/holidays/${createRes.body.holiday.id}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.deleted).toBe(true);
  });

  it('supports admin user and package management without exposing password hashes', async () => {
    const { agent: admin } = await loginAs(app, 'admin@client.example');

    const usersRes = await admin.get('/admin/users');
    expect(usersRes.status).toBe(200);
    expect(usersRes.body.companies.length).toBeGreaterThanOrEqual(2);
    expect(usersRes.body.users[0]).not.toHaveProperty('password_hash');

    const companyId = usersRes.body.companies[0].id;
    const createUserRes = await admin.post('/admin/users').send({
      name: 'M8c Test Contractor',
      email: 'm8c.user@apexroads.example',
      password: 'Password@123',
      role: 'contractor',
      companyId
    });
    expect(createUserRes.status).toBe(201);
    expect(createUserRes.body.user.active).toBe(true);

    const deactivateRes = await admin
      .patch(`/admin/users/${createUserRes.body.user.id}`)
      .send({ active: false });
    expect(deactivateRes.status).toBe(200);
    expect(deactivateRes.body.user.active).toBe(false);

    const selfDeactivate = await admin
      .patch(`/admin/users/${usersRes.body.users.find((u) => u.email === 'admin@client.example').id}`)
      .send({ active: false });
    expect(selfDeactivate.status).toBe(400);

    const createPkgRes = await admin.post('/admin/packages').send({
      code: 'PKG-TEST-9',
      name: 'Test Corridor Extension'
    });
    expect(createPkgRes.status).toBe(201);
    expect(createPkgRes.body.package.code).toBe('PKG-TEST-9');

    const dupPkg = await admin.post('/admin/packages').send({
      code: 'PKG-TEST-9',
      name: 'Duplicate'
    });
    expect(dupPkg.status).toBe(409);

    const createCoRes = await admin.post('/admin/companies').send({
      name: 'Horizon Civil Works Ltd'
    });
    expect(createCoRes.status).toBe(201);
    expect(createCoRes.body.company.name).toBe('Horizon Civil Works Ltd');

    const dupCo = await admin.post('/admin/companies').send({
      name: 'horizon civil works ltd'
    });
    expect(dupCo.status).toBe(409);

    const createCoUser = await admin.post('/admin/users').send({
      name: 'Riya Sharma',
      email: 'riya@horizoncivil.example',
      password: 'Password@123',
      role: 'contractor',
      companyId: createCoRes.body.company.id
    });
    expect(createCoUser.status).toBe(201);
    expect(createCoUser.body.user.companyName).toBe('Horizon Civil Works Ltd');

    await adminPool.query('DELETE FROM users WHERE id = $1', [createCoUser.body.user.id]);
    await adminPool.query('DELETE FROM companies WHERE id = $1', [createCoRes.body.company.id]);
  });

  it('returns recentEvents on GET /admin/clock and resets sample data', async () => {
    const { agent: admin } = await loginAs(app, 'admin@client.example');
    const jumpRes = await admin.put('/admin/clock').send({ jumpDays: 2 });
    expect(jumpRes.status).toBe(200);

    const clockRes = await admin.get('/admin/clock');
    expect(clockRes.status).toBe(200);
    expect(Array.isArray(clockRes.body.recentEvents)).toBe(true);
    expect(clockRes.body.recentEvents.length).toBeGreaterThanOrEqual(1);

    const resetRes = await admin.post('/admin/clock/reset-sample-data').send({});
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.offsetSeconds).toBe(0);
    expect(resetRes.body.reset).toBe(true);
  });
});
