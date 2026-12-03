import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { closePools, getAdminPool, getAppPool } from '../src/db/pool.js';
import { setupDatabase } from '../src/db/setup.js';
import { toIstDateTime } from '../src/domain/clock.js';
import { runWorkerTick } from '../src/jobs/worker.js';
import { createLoginRateLimiter } from '../src/middleware/auth.js';

const DEV_PASSWORD = 'Password@123';

async function loginAs(app, email, password = DEV_PASSWORD) {
  const agent = request.agent(app);
  const res = await agent.post('/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return { agent, user: res.body.user };
}

async function setTestClock(adminAgent, isoTimestamp) {
  const res = await adminAgent.put('/admin/clock').send({ clockAt: isoTimestamp });
  expect(res.status).toBe(200);
  return res.body;
}

function expectIstIso(actualIso, expectedIstIso) {
  expect(toIstDateTime(actualIso).toMillis()).toBe(toIstDateTime(expectedIstIso).toMillis());
}

describe('M10 T-PANEL: end-to-end panel scenario', () => {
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

    const { rows } = await adminPool.query("SELECT id FROM packages WHERE code = 'PKG-1'");
    pkg1Id = rows[0].id;
  });

  beforeEach(async () => {
    loginRateLimiter.reset();
    await adminPool.query(
      `UPDATE app_clock
       SET offset_seconds = ROUND(EXTRACT(EPOCH FROM ('2026-12-04T17:00:00+05:30'::timestamptz - clock_timestamp())))::bigint
       WHERE id = 1`
    );
    await adminPool.query(
      'TRUNCATE sessions, messages, internal_notes, internal_attachments, attachments, assignments, escalations, outbox, grievances RESTART IDENTITY CASCADE'
    );
  });

  afterAll(async () => {
    if (adminPool) {
      await adminPool.query('UPDATE app_clock SET offset_seconds = 0 WHERE id = 1');
    }
    await closePools();
  });

  it('runs the full panel scenario: Fri 17:00 before Mon holiday -> pause 2 wd -> escalate L2/L3/Breached across restart -> 404 isolation', async () => {
    const { agent: admin } = await loginAs(app, 'admin@client.example');
    const { agent: apexContractor } = await loginAs(app, 'asha@apexroads.example');
    const { agent: bharatContractor } = await loginAs(app, 'neha@bharatinfra.example');
    const { agent: l1Officer } = await loginAs(app, 'l1.pkg1@client.example');

    // Step 1: Fri 4 Dec 2026 17:00 IST (Mon 7 Dec is a seeded holiday) -> ack Tue 8 Dec, resolve Wed 16 Dec
    await setTestClock(admin, '2026-12-04T17:00:00+05:30');
    const raiseRes = await apexContractor.post('/grievances').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'IPC-14 payment pending over 60 days',
      description: 'Running bill IPC-14 submitted and certified but unpaid.',
      amount: 1500000,
      reference: 'IPC-14'
    });
    expect(raiseRes.status).toBe(201);
    const grievanceId = raiseRes.body.grievance.id;
    expect(raiseRes.body.grievance.level).toBe(1);
    expectIstIso(raiseRes.body.grievance.ackDueAt, '2026-12-08T18:00:00+05:30');
    expectIstIso(raiseRes.body.grievance.originalDueAt, '2026-12-16T18:00:00+05:30');
    expectIstIso(raiseRes.body.grievance.currentDueAt, '2026-12-16T18:00:00+05:30');

    // Step 2: Tue 8 Dec 2026 11:00 IST -> acknowledge, start review, add internal note, ask contractor
    await setTestClock(admin, '2026-12-08T11:00:00+05:30');
    const ackRes = await l1Officer
      .post(`/grievances/${grievanceId}/acknowledge`)
      .send({ version: raiseRes.body.grievance.version });
    expect(ackRes.status).toBe(200);

    const reviewRes = await l1Officer
      .post(`/grievances/${grievanceId}/start-review`)
      .send({ version: ackRes.body.grievance.version });
    expect(reviewRes.status).toBe(200);

    const noteRes = await l1Officer
      .post(`/grievances/${grievanceId}/internal-notes`)
      .send({ body: 'Internal check: treasury release pending audit sign-off.' });
    expect(noteRes.status).toBe(201);

    const askRes = await l1Officer
      .post(`/grievances/${grievanceId}/ask`)
      .send({
        version: reviewRes.body.grievance.version,
        message: 'Please upload the signed measurement book extract for IPC-14.'
      });
    expect(askRes.status).toBe(200);
    expect(askRes.body.grievance.status).toBe('Awaiting contractor');

    // Step 3: Thu 10 Dec 2026 11:00 IST -> contractor replies; k = 2 working days -> Wed 16 moves to Fri 18 Dec, original stays Wed 16
    await setTestClock(admin, '2026-12-10T11:00:00+05:30');
    const replyRes = await apexContractor
      .post(`/grievances/${grievanceId}/reply`)
      .send({
        version: askRes.body.grievance.version,
        message: 'Signed measurement book extract attached.'
      });
    expect(replyRes.status).toBe(200);
    expect(replyRes.body.grievance.status).toBe('Under review');
    expectIstIso(replyRes.body.grievance.originalDueAt, '2026-12-16T18:00:00+05:30');
    expectIstIso(replyRes.body.grievance.currentDueAt, '2026-12-18T18:00:00+05:30');

    // Step 4: Sat 19 Dec 2026 10:00 IST -> L1 -> L2, new due Mon 28 Dec 2026 18:00 IST
    await setTestClock(admin, '2026-12-19T10:00:00+05:30');
    await runWorkerTick(appPool);

    let detailRes = await l1Officer.get(`/grievances/${grievanceId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.grievance.level).toBe(2);
    expectIstIso(detailRes.body.grievance.currentDueAt, '2026-12-28T18:00:00+05:30');

    // Step 5: Simulate restart of web and worker -> still one L1 escalation
    const restartedApp = createApp({ pool: appPool, loginRateLimiter, devMode: true });
    const { agent: restartedAdmin } = await loginAs(restartedApp, 'admin@client.example');
    await setTestClock(restartedAdmin, '2026-12-19T10:05:00+05:30');
    await runWorkerTick(appPool);

    const { rows: escAfterRestart } = await adminPool.query(
      'SELECT from_level, to_level FROM escalations WHERE grievance_id = $1 ORDER BY id',
      [grievanceId]
    );
    expect(escAfterRestart).toEqual([{ from_level: 1, to_level: 2 }]);

    // Step 6: Tue 29 Dec 2026 10:00 IST -> L2 -> L3, new due Mon 4 Jan 2027 18:00 IST
    await setTestClock(restartedAdmin, '2026-12-29T10:00:00+05:30');
    await runWorkerTick(appPool);

    const { agent: l3Officer } = await loginAs(restartedApp, 'l3.chief@client.example');
    detailRes = await l3Officer.get(`/grievances/${grievanceId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.grievance.level).toBe(3);
    expectIstIso(detailRes.body.grievance.currentDueAt, '2027-01-04T18:00:00+05:30');

    // Step 7: Tue 5 Jan 2027 10:00 IST -> Breached once, stays open, exactly one row for levels 1, 2, 3
    await setTestClock(restartedAdmin, '2027-01-05T10:00:00+05:30');
    await runWorkerTick(appPool);
    await runWorkerTick(appPool);

    detailRes = await l3Officer.get(`/grievances/${grievanceId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.grievance.level).toBe(3);
    expect(detailRes.body.grievance.breachedAt).not.toBeNull();
    expect(detailRes.body.grievance.closedAt).toBeNull();

    const { rows: finalEscalations } = await adminPool.query(
      'SELECT from_level, to_level FROM escalations WHERE grievance_id = $1 ORDER BY from_level',
      [grievanceId]
    );
    expect(finalEscalations).toEqual([
      { from_level: 1, to_level: 2 },
      { from_level: 2, to_level: 3 },
      { from_level: 3, to_level: null }
    ]);

    // Step 8: Other company's contractor requests grievance and its internal note -> 404 for both
    const otherGrievanceRes = await bharatContractor.get(`/grievances/${grievanceId}`);
    expect(otherGrievanceRes.status).toBe(404);

    const otherNotesRes = await bharatContractor.get(`/grievances/${grievanceId}/internal-notes`);
    expect(otherNotesRes.status).toBe(404);
  });
});
