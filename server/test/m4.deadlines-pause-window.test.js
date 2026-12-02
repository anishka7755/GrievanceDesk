import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { closePools, getAdminPool, getAppPool } from '../src/db/pool.js';
import { setupDatabase } from '../src/db/setup.js';
import { toIstDateTime } from '../src/domain/clock.js';
import { createLoginRateLimiter } from '../src/middleware/auth.js';
import { autoCloseExpiredResolved } from '../src/services/grievanceService.js';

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

describe('M4 deadlines, pause/resume, dispute/accept, and auto-close window', () => {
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
    app = createApp({ pool: appPool, loginRateLimiter });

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

  it('persists L1 ack (2 wd) and resolve (7 wd) deadlines and sets ackedAt on acknowledge', async () => {
    const { agent: contractor } = await loginAs(app, 'asha@apexroads.example');
    const { agent: l1 } = await loginAs(app, 'l1.pkg1@client.example');

    const created = await raiseGrievance(contractor);
    expect(created.level).toBe(1);
    expect(created.startDate).toBe('2026-12-04');
    expectIstIso(created.ackDueAt, '2026-12-08T18:00:00+05:30');
    expectIstIso(created.originalDueAt, '2026-12-16T18:00:00+05:30');
    expectIstIso(created.currentDueAt, '2026-12-16T18:00:00+05:30');

    await setFixedClock(adminPool, '2026-12-08T11:00:00+05:30');
    const ackRes = await l1.post(`/grievances/${created.id}/acknowledge`).send({});
    expect(ackRes.status).toBe(200);
    expect(ackRes.body.grievance.status).toBe('Acknowledged');
    expectIstIsoNear(ackRes.body.grievance.ackedAt, '2026-12-08T11:00:00+05:30');
  });

  it('handles P2 pause example (k=2): shifts currentDueAt Wed 16 -> Fri 18 Dec while keeping originalDueAt', async () => {
    const { agent: contractor } = await loginAs(app, 'asha@apexroads.example');
    const { agent: l1 } = await loginAs(app, 'l1.pkg1@client.example');

    const g = await raiseGrievance(contractor);

    await setFixedClock(adminPool, '2026-12-08T11:00:00+05:30');
    expect((await l1.post(`/grievances/${g.id}/acknowledge`).send({})).status).toBe(200);
    expect((await l1.post(`/grievances/${g.id}/start-review`).send({})).status).toBe(200);

    const askRes = await l1
      .post(`/grievances/${g.id}/ask`)
      .send({ message: 'Please attach signed measurement sheet.' });
    expect(askRes.status).toBe(200);
    expect(askRes.body.grievance.status).toBe('Awaiting contractor');
    expectIstIsoNear(askRes.body.grievance.pausedAt, '2026-12-08T11:00:00+05:30');

    await setFixedClock(adminPool, '2026-12-10T11:00:00+05:30');
    const replyRes = await contractor
      .post(`/grievances/${g.id}/reply`)
      .send({ message: 'Attached signed measurement sheet.' });
    expect(replyRes.status).toBe(200);
    const updated = replyRes.body.grievance;
    expect(updated.status).toBe('Under review');
    expect(updated.pausedAt).toBeNull();
    expectIstIso(updated.originalDueAt, '2026-12-16T18:00:00+05:30');
    expectIstIso(updated.currentDueAt, '2026-12-18T18:00:00+05:30');

    const { rows: assignRows } = await adminPool.query(
      'SELECT due_at, original_due_at FROM assignments WHERE grievance_id = $1 AND ended_at IS NULL',
      [g.id]
    );
    expect(assignRows).toHaveLength(1);
    expectIstIso(assignRows[0].original_due_at, '2026-12-16T18:00:00+05:30');
    expectIstIso(assignRows[0].due_at, '2026-12-18T18:00:00+05:30');
  });

  it('handles pause edge cases: same day k=0, across holiday, cumulative two pauses, and 409 outside Under review', async () => {
    const { agent: contractor } = await loginAs(app, 'asha@apexroads.example');
    const { agent: l1 } = await loginAs(app, 'l1.pkg1@client.example');

    const g = await raiseGrievance(contractor);

    // Pause refused before Under review
    const badAsk = await l1.post(`/grievances/${g.id}/ask`).send({ message: 'Too early' });
    expect(badAsk.status).toBe(409);

    await setFixedClock(adminPool, '2026-12-08T10:00:00+05:30');
    await l1.post(`/grievances/${g.id}/acknowledge`).send({});
    await l1.post(`/grievances/${g.id}/start-review`).send({});

    // Same start day pause/reply -> k = 0
    await l1.post(`/grievances/${g.id}/ask`).send({ message: 'Quick check' });
    await setFixedClock(adminPool, '2026-12-08T16:00:00+05:30');
    const sameDayReply = await contractor.post(`/grievances/${g.id}/reply`).send({ message: 'Done' });
    expect(sameDayReply.status).toBe(200);
    expectIstIso(sameDayReply.body.grievance.currentDueAt, '2026-12-16T18:00:00+05:30');

    // Pause across weekend + Monday holiday (Fri 11 Dec 17:00 -> Tue 15 Dec 10:00 => k = 1)
    await setFixedClock(adminPool, '2026-12-11T17:00:00+05:30');
    expect((await l1.post(`/grievances/${g.id}/ask`).send({ message: 'Need invoice copy' })).status).toBe(200);

    await setFixedClock(adminPool, '2026-12-15T10:00:00+05:30');
    const holidayReply = await contractor
      .post(`/grievances/${g.id}/reply`)
      .send({ message: 'Invoice attached' });
    expect(holidayReply.status).toBe(200);
    // Wed 16 Dec + 1 wd = Thu 17 Dec
    expectIstIso(holidayReply.body.grievance.currentDueAt, '2026-12-17T18:00:00+05:30');

    // Second pause: Tue 15 Dec 11:00 -> Thu 17 Dec 11:00 => k = 2 (cumulative +3 wd total -> Mon 21 Dec)
    await setFixedClock(adminPool, '2026-12-15T11:00:00+05:30');
    expect((await l1.post(`/grievances/${g.id}/ask`).send({ message: 'One more document' })).status).toBe(200);

    await setFixedClock(adminPool, '2026-12-17T11:00:00+05:30');
    const secondReply = await contractor
      .post(`/grievances/${g.id}/reply`)
      .send({ message: 'Uploaded final doc' });
    expect(secondReply.status).toBe(200);
    // Thu 17 Dec + 2 wd (18 Fri, 19 Sat working) = Sat 19 Dec 18:00
    expectIstIso(secondReply.body.grievance.currentDueAt, '2026-12-19T18:00:00+05:30');
    expectIstIso(secondReply.body.grievance.originalDueAt, '2026-12-16T18:00:00+05:30');
  });

  it('closes grievance on contractor accept and marks assignment outcome met on resolve', async () => {
    const { agent: contractor } = await loginAs(app, 'asha@apexroads.example');
    const { agent: l1 } = await loginAs(app, 'l1.pkg1@client.example');

    const g = await raiseGrievance(contractor);
    await setFixedClock(adminPool, '2026-12-08T10:00:00+05:30');
    await l1.post(`/grievances/${g.id}/acknowledge`).send({});
    await l1.post(`/grievances/${g.id}/start-review`).send({});

    await setFixedClock(adminPool, '2026-12-15T10:00:00+05:30');
    const resolveRes = await l1
      .post(`/grievances/${g.id}/resolve`)
      .send({ resolutionText: 'IPC-12 approved and scheduled for release.' });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.grievance.status).toBe('Resolved');
    expectIstIso(resolveRes.body.grievance.disputeUntil, '2026-12-29T18:00:00+05:30');

    const { rows: assignRows } = await adminPool.query(
      'SELECT outcome, ended_at FROM assignments WHERE grievance_id = $1',
      [g.id]
    );
    expect(assignRows[0].outcome).toBe('met');
    expectIstIsoNear(assignRows[0].ended_at, '2026-12-15T10:00:00+05:30');

    await setFixedClock(adminPool, '2026-12-16T12:00:00+05:30');
    const acceptRes = await contractor.post(`/grievances/${g.id}/accept`).send({});
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.grievance.status).toBe('Closed');
    expectIstIsoNear(acceptRes.body.grievance.closedAt, '2026-12-16T12:00:00+05:30');
  });

  it('allows dispute inside 18:00:00 window boundary, reopening with new cycle and fresh deadline', async () => {
    const { agent: contractor } = await loginAs(app, 'asha@apexroads.example');
    const { agent: l1 } = await loginAs(app, 'l1.pkg1@client.example');

    const g = await raiseGrievance(contractor);
    await setFixedClock(adminPool, '2026-12-08T10:00:00+05:30');
    await l1.post(`/grievances/${g.id}/acknowledge`).send({});
    await l1.post(`/grievances/${g.id}/start-review`).send({});

    await setFixedClock(adminPool, '2026-12-15T10:00:00+05:30');
    const resolveRes = await l1
      .post(`/grievances/${g.id}/resolve`)
      .send({ resolutionText: 'Partial payment cleared.' });
    expect(resolveRes.status).toBe(200);
    expectIstIso(resolveRes.body.grievance.disputeUntil, '2026-12-29T18:00:00+05:30');

    // Just before 18:00:00 boundary (accounting for integer offset_seconds), auto-close does nothing and dispute succeeds
    await setFixedClock(adminPool, '2026-12-29T17:59:58+05:30');
    const closedCount = await autoCloseExpiredResolved(appPool);
    expect(closedCount).toBe(0);

    const disputeRes = await contractor
      .post(`/grievances/${g.id}/dispute`)
      .send({ reason: 'Retention amount was deducted in error.' });
    expect(disputeRes.status).toBe(200);

    const reopened = disputeRes.body.grievance;
    expect(reopened.status).toBe('Reopened');
    expect(reopened.cycle).toBe(2);
    expect(reopened.reopenCount).toBe(1);
    expect(reopened.level).toBe(1);
    expect(reopened.resolvedAt).toBeNull();
    expect(reopened.disputeUntil).toBeNull();
    // 7 working days from Tue 29 Dec 2026: 30, 31, Jan 1, Jan 2 (1st Sat), Jan 4, Jan 5, Jan 6
    expectIstIso(reopened.originalDueAt, '2027-01-06T18:00:00+05:30');
    expectIstIso(reopened.currentDueAt, '2027-01-06T18:00:00+05:30');

    const { rows: assignRows } = await adminPool.query(
      'SELECT cycle, level, officer_id, ended_at FROM assignments WHERE grievance_id = $1 ORDER BY cycle',
      [g.id]
    );
    expect(assignRows).toHaveLength(2);
    expect(assignRows[1].cycle).toBe(2);
    expect(assignRows[1].level).toBe(1);
    expect(assignRows[1].ended_at).toBeNull();
  });

  it('refuses dispute at 18:00:01 after window ends and auto-closes via autoCloseExpiredResolved', async () => {
    const { agent: contractor } = await loginAs(app, 'asha@apexroads.example');
    const { agent: l1 } = await loginAs(app, 'l1.pkg1@client.example');

    const g = await raiseGrievance(contractor);
    await setFixedClock(adminPool, '2026-12-08T10:00:00+05:30');
    await l1.post(`/grievances/${g.id}/acknowledge`).send({});
    await l1.post(`/grievances/${g.id}/start-review`).send({});

    await setFixedClock(adminPool, '2026-12-15T10:00:00+05:30');
    await l1
      .post(`/grievances/${g.id}/resolve`)
      .send({ resolutionText: 'Cleared in full.' });

    // Past 18:00:00 -> dispute refused (409) and auto-close closes it
    await setFixedClock(adminPool, '2026-12-29T18:00:02+05:30');
    const lateDispute = await contractor
      .post(`/grievances/${g.id}/dispute`)
      .send({ reason: 'Too late' });
    expect(lateDispute.status).toBe(409);
    expect(lateDispute.body.error).toBe('dispute_window_expired');

    const { rows: beforeAudit } = await adminPool.query(
      'SELECT COALESCE(MAX(id), 0)::bigint AS max_id FROM audit_log'
    );
    const minAuditId = Number(beforeAudit[0].max_id);

    const closedCount = await autoCloseExpiredResolved(appPool);
    expect(closedCount).toBe(1);

    // Second run is idempotent (0 closed)
    const secondRun = await autoCloseExpiredResolved(appPool);
    expect(secondRun).toBe(0);

    const getRes = await contractor.get(`/grievances/${g.id}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.grievance.status).toBe('Closed');
    expectIstIsoNear(getRes.body.grievance.closedAt, '2026-12-29T18:00:02+05:30');

    const { rows: auditRows } = await adminPool.query(
      "SELECT actor_id, action, new FROM audit_log WHERE entity_id = $1 AND action = 'grievance.auto_close' AND id > $2",
      [String(g.id), minAuditId]
    );
    expect(auditRows).toHaveLength(1);
    expect(auditRows[0].actor_id).toBeNull();
    expect(auditRows[0].new.status).toBe('Closed');
  });
});
