import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { closePools, getAdminPool, getAppPool } from '../src/db/pool.js';
import { setupDatabase } from '../src/db/setup.js';
import { toIstDateTime } from '../src/domain/clock.js';
import {
  ACTIVE_VARIANT,
  VARIANT_A_THRESHOLD,
  determineInitialLevel,
  getNextEscalationLevel
} from '../src/domain/variant/index.js';
import { runWorkerTick } from '../src/jobs/worker.js';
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

function expectIstIso(actualIso, expectedIstIso) {
  expect(toIstDateTime(actualIso).toMillis()).toBe(toIstDateTime(expectedIstIso).toMillis());
}

describe('M9 Variant A (provisional): domain unit tests', () => {
  it('routes strictly over 25,00,000 to Level 2 and <= 25,00,000 or empty to Level 1', () => {
    expect(ACTIVE_VARIANT).toBe('A');
    expect(VARIANT_A_THRESHOLD).toBe(2500000);

    expect(determineInitialLevel({ amount: null })).toBe(1);
    expect(determineInitialLevel({ amount: undefined })).toBe(1);
    expect(determineInitialLevel({ amount: '' })).toBe(1);
    expect(determineInitialLevel({ amount: 0 })).toBe(1);
    expect(determineInitialLevel({ amount: 2500000 })).toBe(1);
    expect(determineInitialLevel({ amount: '2500000' })).toBe(1);
    expect(determineInitialLevel({ amount: '2500000.00' })).toBe(1);

    expect(determineInitialLevel({ amount: 2500000.01 })).toBe(2);
    expect(determineInitialLevel({ amount: 2500001 })).toBe(2);
    expect(determineInitialLevel({ amount: '2500001' })).toBe(2);
    expect(determineInitialLevel({ amount: 10000000 })).toBe(2);
  });

  it('returns next escalation level 1 -> 2 -> 3 -> null', () => {
    expect(getNextEscalationLevel({ currentLevel: 1 })).toBe(2);
    expect(getNextEscalationLevel({ currentLevel: 2 })).toBe(3);
    expect(getNextEscalationLevel({ currentLevel: 3 })).toBeNull();
  });
});

