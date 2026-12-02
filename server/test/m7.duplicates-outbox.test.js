import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { closePools, getAdminPool, getAppPool } from '../src/db/pool.js';
import { setupDatabase } from '../src/db/setup.js';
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

describe('M7 duplicates (pg_trgm), link flow, outbox, and notifications API', () => {
  let adminPool;
  let appPool;
  let loginRateLimiter;
  let app;
  let pkg1Id;
  let pkg2Id;

  beforeAll(async () => {
    await setupDatabase();
    adminPool = getAdminPool();
    appPool = getAppPool();
    loginRateLimiter = createLoginRateLimiter();
    app = createApp({ pool: appPool, loginRateLimiter, devMode: true });

    const { rows: pkgRows } = await adminPool.query(
      "SELECT id, code FROM packages WHERE code IN ('PKG-1', 'PKG-2') ORDER BY code"
    );
    pkg1Id = pkgRows.find((r) => r.code === 'PKG-1').id;
    pkg2Id = pkgRows.find((r) => r.code === 'PKG-2').id;
  });

  beforeEach(async () => {
    loginRateLimiter.reset();
    await setFixedClock(adminPool, '2026-11-01T10:00:00+05:30');
    await adminPool.query(
      `TRUNCATE sessions, messages, attachments, internal_notes, internal_attachments,
       assignments, escalations, outbox, grievances RESTART IDENTITY CASCADE`
    );
  });

  afterAll(async () => {
    await setFixedClock(adminPool, '2026-12-04T17:00:00+05:30');
    await closePools();
  });

  it('detects duplicates by pg_trgm within 30 calendar days (day 30 flagged, day 31 not) and isolates by company/package/category', async () => {
    const { agent: apexAsha } = await loginAs(app, 'asha@apexroads.example');
    const { agent: bharatNeha } = await loginAs(app, 'neha@bharatinfra.example');
    const { agent: l1 } = await loginAs(app, 'l1.pkg1@client.example');

    const createRes = await apexAsha.post('/grievances').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'IPC-14 payment pending beyond 30 days',
      description: 'Certified bill IPC-14 has not been paid.'
    });
    expect(createRes.status).toBe(201);
    const original = createRes.body.grievance;

    // Non-contractors cannot call check-duplicates; unauthenticated gets 401
    const unauthRes = await request(app).post('/grievances/check-duplicates').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'IPC-14 payment pending'
    });
    expect(unauthRes.status).toBe(401);

    const officerRes = await l1.post('/grievances/check-duplicates').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'IPC-14 payment pending'
    });
    expect(officerRes.status).toBe(403);

    // Same company, package, category, similar subject on day 0 -> flagged
    const day0Res = await apexAsha.post('/grievances/check-duplicates').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'IPC-14 payment pending delay'
    });
    expect(day0Res.status).toBe(200);
    expect(day0Res.body.duplicates.length).toBe(1);
    expect(day0Res.body.duplicates[0].id).toBe(original.id);
    expect(day0Res.body.duplicates[0].number).toBe(original.number);
    expect(day0Res.body.duplicates[0].similarity).toBeGreaterThanOrEqual(0.4);

    // Different package -> not flagged
    const diffPkgRes = await apexAsha.post('/grievances/check-duplicates').send({
      packageId: pkg2Id,
      category: 'payment delay',
      subject: 'IPC-14 payment pending delay'
    });
    expect(diffPkgRes.status).toBe(200);
    expect(diffPkgRes.body.duplicates).toEqual([]);

    // Different category -> not flagged
    const diffCatRes = await apexAsha.post('/grievances/check-duplicates').send({
      packageId: pkg1Id,
      category: 'utility shifting',
      subject: 'IPC-14 payment pending delay'
    });
    expect(diffCatRes.status).toBe(200);
    expect(diffCatRes.body.duplicates).toEqual([]);

    // Dissimilar subject -> not flagged
    const diffSubjRes = await apexAsha.post('/grievances/check-duplicates').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'Completely unrelated drainage culvert query'
    });
    expect(diffSubjRes.status).toBe(200);
    expect(diffSubjRes.body.duplicates).toEqual([]);

    // Other company -> never flagged
    const otherCompanyRes = await bharatNeha.post('/grievances/check-duplicates').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'IPC-14 payment pending delay'
    });
    expect(otherCompanyRes.status).toBe(200);
    expect(otherCompanyRes.body.duplicates).toEqual([]);

    // Day 30 (2026-12-01 18:00 IST) -> still flagged
    await setFixedClock(adminPool, '2026-12-01T18:00:00+05:30');
    const day30Res = await apexAsha.post('/grievances/check-duplicates').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'IPC-14 payment pending delay'
    });
    expect(day30Res.status).toBe(200);
    expect(day30Res.body.duplicates.map((d) => d.id)).toContain(original.id);

    // Day 31 (2026-12-02 10:00 IST) -> NOT flagged
    await setFixedClock(adminPool, '2026-12-02T10:00:00+05:30');
    const day31Res = await apexAsha.post('/grievances/check-duplicates').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'IPC-14 payment pending delay'
    });
    expect(day31Res.status).toBe(200);
    expect(day31Res.body.duplicates).toEqual([]);
  });

  it('supports link-note flow (with 404 isolation) and requires reason when raising anyway', async () => {
    const { agent: apexAsha } = await loginAs(app, 'asha@apexroads.example');
    const { agent: bharatNeha } = await loginAs(app, 'neha@bharatinfra.example');

    const createRes = await apexAsha.post('/grievances').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'IPC-14 payment pending beyond 30 days',
      description: 'Original bill grievance.'
    });
    expect(createRes.status).toBe(201);
    const original = createRes.body.grievance;

    // Link note on own-company grievance
    const linkRes = await apexAsha.post(`/grievances/${original.id}/link-note`).send({
      body: 'Adding follow-up reminder for IPC-14 instead of raising duplicate.'
    });
    expect(linkRes.status).toBe(201);
    expect(linkRes.body.message.kind).toBe('link_note');

    // Other company gets 404 on link-note
    const otherLinkRes = await bharatNeha.post(`/grievances/${original.id}/link-note`).send({
      body: 'Trying to link to another company grievance.'
    });
    expect(otherLinkRes.status).toBe(404);

    // Raise anyway with confirmDuplicates=true but no duplicateReason -> 400
    const missingReasonRes = await apexAsha.post('/grievances').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'IPC-14 payment pending follow up',
      description: 'Separate escalation item.',
      confirmDuplicates: true
    });
    expect(missingReasonRes.status).toBe(400);

    // Raise anyway with duplicateReason and linkedTo -> 201
    const raiseAnywayRes = await apexAsha.post('/grievances').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'IPC-14 payment pending follow up',
      description: 'Separate escalation item for interest claim.',
      confirmDuplicates: true,
      duplicateReason: 'Covers separate interest claim not in original IPC-14.',
      linkedTo: original.id
    });
    expect(raiseAnywayRes.status).toBe(201);
    expect(raiseAnywayRes.body.grievance.linkedTo).toBe(original.id);

    const { rows: auditRows } = await adminPool.query(
      "SELECT action, new FROM audit_log WHERE entity = 'grievance' AND entity_id = $1 ORDER BY id DESC LIMIT 1",
      [String(raiseAnywayRes.body.grievance.id)]
    );
    expect(auditRows[0].action).toBe('grievance.create');
    expect(auditRows[0].new.duplicateReason).toBe(
      'Covers separate interest claim not in original IPC-14.'
    );
  });

  it('writes one email and one inapp outbox row per recipient for every status change and auto-close', async () => {
    await setFixedClock(adminPool, '2026-12-04T17:00:00+05:30');
    const { agent: asha, user: ashaUser } = await loginAs(app, 'asha@apexroads.example');
    const { user: vikramUser } = await loginAs(app, 'vikram@apexroads.example');
    const { agent: l1, user: l1User } = await loginAs(app, 'l1.pkg1@client.example');

    const createRes = await asha.post('/grievances').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'IPC-20 payment withheld',
      description: 'Testing outbox rows on every status change.'
    });
    expect(createRes.status).toBe(201);
    const g = createRes.body.grievance;

    // 1. acknowledge (by L1 -> notifies Apex contractor users: Asha + Vikram)
    expect((await l1.post(`/grievances/${g.id}/acknowledge`).send({})).status).toBe(200);
    // 2. start-review (by L1 -> notifies Asha + Vikram)
    expect((await l1.post(`/grievances/${g.id}/start-review`).send({})).status).toBe(200);
    // 3. ask (by L1 -> notifies Asha + Vikram)
    expect((await l1.post(`/grievances/${g.id}/ask`).send({ message: 'Share bank advice.' })).status).toBe(200);
    // 4. reply (by Asha -> notifies L1 + Vikram)
    expect((await asha.post(`/grievances/${g.id}/reply`).send({ message: 'Attached bank advice.' })).status).toBe(200);
    // 5. resolve (by L1 -> notifies Asha + Vikram)
    expect((await l1.post(`/grievances/${g.id}/resolve`).send({ resolutionText: 'Cleared.' })).status).toBe(200);
    // 6. dispute (by Asha -> notifies L1 + Vikram)
    expect((await asha.post(`/grievances/${g.id}/dispute`).send({ reason: 'Short paid.' })).status).toBe(200);
    // 7. start-review (by L1 -> notifies Asha + Vikram)
    expect((await l1.post(`/grievances/${g.id}/start-review`).send({})).status).toBe(200);
    // 8. resolve (by L1 -> notifies Asha + Vikram)
    expect((await l1.post(`/grievances/${g.id}/resolve`).send({ resolutionText: 'Balance cleared.' })).status).toBe(200);
    // 9. accept (by Asha -> notifies L1 + Vikram)
    expect((await asha.post(`/grievances/${g.id}/accept`).send({})).status).toBe(200);

    const { rows: outboxRows } = await adminPool.query(
      'SELECT recipient_id, channel, event FROM outbox WHERE grievance_id = $1 ORDER BY id',
      [g.id]
    );

    const events = [
      'grievance.acknowledge',
      'grievance.start_review',
      'grievance.ask',
      'grievance.reply',
      'grievance.resolve',
      'grievance.dispute',
      'grievance.accept'
    ];
    for (const ev of events) {
      const evRows = outboxRows.filter((r) => r.event === ev);
      const emailCount = evRows.filter((r) => r.channel === 'email').length;
      const inappCount = evRows.filter((r) => r.channel === 'inapp').length;
      expect(emailCount).toBeGreaterThan(0);
      expect(emailCount).toBe(inappCount);
    }

    // L1 received notifications for contractor actions (reply, dispute, accept)
    const l1Inapp = outboxRows.filter(
      (r) => r.recipient_id === l1User.id && r.channel === 'inapp'
    );
    expect(l1Inapp.map((r) => r.event)).toEqual([
      'grievance.reply',
      'grievance.dispute',
      'grievance.accept'
    ]);

    // Asha received notifications for officer actions
    const ashaInapp = outboxRows.filter(
      (r) => r.recipient_id === ashaUser.id && r.channel === 'inapp'
    );
    expect(ashaInapp.length).toBe(6);

    // Vikram received notifications for all 9 transitions
    const vikramInapp = outboxRows.filter(
      (r) => r.recipient_id === vikramUser.id && r.channel === 'inapp'
    );
    expect(vikramInapp.length).toBe(9);

    // Also verify autoCloseExpiredResolved writes outbox rows
    const create2 = await asha.post('/grievances').send({
      packageId: pkg1Id,
      category: 'other',
      subject: 'Auto-close outbox check',
      description: 'Testing auto-close outbox.'
    });
    const g2 = create2.body.grievance;
    await l1.post(`/grievances/${g2.id}/acknowledge`).send({});
    await l1.post(`/grievances/${g2.id}/start-review`).send({});
    await l1.post(`/grievances/${g2.id}/resolve`).send({ resolutionText: 'Done.' });

    // Jump past 10-working-day dispute window
    await setFixedClock(adminPool, '2027-01-10T10:00:00+05:30');
    const closedCount = await autoCloseExpiredResolved(appPool);
    expect(closedCount).toBe(1);

    const { rows: autoCloseOutbox } = await adminPool.query(
      "SELECT recipient_id, channel FROM outbox WHERE grievance_id = $1 AND event = 'grievance.auto_close'",
      [g2.id]
    );
    expect(autoCloseOutbox.filter((r) => r.channel === 'email').length).toBe(3);
    expect(autoCloseOutbox.filter((r) => r.channel === 'inapp').length).toBe(3);
  });

  it('serves GET /notifications scoped to signed-in user and marks notifications read via POST /notifications/read', async () => {
    await setFixedClock(adminPool, '2026-12-04T17:00:00+05:30');
    const { agent: asha } = await loginAs(app, 'asha@apexroads.example');
    const { agent: neha } = await loginAs(app, 'neha@bharatinfra.example');
    const { agent: l1 } = await loginAs(app, 'l1.pkg1@client.example');

    const createRes = await asha.post('/grievances').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'Notification API test',
      description: 'Check GET /notifications and POST /notifications/read.'
    });
    const g = createRes.body.grievance;

    await l1.post(`/grievances/${g.id}/acknowledge`).send({});
    await l1.post(`/grievances/${g.id}/start-review`).send({});

    // Unauthenticated -> 401
    expect((await request(app).get('/notifications')).status).toBe(401);

    // Other company contractor (Neha) sees 0 notifications
    const nehaNotif = await neha.get('/notifications');
    expect(nehaNotif.status).toBe(200);
    expect(nehaNotif.body.notifications).toEqual([]);
    expect(nehaNotif.body.unreadCount).toBe(0);

    // Asha sees her 2 in-app notifications
    const ashaNotif = await asha.get('/notifications');
    expect(ashaNotif.status).toBe(200);
    expect(ashaNotif.body.notifications.length).toBe(2);
    expect(ashaNotif.body.unreadCount).toBe(2);
    expect(ashaNotif.body.notifications[0].grievanceNumber).toBe(g.number);
    expect(ashaNotif.body.notifications.every((n) => n.readAt === null)).toBe(true);

    // Neha cannot mark Asha's notifications as read
    const ashaIds = ashaNotif.body.notifications.map((n) => n.id);
    const nehaReadRes = await neha.post('/notifications/read').send({ ids: [ashaIds[0]] });
    expect(nehaReadRes.status).toBe(200);
    expect(nehaReadRes.body.updated).toBe(0);

    // Asha marks the first notification as read
    await setFixedClock(adminPool, '2026-12-05T11:00:00+05:30');
    const readOneRes = await asha.post('/notifications/read').send({ ids: [ashaIds[0]] });
    expect(readOneRes.status).toBe(200);
    expect(readOneRes.body.updated).toBe(1);

    const unreadRes = await asha.get('/notifications?unreadOnly=true');
    expect(unreadRes.status).toBe(200);
    expect(unreadRes.body.notifications.length).toBe(1);
    expect(unreadRes.body.unreadCount).toBe(1);

    // Asha marks all remaining notifications as read
    const readAllRes = await asha.post('/notifications/read').send({});
    expect(readAllRes.status).toBe(200);
    expect(readAllRes.body.updated).toBe(1);

    const afterAllRes = await asha.get('/notifications?unreadOnly=true');
    expect(afterAllRes.status).toBe(200);
    expect(afterAllRes.body.notifications).toEqual([]);
    expect(afterAllRes.body.unreadCount).toBe(0);
  });
});
