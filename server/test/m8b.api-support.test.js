import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { closePools, getAdminPool, getAppPool } from '../src/db/pool.js';
import { setupDatabase } from '../src/db/setup.js';
import { createLoginRateLimiter } from '../src/middleware/auth.js';
import { escalateIfDue } from '../src/services/escalationService.js';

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

describe('M8b API support: officer queue actability, company search, detail actions, and notifications', () => {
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
  });

  afterAll(async () => {
    await setFixedClock(adminPool, '2026-12-04T17:00:00+05:30');
    await closePools();
  });

  it('computes canAct/cantActReason in officer queue and supports company name search and escalation view-only state', async () => {
    const { agent: asha } = await loginAs(app, 'asha@apexroads.example');
    const { agent: l1 } = await loginAs(app, 'l1.pkg1@client.example');
    const { agent: l2 } = await loginAs(app, 'l2.director@client.example');

    const createRes = await asha.post('/grievances').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'Escalation queue check',
      description: 'Checking officer queue actability before and after escalation.',
      amount: 120000
    });
    expect(createRes.status).toBe(201);
    const grievanceId = createRes.body.grievance.id;

    // L1 officer sees canAct: true and can search by company name
    const queueBefore = await l1.get('/grievances').query({ q: 'Apex Road' });
    expect(queueBefore.status).toBe(200);
    expect(queueBefore.body.totalCount).toBe(1);
    expect(queueBefore.body.grievances[0].canAct).toBe(true);
    expect(queueBefore.body.grievances[0].cantActReason).toBeNull();
    expect(queueBefore.body.grievances[0].companyName).toBe('Apex Road Builders Ltd');

    // Advance past L1 deadline (Wed 9 Dec + 3 working days -> Tue 15 Dec because Mon 14 Dec is holiday)
    await setFixedClock(adminPool, '2026-12-16T10:00:00+05:30');
    const esc = await escalateIfDue(appPool, grievanceId);
    expect(esc.escalated).toBe(true);

    // L1 officer now sees canAct: false with Moved to Level 2 reason
    const l1QueueAfter = await l1.get('/grievances');
    expect(l1QueueAfter.status).toBe(200);
    expect(l1QueueAfter.body.grievances[0].level).toBe(2);
    expect(l1QueueAfter.body.grievances[0].canAct).toBe(false);
    expect(l1QueueAfter.body.grievances[0].cantActReason).toContain('Level 2');

    // L2 officer sees canAct: true
    const l2QueueAfter = await l2.get('/grievances');
    expect(l2QueueAfter.status).toBe(200);
    expect(l2QueueAfter.body.grievances[0].canAct).toBe(true);
    expect(l2QueueAfter.body.grievances[0].cantActReason).toBeNull();
  });

  it('supports officer workflow actions, internal notes, history, and notification read tracking', async () => {
    const { agent: asha } = await loginAs(app, 'asha@apexroads.example');
    const { agent: l1 } = await loginAs(app, 'l1.pkg1@client.example');

    const createRes = await asha.post('/grievances').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'RA Bill 4 verification',
      description: 'Need confirmation on bill clearance.',
      amount: 480000
    });
    expect(createRes.status).toBe(201);
    const grievanceId = createRes.body.grievance.id;

    // Acknowledge -> Start review -> Resolve
    let detail = (await l1.get(`/grievances/${grievanceId}`)).body.grievance;
    expect(detail.canAct).toBe(true);
    const ackRes = await l1.post(`/grievances/${grievanceId}/acknowledge`).send({ version: detail.version });
    expect(ackRes.status).toBe(200);
    expect(ackRes.body.grievance.status).toBe('Acknowledged');

    // Contractor received a notification on acknowledgement
    const notifBefore = await asha.get('/notifications');
    expect(notifBefore.status).toBe(200);
    expect(notifBefore.body.unreadCount).toBeGreaterThan(0);

    detail = ackRes.body.grievance;
    const revRes = await l1.post(`/grievances/${grievanceId}/start-review`).send({ version: detail.version });
    expect(revRes.status).toBe(200);
    expect(revRes.body.grievance.status).toBe('Under review');

    // Internal note + history
    const noteRes = await l1.post(`/grievances/${grievanceId}/internal-notes`).send({
      body: 'Checked measurement book entries.'
    });
    expect(noteRes.status).toBe(201);

    const histRes = await l1.get(`/grievances/${grievanceId}/history`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.history.length).toBeGreaterThanOrEqual(3);

    // Resolve
    detail = (await l1.get(`/grievances/${grievanceId}`)).body.grievance;
    const resRes = await l1.post(`/grievances/${grievanceId}/resolve`).send({
      version: detail.version,
      resolutionText: 'Full payment approved and scheduled.'
    });
    expect(resRes.status).toBe(200);
    expect(resRes.body.grievance.status).toBe('Resolved');

    // Mark contractor notifications read
    const readRes = await asha.post('/notifications/read').send({});
    expect(readRes.status).toBe(200);
    const notifAfter = await asha.get('/notifications');
    expect(notifAfter.status).toBe(200);
    expect(notifAfter.body.unreadCount).toBe(0);
  });
});
