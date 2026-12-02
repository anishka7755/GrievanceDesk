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
  return { agent, user: res.body.user, headers: res.headers };
}

describe('M3 auth, routing copy, and status machine', () => {
  let adminPool;
  let appPool;
  let loginRateLimiter;
  let app;

  beforeAll(async () => {
    await setupDatabase();
    adminPool = getAdminPool();
    appPool = getAppPool();
    loginRateLimiter = createLoginRateLimiter();
    app = createApp({ pool: appPool, loginRateLimiter });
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

  describe('Auth, sessions, and security middleware', () => {
    it('logs in, sets HttpOnly SameSite=Lax cookie, returns /me, and logs out', async () => {
      const { agent, user, headers } = await loginAs(app, 'asha@apexroads.example');
      expect(user.role).toBe('contractor');
      expect(user.companyId).toBeGreaterThan(0);

      const setCookie = headers['set-cookie']?.join('; ') || '';
      expect(setCookie).toContain('gd_session=');
      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('SameSite=Lax');

      const meRes = await agent.get('/me');
      expect(meRes.status).toBe(200);
      expect(meRes.body.user.email).toBe('asha@apexroads.example');

      const logoutRes = await agent.post('/auth/logout');
      expect(logoutRes.status).toBe(200);

      const afterLogout = await agent.get('/me');
      expect(afterLogout.status).toBe(401);
    });

    it('rejects wrong password, inactive user, and unauthenticated /me with 401', async () => {
      const unauth = await request(app).get('/me');
      expect(unauth.status).toBe(401);

      const badPass = await request(app)
        .post('/auth/login')
        .send({ email: 'asha@apexroads.example', password: 'WrongPassword' });
      expect(badPass.status).toBe(401);

      await adminPool.query(
        "UPDATE users SET active = false WHERE email = 'vikram@apexroads.example'"
      );
      try {
        const inactiveRes = await request(app)
          .post('/auth/login')
          .send({ email: 'vikram@apexroads.example', password: DEV_PASSWORD });
        expect(inactiveRes.status).toBe(401);
      } finally {
        await adminPool.query(
          "UPDATE users SET active = true WHERE email = 'vikram@apexroads.example'"
        );
      }
    });

    it('rejects cross-origin write requests and rate-limits repeated logins', async () => {
      const crossOrigin = await request(app)
        .post('/auth/login')
        .set('Origin', 'https://evil.example')
        .send({ email: 'asha@apexroads.example', password: DEV_PASSWORD });
      expect(crossOrigin.status).toBe(403);

      const strictLimiter = createLoginRateLimiter({ maxAttempts: 2, windowMs: 60_000 });
      const limitedApp = createApp({ pool: appPool, loginRateLimiter: strictLimiter });

      const r1 = await request(limitedApp)
        .post('/auth/login')
        .send({ email: 'asha@apexroads.example', password: 'bad' });
      const r2 = await request(limitedApp)
        .post('/auth/login')
        .send({ email: 'asha@apexroads.example', password: 'bad' });
      const r3 = await request(limitedApp)
        .post('/auth/login')
        .send({ email: 'asha@apexroads.example', password: 'bad' });

      expect(r1.status).toBe(401);
      expect(r2.status).toBe(401);
      expect(r3.status).toBe(429);
      expect(r3.body.error).toBe('rate_limited');
    });
  });

  describe('T-ROUTE grievance creation and routing copy', () => {
    it('copies officers at creation and only affects new grievances when routing changes', async () => {
      const { agent: contractor } = await loginAs(app, 'asha@apexroads.example');
      const { agent: admin } = await loginAs(app, 'admin@client.example');

      const pkgRes = await adminPool.query("SELECT id FROM packages WHERE code = 'PKG-1'");
      const pkg1Id = pkgRes.rows[0].id;

      const create1 = await contractor.post('/grievances').send({
        packageId: pkg1Id,
        category: 'payment delay',
        subject: 'IPC-14 payment pending beyond 30 days',
        description: 'Submitted certified bill IPC-14 on 15 Nov; payment pending.',
        amount: 1500000,
        reference: 'IPC-14'
      });
      expect(create1.status).toBe(201);
      const g1 = create1.body.grievance;
      expect(g1.number).toMatch(/^GRV-2026-\d{4}$/);
      expect(g1.status).toBe('Submitted');
      expect(g1.level).toBe(1);
      expect(g1.startDate).toBe('2026-12-04');
      expect(g1).not.toHaveProperty('l1Id');

      const rulesRes = await admin.get('/admin/routing');
      expect(rulesRes.status).toBe(200);
      const rule = rulesRes.rows
        ? null
        : rulesRes.body.rules.find(
            (r) => r.packageId === pkg1Id && r.category === 'payment delay'
          );
      expect(rule).toBeTruthy();

      const { rows: l1Pkg2Rows } = await adminPool.query(
        "SELECT id FROM users WHERE email = 'l1.pkg2@client.example'"
      );
      const newL1Id = l1Pkg2Rows[0].id;
      const oldL1Id = rule.l1Id;

      const updateRes = await admin.put(`/admin/routing/${rule.id}`).send({
        l1Id: newL1Id,
        l2Id: rule.l2Id,
        l3Id: rule.l3Id
      });
      expect(updateRes.status).toBe(200);

      try {
        const create2 = await contractor.post('/grievances').send({
          packageId: pkg1Id,
          category: 'payment delay',
          subject: 'IPC-15 payment pending',
          description: 'Second bill submitted after routing update.',
          amount: 500000
        });
        expect(create2.status).toBe(201);
        const g2 = create2.body.grievance;

        const { rows: dbRows } = await adminPool.query(
          'SELECT id, l1_id FROM grievances WHERE id = ANY($1::int[]) ORDER BY id',
          [[g1.id, g2.id]]
        );
        expect(dbRows[0].l1_id).toBe(oldL1Id);
        expect(dbRows[1].l1_id).toBe(newL1Id);
      } finally {
        await adminPool.query('UPDATE routing_rules SET l1_id = $1 WHERE id = $2', [
          oldL1Id,
          rule.id
        ]);
      }
    });

    it('refuses submission when no routing rule exists', async () => {
      const { agent: contractor } = await loginAs(app, 'asha@apexroads.example');
      const { rows: pkgRows } = await adminPool.query("SELECT id FROM packages WHERE code = 'PKG-2'");
      const pkg2Id = pkgRows[0].id;

      const { rows: savedRule } = await adminPool.query(
        "DELETE FROM routing_rules WHERE package_id = $1 AND category = 'other' RETURNING *",
        [pkg2Id]
      );

      try {
        const res = await contractor.post('/grievances').send({
          packageId: pkg2Id,
          category: 'other',
          subject: 'Missing route test',
          description: 'Should fail because no routing rule exists.'
        });
        expect(res.status).toBe(409);
        expect(res.body.error).toBe('missing_routing_rule');
      } finally {
        const r = savedRule[0];
        await adminPool.query(
          `INSERT INTO routing_rules (category, package_id, l1_id, l2_id, l3_id)
           VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
          [r.category, r.package_id, r.l1_id, r.l2_id, r.l3_id]
        );
      }
    });
  });

  describe('T-SM full transition matrix (status x action x role)', () => {
    const ACTIONS = [
      { slug: 'acknowledge', name: 'acknowledge', body: {} },
      { slug: 'start-review', name: 'start_review', body: {} },
      { slug: 'ask', name: 'ask', body: { message: 'Please upload site log.' } },
      { slug: 'reply', name: 'reply', body: { message: 'Uploaded site log.' } },
      { slug: 'resolve', name: 'resolve', body: { resolutionText: 'Cleared for payment.' } },
      { slug: 'accept', name: 'accept', body: {} },
      { slug: 'dispute', name: 'dispute', body: { reason: 'Amount still short.' } }
    ];

    const EXPECTED_ALLOWED = {
      Submitted: { acknowledge: 'Acknowledged' },
      Acknowledged: { start_review: 'Under review' },
      'Under review': { ask: 'Awaiting contractor', resolve: 'Resolved' },
      'Awaiting contractor': { reply: 'Under review' },
      Resolved: { accept: 'Closed', dispute: 'Reopened' },
      Reopened: { start_review: 'Under review' },
      Closed: {}
    };

    const ACTION_OWNER = {
      acknowledge: 'officer',
      start_review: 'officer',
      ask: 'officer',
      resolve: 'officer',
      reply: 'contractor',
      accept: 'contractor',
      dispute: 'contractor'
    };

    const STATUSES = Object.keys(EXPECTED_ALLOWED);

    it('enforces every status x action x role cell in the matrix', async () => {
      const { agent: ownerContractor } = await loginAs(app, 'asha@apexroads.example');
      const { agent: otherContractor } = await loginAs(app, 'neha@bharatinfra.example');
      const { agent: l1Officer } = await loginAs(app, 'l1.pkg1@client.example');
      const { agent: otherOfficer } = await loginAs(app, 'l1.pkg2@client.example');
      const { agent: admin } = await loginAs(app, 'admin@client.example');

      const { rows: pkgRows } = await adminPool.query("SELECT id FROM packages WHERE code = 'PKG-1'");
      const pkg1Id = pkgRows[0].id;

      const createRes = await ownerContractor.post('/grievances').send({
        packageId: pkg1Id,
        category: 'payment delay',
        subject: 'Matrix test grievance',
        description: 'Testing every status x action x role combination.'
      });
      expect(createRes.status).toBe(201);
      const grievanceId = createRes.body.grievance.id;

      for (const status of STATUSES) {
        for (const action of ACTIONS) {
          await adminPool.query('UPDATE grievances SET status = $1, version = 1 WHERE id = $2', [
            status,
            grievanceId
          ]);

          // 1. Other company contractor -> 404
          const otherCompRes = await otherContractor
            .post(`/grievances/${grievanceId}/${action.slug}`)
            .send(action.body);
          expect(otherCompRes.status).toBe(404);

          // 2. Non-current officer -> 403
          const nonCurrRes = await otherOfficer
            .post(`/grievances/${grievanceId}/${action.slug}`)
            .send(action.body);
          expect(nonCurrRes.status).toBe(403);

          // 3. Admin -> 403
          const adminRes = await admin
            .post(`/grievances/${grievanceId}/${action.slug}`)
            .send(action.body);
          expect(adminRes.status).toBe(403);

          // 4. Owner contractor vs current L1 officer
          const ownerRole = ACTION_OWNER[action.name];
          const wrongRoleAgent = ownerRole === 'contractor' ? l1Officer : ownerContractor;
          const wrongRoleRes = await wrongRoleAgent
            .post(`/grievances/${grievanceId}/${action.slug}`)
            .send(action.body);
          expect(wrongRoleRes.status).toBe(403);

          const rightRoleAgent = ownerRole === 'contractor' ? ownerContractor : l1Officer;
          const rightRoleRes = await rightRoleAgent
            .post(`/grievances/${grievanceId}/${action.slug}`)
            .send(action.body);

          const expectedTo = EXPECTED_ALLOWED[status][action.name];
          if (expectedTo) {
            expect(rightRoleRes.status).toBe(200);
            expect(rightRoleRes.body.grievance.status).toBe(expectedTo);
          } else {
            expect(rightRoleRes.status).toBe(409);
            expect(rightRoleRes.body.error).toBe('invalid_state');
            expect(rightRoleRes.body.reason).toBeTruthy();
          }
        }
      }
    });

    it('rejects resolve without reply text, dispute without reason, and stale version', async () => {
      const { agent: contractor } = await loginAs(app, 'asha@apexroads.example');
      const { agent: l1Officer } = await loginAs(app, 'l1.pkg1@client.example');

      const { rows: maxAuditRows } = await adminPool.query(
        'SELECT COALESCE(MAX(id), 0)::bigint AS max_id FROM audit_log'
      );
      const minAuditId = maxAuditRows[0].max_id;

      const { rows: pkgRows } = await adminPool.query("SELECT id FROM packages WHERE code = 'PKG-1'");
      const createRes = await contractor.post('/grievances').send({
        packageId: pkgRows[0].id,
        category: 'RFI or inspection delay',
        subject: 'Validation and version test',
        description: 'Testing required text and optimistic locking.'
      });
      const id = createRes.body.grievance.id;

      // Stale version on acknowledge
      const staleRes = await l1Officer
        .post(`/grievances/${id}/acknowledge`)
        .send({ version: 99 });
      expect(staleRes.status).toBe(409);
      expect(staleRes.body.error).toBe('version_conflict');

      expect((await l1Officer.post(`/grievances/${id}/acknowledge`).send({})).status).toBe(200);
      expect((await l1Officer.post(`/grievances/${id}/start-review`).send({})).status).toBe(200);

      // Resolve without resolutionText -> 400
      const noReplyRes = await l1Officer
        .post(`/grievances/${id}/resolve`)
        .send({ resolutionText: '   ' });
      expect(noReplyRes.status).toBe(400);

      const resolvedRes = await l1Officer
        .post(`/grievances/${id}/resolve`)
        .send({ resolutionText: 'Inspection completed.' });
      expect(resolvedRes.status).toBe(200);

      // Dispute without reason -> 400
      const noReasonRes = await contractor
        .post(`/grievances/${id}/dispute`)
        .send({ reason: '' });
      expect(noReasonRes.status).toBe(400);

      // Audit log recorded transitions
      const { rows: auditRows } = await adminPool.query(
        "SELECT action FROM audit_log WHERE entity = 'grievance' AND entity_id = $1 AND id > $2 ORDER BY id",
        [String(id), minAuditId]
      );
      expect(auditRows.map((r) => r.action)).toEqual([
        'grievance.create',
        'grievance.acknowledge',
        'grievance.start_review',
        'grievance.resolve'
      ]);
    });
  });
});
