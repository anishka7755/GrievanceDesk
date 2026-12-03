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

describe('M8a API support: /meta, /auth/sign-in-info, list filters/tabs, detail explain & allowedActions', () => {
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

  it('serves /auth/sign-in-info with accounts only when devMode is true, and /meta when signed in', async () => {
    const devInfo = await request(app).get('/auth/sign-in-info');
    expect(devInfo.status).toBe(200);
    expect(devInfo.body.devMode).toBe(true);
    expect(devInfo.body.projectName).toBeTruthy();
    expect(devInfo.body.accounts.length).toBeGreaterThan(0);

    const prodApp = createApp({ pool: appPool, loginRateLimiter, devMode: false });
    const prodInfo = await request(prodApp).get('/auth/sign-in-info');
    expect(prodInfo.status).toBe(200);
    expect(prodInfo.body.devMode).toBe(false);
    expect(prodInfo.body.accounts).toEqual([]);

    const unauthMeta = await request(app).get('/meta');
    expect(unauthMeta.status).toBe(401);
    expect(unauthMeta.body.error).toBe('unauthorized');

    const staleMeta = await request(app)
      .get('/meta')
      .set('Cookie', 'gd_session=00000000-0000-0000-0000-000000000000');
    expect(staleMeta.status).toBe(401);
    expect(staleMeta.body.error).toBe('session_expired');

    const { agent } = await loginAs(app, 'asha@apexroads.example');
    const metaRes = await agent.get('/meta');
    expect(metaRes.status).toBe(200);
    expect(metaRes.body.projectName).toBe(devInfo.body.projectName);
    expect(metaRes.body.categories.length).toBeGreaterThan(0);
    expect(metaRes.body.packages.length).toBeGreaterThan(0);
    expect(metaRes.body.uploadLimits.maxUploadMb).toBeGreaterThan(0);
    expect(metaRes.body.devMode).toBe(true);
    expect(metaRes.body.clockBannerText).toContain('Test time:');
  });

  it('returns tabCounts, filters, timeLeftText, nextText on GET /grievances and allowedActions/deadlineExplain on GET /grievances/:id', async () => {
    const { agent: asha } = await loginAs(app, 'asha@apexroads.example');
    const { agent: rohan } = await loginAs(app, 'l1.pkg1@client.example');

    const createRes = await asha.post('/grievances').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'IPC-14 retention release delay',
      description: 'Retention release has been pending beyond certification.',
      amount: 480000,
      reference: 'IPC-14'
    });
    expect(createRes.status).toBe(201);
    const grievanceId = createRes.body.grievance.id;

    const listRes = await asha.get('/grievances');
    expect(listRes.status).toBe(200);
    expect(listRes.body.totalCount).toBe(1);
    expect(listRes.body.tabCounts.in_progress).toBe(1);
    expect(listRes.body.tabCounts.needs_reply).toBe(0);
    expect(listRes.body.grievances[0].timeLeftText).toContain('working days left');
    expect(listRes.body.grievances[0].nextText).toBe('Awaiting officer acknowledgement');

    const filteredEmpty = await asha.get('/grievances?tab=needs_reply');
    expect(filteredEmpty.status).toBe(200);
    expect(filteredEmpty.body.grievances).toHaveLength(0);

    const searchMatch = await asha.get('/grievances?q=IPC-14');
    expect(searchMatch.status).toBe(200);
    expect(searchMatch.body.grievances).toHaveLength(1);

    const detailContractor = await asha.get(`/grievances/${grievanceId}`);
    expect(detailContractor.status).toBe(200);
    expect(detailContractor.body.grievance.deadlineExplain.startDay).toBe('2026-12-09');
    expect(detailContractor.body.grievance.deadlineExplain.counted.length).toBe(7);
    expect(detailContractor.body.grievance.deadlineExplain.skipped.length).toBeGreaterThan(0);

    const replyAction = detailContractor.body.grievance.allowedActions.find(
      (a) => a.action === 'reply'
    );
    expect(replyAction.allowed).toBe(false);
    expect(replyAction.reason).toContain('Submitted');

    const ackRes = await rohan
      .post(`/grievances/${grievanceId}/acknowledge`)
      .send({ version: 1 });
    expect(ackRes.status).toBe(200);

    const startRes = await rohan
      .post(`/grievances/${grievanceId}/start-review`)
      .send({ version: 2 });
    expect(startRes.status).toBe(200);

    const askRes = await rohan
      .post(`/grievances/${grievanceId}/ask`)
      .send({ version: 3, message: 'Please attach the signed measurement sheet.' });
    expect(askRes.status).toBe(200);

    const awaitingList = await asha.get('/grievances?tab=needs_reply');
    expect(awaitingList.status).toBe(200);
    expect(awaitingList.body.tabCounts.needs_reply).toBe(1);
    expect(awaitingList.body.grievances[0].nextText).toBe('Reply with requested details');

    const detailAwaiting = await asha.get(`/grievances/${grievanceId}`);
    expect(detailAwaiting.status).toBe(200);
    expect(detailAwaiting.body.grievance.deadlineExplain.paused.length).toBe(1);
    const replyNow = detailAwaiting.body.grievance.allowedActions.find(
      (a) => a.action === 'reply'
    );
    expect(replyNow.allowed).toBe(true);
  });
});
