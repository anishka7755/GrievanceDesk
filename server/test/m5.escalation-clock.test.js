import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { closePools, getAdminPool, getAppPool } from '../src/db/pool.js';
import { setupDatabase } from '../src/db/setup.js';
import { toIstDateTime } from '../src/domain/clock.js';
import { runWorkerTick } from '../src/jobs/worker.js';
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

function expectIstIso(actualIso, expectedIstIso) {
  expect(toIstDateTime(actualIso).toMillis()).toBe(toIstDateTime(expectedIstIso).toMillis());
}

function expectIstIsoNear(actualIso, expectedIstIso, toleranceMs = 2000) {
  const diff = Math.abs(toIstDateTime(actualIso).toMillis() - toIstDateTime(expectedIstIso).toMillis());
  expect(diff).toBeLessThanOrEqual(toleranceMs);
}

describe('M5 escalation, worker, and test-clock API', () => {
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
    await setFixedClock(adminPool, '2026-12-04T17:00:00+05:30');
    await adminPool.query(
      'TRUNCATE sessions, messages, assignments, escalations, outbox, grievances RESTART IDENTITY CASCADE'
    );
  });

  afterAll(async () => {
    if (adminPool) {
      await adminPool.query('UPDATE app_clock SET offset_seconds = 0 WHERE id = 1');
    }
    await closePools();
  });

  async function raiseGrievance(contractorAgent, overrides = {}) {
    const res = await contractorAgent.post('/grievances').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'IPC-12 payment withheld',
      description: 'Payment pending beyond contract milestone.',
      amount: 1500000,
      ...overrides
    });
    expect(res.status).toBe(201);
    return res.body.grievance;
  }

  it('escalates L1 -> L2 -> L3 -> Breached across clock jumps, writing assignments, audit, and outbox', async () => {
    const { rows: maxAuditRows } = await adminPool.query('SELECT COALESCE(MAX(id), 0) AS max_id FROM audit_log');
    const startAuditId = Number(maxAuditRows[0].max_id);

    const { agent: contractor } = await loginAs(app, 'asha@apexroads.example');
    const { agent: l1 } = await loginAs(app, 'l1.pkg1@client.example');

    const created = await raiseGrievance(contractor);
    expectIstIso(created.ackDueAt, '2026-12-08T18:00:00+05:30');
    expectIstIso(created.currentDueAt, '2026-12-16T18:00:00+05:30');

    // Acknowledge and pause/resume as in the panel scenario
    await setFixedClock(adminPool, '2026-12-08T11:00:00+05:30');
    const ackRes = await l1.post(`/grievances/${created.id}/acknowledge`).send({});
    expect(ackRes.status).toBe(200);
    const revRes = await l1.post(`/grievances/${created.id}/start-review`).send({});
    expect(revRes.status).toBe(200);
    const askRes = await l1
      .post(`/grievances/${created.id}/ask`)
      .send({ message: 'Please attach signed IPC copy.' });
    expect(askRes.status).toBe(200);

    // While paused, jumping past original resolve deadline must NOT escalate
    await setFixedClock(adminPool, '2026-12-10T11:00:00+05:30');
    const pausedSweep = await runWorkerTick(appPool);
    expect(pausedSweep.escalated).toBe(0);

    const replyRes = await contractor
      .post(`/grievances/${created.id}/reply`)
      .send({ message: 'Attached signed IPC copy.' });
    expect(replyRes.status).toBe(200);
    expectIstIso(replyRes.body.grievance.currentDueAt, '2026-12-18T18:00:00+05:30');

    // Jump to Sat 19 Dec 10:00 (working Saturday) -> L1 -> L2, due Mon 28 Dec 18:00
    await setFixedClock(adminPool, '2026-12-19T10:00:00+05:30');
    const tick1 = await runWorkerTick(appPool);
    expect(tick1.escalated).toBe(1);

    const afterL2 = await l1.get(`/grievances/${created.id}`);
    expect(afterL2.status).toBe(200);
    expect(afterL2.body.grievance.level).toBe(2);
    expect(afterL2.body.grievance.status).toBe('Under review');
    expectIstIso(afterL2.body.grievance.currentDueAt, '2026-12-28T18:00:00+05:30');

    // Second tick at same time does nothing (at most one escalation per jump)
    const tickRepeat = await runWorkerTick(appPool);
    expect(tickRepeat.escalated).toBe(0);

    // Jump to Tue 29 Dec 10:00 -> L2 -> L3, due Mon 4 Jan 2027 18:00
    await setFixedClock(adminPool, '2026-12-29T10:00:00+05:30');
    const tick2 = await runWorkerTick(appPool);
    expect(tick2.escalated).toBe(1);

    const afterL3 = await l1.get(`/grievances/${created.id}`);
    expect(afterL3.body.grievance.level).toBe(3);
    expectIstIso(afterL3.body.grievance.currentDueAt, '2027-01-04T18:00:00+05:30');

    // Jump to Tue 5 Jan 2027 10:00 -> Breached at L3, stays open
    await setFixedClock(adminPool, '2027-01-05T10:00:00+05:30');
    const tick3 = await runWorkerTick(appPool);
    expect(tick3.escalated).toBe(1);

    const afterBreach = await l1.get(`/grievances/${created.id}`);
    expect(afterBreach.body.grievance.level).toBe(3);
    expect(afterBreach.body.grievance.status).toBe('Under review');
    expect(afterBreach.body.grievance.breachedAt).toBeTruthy();

    // No further escalation after breach
    await setFixedClock(adminPool, '2027-01-12T10:00:00+05:30');
    const tick4 = await runWorkerTick(appPool);
    expect(tick4.escalated).toBe(0);

    const { rows: escRows } = await adminPool.query(
      'SELECT from_level, to_level FROM escalations WHERE grievance_id = $1 ORDER BY from_level',
      [created.id]
    );
    expect(escRows).toEqual([
      { from_level: 1, to_level: 2 },
      { from_level: 2, to_level: 3 },
      { from_level: 3, to_level: null }
    ]);

    const { rows: assignRows } = await adminPool.query(
      'SELECT level, outcome, ended_at FROM assignments WHERE grievance_id = $1 ORDER BY id',
      [created.id]
    );
    expect(assignRows.map((r) => ({ level: r.level, outcome: r.outcome }))).toEqual([
      { level: 1, outcome: 'missed' },
      { level: 2, outcome: 'missed' },
      { level: 3, outcome: 'missed' }
    ]);

    const { rows: outboxRows } = await adminPool.query(
      "SELECT channel, event FROM outbox WHERE grievance_id = $1 AND event IN ('grievance.escalate', 'grievance.breach') ORDER BY id",
      [created.id]
    );
    expect(outboxRows.length).toBe(6);
    expect(outboxRows.filter((r) => r.channel === 'email').length).toBe(3);
    expect(outboxRows.filter((r) => r.channel === 'inapp').length).toBe(3);

    const { rows: auditRows } = await adminPool.query(
      "SELECT action, actor_id FROM audit_log WHERE id > $2 AND entity = 'grievance' AND entity_id = $1 AND action IN ('grievance.escalate', 'grievance.breach') ORDER BY id",
      [String(created.id), startAuditId]
    );
    expect(auditRows).toEqual([
      { action: 'grievance.escalate', actor_id: null },
      { action: 'grievance.escalate', actor_id: null },
      { action: 'grievance.breach', actor_id: null }
    ]);
  });

  it('escalates Submitted grievance when ack_due_at passes and clears ack_due_at', async () => {
    const { agent: contractor } = await loginAs(app, 'asha@apexroads.example');
    const created = await raiseGrievance(contractor);

    // Ack due is Tue 8 Dec 18:00:00; jump to 18:00:01
    await setFixedClock(adminPool, '2026-12-08T18:00:01+05:30');
    const res = await escalateIfDue(appPool, created.id);
    expect(res.escalated).toBe(true);
    expect(res.fromLevel).toBe(1);
    expect(res.toLevel).toBe(2);

    const { rows } = await adminPool.query(
      'SELECT status, level, ack_due_at FROM grievances WHERE id = $1',
      [created.id]
    );
    expect(rows[0].status).toBe('Submitted');
    expect(rows[0].level).toBe(2);
    expect(rows[0].ack_due_at).toBeNull();
  });

  it('guarantees exactly one escalation with two concurrent workers and after restart', async () => {
    const { agent: contractor } = await loginAs(app, 'asha@apexroads.example');
    const created = await raiseGrievance(contractor);

    await setFixedClock(adminPool, '2026-12-08T18:05:00+05:30');
    const [r1, r2] = await Promise.all([runWorkerTick(appPool), runWorkerTick(appPool)]);
    expect(r1.escalated + r2.escalated).toBe(1);

    // Simulate worker restart running another tick immediately
    const r3 = await runWorkerTick(appPool);
    expect(r3.escalated).toBe(0);

    const { rows: escRows } = await adminPool.query(
      'SELECT * FROM escalations WHERE grievance_id = $1',
      [created.id]
    );
    expect(escRows).toHaveLength(1);
  });

  it('refuses a late officer action when grievance is already overdue and escalates it', async () => {
    const { agent: contractor } = await loginAs(app, 'asha@apexroads.example');
    const { agent: l1 } = await loginAs(app, 'l1.pkg1@client.example');
    const { agent: l2 } = await loginAs(app, 'l2.director@client.example');

    const created = await raiseGrievance(contractor);

    // Past ack_due_at, worker has NOT run yet; L1 tries to acknowledge
    await setFixedClock(adminPool, '2026-12-08T18:01:00+05:30');
    const lateAck = await l1.post(`/grievances/${created.id}/acknowledge`).send({});
    expect(lateAck.status).toBe(409);
    expect(lateAck.body.error).toBe('overdue_escalated');

    // Grievance is now at L2, so L2 can acknowledge
    const l2Ack = await l2.post(`/grievances/${created.id}/acknowledge`).send({});
    expect(l2Ack.status).toBe(200);
    expect(l2Ack.body.grievance.level).toBe(2);
  });

  it('enforces DEV_MODE=false (404) and admin-only access on test-clock API', async () => {
    const prodApp = createApp({ pool: appPool, loginRateLimiter, devMode: false });
    const { agent: adminProd } = await loginAs(prodApp, 'admin@client.example');
    const prodGet = await adminProd.get('/admin/clock');
    expect(prodGet.status).toBe(404);

    const { agent: contractor } = await loginAs(app, 'asha@apexroads.example');
    const contractorGet = await contractor.get('/admin/clock');
    expect(contractorGet.status).toBe(403);

    const unauth = await request(app).get('/admin/clock');
    expect(unauth.status).toBe(401);
  });

  it('allows admin to read, set, jump, and move test clock backwards with a warning', async () => {
    const { agent: admin } = await loginAs(app, 'admin@client.example');

    const initial = await admin.get('/admin/clock');
    expect(initial.status).toBe(200);
    expect(initial.body.isTestClock).toBe(true);

    const setRes = await admin.put('/admin/clock').send({ clockAt: '2026-12-19T10:00:00+05:30' });
    expect(setRes.status).toBe(200);
    expect(setRes.body.movedBackwards).toBe(false);
    expectIstIsoNear(setRes.body.clockAt, '2026-12-19T10:00:00+05:30');

    const jumpRes = await admin.put('/admin/clock').send({ jumpDays: 2, jumpHours: 3 });
    expect(jumpRes.status).toBe(200);
    expect(jumpRes.body.movedBackwards).toBe(false);
    expectIstIsoNear(jumpRes.body.clockAt, '2026-12-21T13:00:00+05:30');

    const backRes = await admin.put('/admin/clock').send({ clockAt: '2026-12-10T09:00:00+05:30' });
    expect(backRes.status).toBe(200);
    expect(backRes.body.movedBackwards).toBe(true);
    expect(backRes.body.warning).toBeTruthy();
    expectIstIsoNear(backRes.body.clockAt, '2026-12-10T09:00:00+05:30');
  });
});