describe('M9 Variant A (provisional): integration tests against PostgreSQL', () => {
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

  async function raiseWithAmount(contractorAgent, amount, subject) {
    const res = await contractorAgent.post('/grievances').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject,
      description: 'Variant A boundary check grievance.',
      amount
    });
    expect(res.status).toBe(201);
    return res.body.grievance;
  }

  it('starts at Level 1 for exact 25,00,000 and Level 2 for 25,00,001 (skipping L1 in assignments)', async () => {
    const { agent: contractor } = await loginAs(app, 'asha@apexroads.example');

    const atThreshold = await raiseWithAmount(contractor, 2500000, 'Exact 25 lakh boundary');
    expect(atThreshold.level).toBe(1);
    expectIstIso(atThreshold.ackDueAt, '2026-12-08T18:00:00+05:30');
    expectIstIso(atThreshold.currentDueAt, '2026-12-16T18:00:00+05:30');

    const { rows: l1DbRows } = await adminPool.query(
      'SELECT l1_id, l2_id, l3_id FROM grievances WHERE id = $1',
      [atThreshold.id]
    );
    expect(l1DbRows[0].l1_id).toBeTypeOf('number');

    const { rows: l1Assignments } = await adminPool.query(
      'SELECT level, officer_id FROM assignments WHERE grievance_id = $1 ORDER BY id ASC',
      [atThreshold.id]
    );
    expect(l1Assignments).toHaveLength(1);
    expect(l1Assignments[0].level).toBe(1);
    expect(l1Assignments[0].officer_id).toBe(l1DbRows[0].l1_id);

    const overThreshold = await raiseWithAmount(contractor, 2500001, 'Over 25 lakh boundary');
    expect(overThreshold.level).toBe(2);
    expect(overThreshold.ackDueAt).toBeNull();
    expectIstIso(overThreshold.originalDueAt, '2026-12-11T18:00:00+05:30');
    expectIstIso(overThreshold.currentDueAt, '2026-12-11T18:00:00+05:30');

    const { rows: l2DbRows } = await adminPool.query(
      'SELECT l1_id, l2_id, l3_id FROM grievances WHERE id = $1',
      [overThreshold.id]
    );
    expect(l2DbRows[0].l1_id).toBeNull();

    const { rows: l2Assignments } = await adminPool.query(
      'SELECT level, officer_id FROM assignments WHERE grievance_id = $1 ORDER BY id ASC',
      [overThreshold.id]
    );
    expect(l2Assignments).toHaveLength(1);
    expect(l2Assignments[0].level).toBe(2);
    expect(l2Assignments[0].officer_id).toBe(l2DbRows[0].l2_id);
  });

  it('excludes L1 officer and lets L2 officer handle full workflow including dispute reopen at Level 2', async () => {
    const { agent: contractor } = await loginAs(app, 'asha@apexroads.example');
    const { agent: l1 } = await loginAs(app, 'l1.pkg1@client.example');
    const { agent: l2 } = await loginAs(app, 'l2.director@client.example');

    const g = await raiseWithAmount(contractor, 2500000.01, 'High value claim');
    expect(g.level).toBe(2);

    const l1Detail = await l1.get(`/grievances/${g.id}`);
    expect(l1Detail.status).toBe(403);

    const l1Ack = await l1
      .post(`/grievances/${g.id}/acknowledge`)
      .send({ version: g.version });
    expect(l1Ack.status).toBe(403);

    const l1Queue = await l1.get('/grievances?tab=action');
    expect(l1Queue.status).toBe(200);
    expect(l1Queue.body.grievances.some((row) => row.id === g.id)).toBe(false);

    const l2Queue = await l2.get('/grievances?tab=action');
    expect(l2Queue.status).toBe(200);
    const queued = l2Queue.body.grievances.find((row) => row.id === g.id);
    expect(queued).toBeDefined();
    expect(queued.canAct).toBe(true);

    const ack = await l2
      .post(`/grievances/${g.id}/acknowledge`)
      .send({ version: g.version });
    expect(ack.status).toBe(200);
    expect(ack.body.grievance.status).toBe('Acknowledged');
    expect(ack.body.grievance.level).toBe(2);

    const review = await l2
      .post(`/grievances/${g.id}/start-review`)
      .send({ version: ack.body.grievance.version });
    expect(review.status).toBe(200);

    const resolved = await l2
      .post(`/grievances/${g.id}/resolve`)
      .send({
        resolutionText: 'Approved at Level 2.',
        version: review.body.grievance.version
      });
    expect(resolved.status).toBe(200);
    expect(resolved.body.grievance.status).toBe('Resolved');

    await setFixedClock(adminPool, '2026-12-08T10:00:00+05:30');
    const disputed = await contractor
      .post(`/grievances/${g.id}/dispute`)
      .send({
        reason: 'Partial settlement only.',
        version: resolved.body.grievance.version
      });
    expect(disputed.status).toBe(200);
    expect(disputed.body.grievance.status).toBe('Reopened');
    expect(disputed.body.grievance.level).toBe(2);
    expect(disputed.body.grievance.cycle).toBe(2);
    // 5 working days from Tue 8 Dec: 9, 10, 11, (12 Sat2, 13 Sun, 14 Hol), 15, 16 -> Wed 16 Dec 18:00
    expectIstIso(disputed.body.grievance.currentDueAt, '2026-12-16T18:00:00+05:30');
  });

  it('escalates a Level-2-starting grievance directly from L2 -> L3 -> Breached with no L1 history', async () => {
    const { agent: contractor } = await loginAs(app, 'asha@apexroads.example');
    const g = await raiseWithAmount(contractor, 3500000, 'Escalating high value claim');
    expect(g.level).toBe(2);

    await setFixedClock(adminPool, '2026-12-15T10:00:00+05:30');
    await runWorkerTick(appPool);

    const { rows: afterL3Rows } = await adminPool.query(
      'SELECT level, current_due_at, breached_at FROM grievances WHERE id = $1',
      [g.id]
    );
    expect(afterL3Rows[0].level).toBe(3);
    expect(afterL3Rows[0].breached_at).toBeNull();
    expectIstIso(afterL3Rows[0].current_due_at, '2026-12-21T18:00:00+05:30');

    const { rows: escRows1 } = await adminPool.query(
      'SELECT from_level, to_level FROM escalations WHERE grievance_id = $1 ORDER BY id ASC',
      [g.id]
    );
    expect(escRows1).toEqual([{ from_level: 2, to_level: 3 }]);

    const { rows: assignRows1 } = await adminPool.query(
      'SELECT level, outcome FROM assignments WHERE grievance_id = $1 ORDER BY id ASC',
      [g.id]
    );
    expect(assignRows1).toEqual([
      { level: 2, outcome: 'missed' },
      { level: 3, outcome: null }
    ]);

    await setFixedClock(adminPool, '2026-12-22T10:00:00+05:30');
    await runWorkerTick(appPool);

    const { rows: afterBreachRows } = await adminPool.query(
      'SELECT level, status, breached_at FROM grievances WHERE id = $1',
      [g.id]
    );
    expect(afterBreachRows[0].level).toBe(3);
    expect(afterBreachRows[0].status).toBe('Submitted');
    expect(afterBreachRows[0].breached_at).not.toBeNull();

    const { rows: escRows2 } = await adminPool.query(
      'SELECT from_level, to_level FROM escalations WHERE grievance_id = $1 ORDER BY id ASC',
      [g.id]
    );
    expect(escRows2).toEqual([
      { from_level: 2, to_level: 3 },
      { from_level: 3, to_level: null }
    ]);
  });
});
