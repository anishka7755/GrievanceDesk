import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { closePools, getAdminPool, getAppPool } from '../src/db/pool.js';
import { setupDatabase } from '../src/db/setup.js';
import { createLoginRateLimiter } from '../src/middleware/auth.js';
import { createAttachment } from '../src/services/threadService.js';

const DEV_PASSWORD = 'Password@123';
const VALID_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52
]);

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

describe('M6 internal notes, uploads, audit immutability, and access matrix', () => {
  let adminPool;
  let appPool;
  let loginRateLimiter;
  let uploadDir;
  let app;
  let pkg1Id;

  beforeAll(async () => {
    await setupDatabase();
    adminPool = getAdminPool();
    appPool = getAppPool();
    loginRateLimiter = createLoginRateLimiter();
    uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gd-m6-uploads-'));
    app = createApp({
      pool: appPool,
      loginRateLimiter,
      devMode: true,
      uploadOptions: { uploadDir, maxUploadMb: 0.01 }
    });

    const { rows } = await adminPool.query("SELECT id FROM packages WHERE code = 'PKG-1'");
    pkg1Id = rows[0].id;
  });

  beforeEach(async () => {
    loginRateLimiter.reset();
    await setFixedClock(adminPool, '2026-12-04T17:00:00+05:30');
    await adminPool.query(
      `TRUNCATE sessions, messages, attachments, internal_notes, internal_attachments,
       assignments, escalations, outbox, grievances RESTART IDENTITY CASCADE`
    );
    const files = await fs.readdir(uploadDir);
    await Promise.all(files.map((f) => fs.unlink(path.join(uploadDir, f))));
  });

  afterAll(async () => {
    if (adminPool) {
      await adminPool.query('UPDATE app_clock SET offset_seconds = 0 WHERE id = 1');
    }
    if (uploadDir) {
      await fs.rm(uploadDir, { recursive: true, force: true });
    }
    await closePools();
  });

  async function raiseSampleGrievance(contractorAgent) {
    const res = await contractorAgent.post('/grievances').send({
      packageId: pkg1Id,
      category: 'payment delay',
      subject: 'IPC-14 payment pending',
      description: 'Submitted IPC-14 with all measurements.',
      amount: 100000
    });
    expect(res.status).toBe(201);
    return res.body.grievance;
  }

  it('allows public messages and filters staff-only audit entries from contractor history', async () => {
    const { agent: contractorA } = await loginAs(app, 'asha@apexroads.example');
    const { agent: l1 } = await loginAs(app, 'l1.pkg1@client.example');

    const { rows: maxRows } = await adminPool.query('SELECT COALESCE(MAX(id), 0)::int AS max_id FROM audit_log');
    const maxAuditIdBefore = maxRows[0].max_id;

    const grievance = await raiseSampleGrievance(contractorA);

    const msg1 = await contractorA
      .post(`/grievances/${grievance.id}/messages`)
      .send({ body: 'Please review the attached measurement sheet.' });
    expect(msg1.status).toBe(201);
    expect(msg1.body.message.body).toBe('Please review the attached measurement sheet.');

    const note1 = await l1
      .post(`/grievances/${grievance.id}/internal-notes`)
      .send({ body: 'SECRET_STAFF_NOTE: verify with accounts.' });
    expect(note1.status).toBe(201);

    const msg2 = await l1
      .post(`/grievances/${grievance.id}/messages`)
      .send({ body: 'Accounts verification is underway.' });
    expect(msg2.status).toBe(201);

    const contractorMsgs = await contractorA.get(`/grievances/${grievance.id}/messages`);
    expect(contractorMsgs.status).toBe(200);
    expect(contractorMsgs.body.messages).toHaveLength(2);

    const contractorHistory = await contractorA.get(`/grievances/${grievance.id}/history`);
    expect(contractorHistory.status).toBe(200);
    const recentContractorHistory = contractorHistory.body.history.filter(
      (h) => h.id > maxAuditIdBefore
    );
    const contractorActions = recentContractorHistory.map((h) => h.action);
    expect(contractorActions).toContain('grievance.create');
    expect(contractorActions).toContain('message_posted');
    expect(contractorActions).not.toContain('internal_note_added');
    expect(JSON.stringify(recentContractorHistory)).not.toContain('SECRET_STAFF_NOTE');

    const staffHistory = await l1.get(`/grievances/${grievance.id}/history`);
    expect(staffHistory.status).toBe(200);
    const staffActions = staffHistory.body.history
      .filter((h) => h.id > maxAuditIdBefore)
      .map((h) => h.action);
    expect(staffActions).toContain('internal_note_added');
  });

  it('enforces the access matrix across roles and hides internal data from contractors with 404', async () => {
    const { agent: contractorA } = await loginAs(app, 'asha@apexroads.example');
    const { agent: contractorB } = await loginAs(app, 'neha@bharatinfra.example');
    const { agent: l1 } = await loginAs(app, 'l1.pkg1@client.example');
    const { agent: otherOfficer } = await loginAs(app, 'l1.pkg2@client.example');
    const { agent: admin } = await loginAs(app, 'admin@client.example');

    const grievance = await raiseSampleGrievance(contractorA);

    // L1 creates internal note and internal attachment
    const noteRes = await l1
      .post(`/grievances/${grievance.id}/internal-notes`)
      .send({ body: 'Internal review memo' });
    expect(noteRes.status).toBe(201);

    const intAttRes = await l1
      .post(`/grievances/${grievance.id}/internal-attachments`)
      .attach('file', VALID_PDF, 'internal-memo.pdf');
    expect(intAttRes.status).toBe(201);
    const intAttId = intAttRes.body.attachment.id;

    // Contractor A uploads public attachment
    const pubAttRes = await contractorA
      .post(`/grievances/${grievance.id}/attachments`)
      .attach('file', VALID_PNG, 'site-photo.png');
    expect(pubAttRes.status).toBe(201);
    const pubAttId = pubAttRes.body.attachment.id;

    // Unauthenticated -> 401
    expect((await request(app).get(`/grievances/${grievance.id}/messages`)).status).toBe(401);
    expect((await request(app).get(`/grievances/${grievance.id}/internal-notes`)).status).toBe(401);
    expect((await request(app).get(`/attachments/${pubAttId}`)).status).toBe(401);

    // Contractor A (own grievance) -> 404 on all internal endpoints
    expect((await contractorA.get(`/grievances/${grievance.id}/internal-notes`)).status).toBe(404);
    expect(
      (await contractorA.post(`/grievances/${grievance.id}/internal-notes`).send({ body: 'x' })).status
    ).toBe(404);
    expect((await contractorA.get(`/grievances/${grievance.id}/internal-attachments`)).status).toBe(404);
    expect(
      (
        await contractorA
          .post(`/grievances/${grievance.id}/internal-attachments`)
          .attach('file', VALID_PDF, 'x.pdf')
      ).status
    ).toBe(404);
    expect((await contractorA.get(`/internal-attachments/${intAttId}`)).status).toBe(404);

    // Contractor B (other company) -> 404 on everything
    expect((await contractorB.get(`/grievances/${grievance.id}`)).status).toBe(404);
    expect((await contractorB.get(`/grievances/${grievance.id}/messages`)).status).toBe(404);
    expect((await contractorB.get(`/grievances/${grievance.id}/attachments`)).status).toBe(404);
    expect((await contractorB.get(`/attachments/${pubAttId}`)).status).toBe(404);
    expect((await contractorB.get(`/grievances/${grievance.id}/internal-notes`)).status).toBe(404);
    expect((await contractorB.get(`/grievances/${grievance.id}/internal-attachments`)).status).toBe(404);
    expect((await contractorB.get(`/internal-attachments/${intAttId}`)).status).toBe(404);
    expect((await contractorB.get(`/grievances/${grievance.id}/history`)).status).toBe(404);

    // Unassigned officer -> 403
    expect((await otherOfficer.get(`/grievances/${grievance.id}/messages`)).status).toBe(403);
    expect((await otherOfficer.get(`/grievances/${grievance.id}/internal-notes`)).status).toBe(403);

    // Admin can access internal notes, internal attachments, and downloads
    const adminNotes = await admin.get(`/grievances/${grievance.id}/internal-notes`);
    expect(adminNotes.status).toBe(200);
    expect(adminNotes.body.notes).toHaveLength(1);

    const adminDownload = await admin.get(`/internal-attachments/${intAttId}`);
    expect(adminDownload.status).toBe(200);
    expect(adminDownload.headers['content-disposition']).toContain('attachment');
    expect(adminDownload.headers['x-content-type-options']).toBe('nosniff');
  });

  it('validates upload content by magic bytes, enforces size limit, and uses random stored names', async () => {
    const { agent: contractorA } = await loginAs(app, 'asha@apexroads.example');
    const grievance = await raiseSampleGrievance(contractorA);

    // Spoofed extension (.pdf with HTML payload) -> rejected 400
    const spoofed = await contractorA
      .post(`/grievances/${grievance.id}/attachments`)
      .attach('file', Buffer.from('<html><script>alert(1)</script></html>'), 'spoofed.pdf');
    expect(spoofed.status).toBe(400);
    expect(spoofed.body.error).toBe('invalid_file_type');

    // Oversized (> 0.01 MB = 10,240 bytes) -> rejected 400
    const bigPdf = Buffer.concat([VALID_PDF, Buffer.alloc(12_000, 0x20)]);
    const tooLarge = await contractorA
      .post(`/grievances/${grievance.id}/attachments`)
      .attach('file', bigPdf, 'big.pdf');
    expect(tooLarge.status).toBe(400);
    expect(tooLarge.body.error).toBe('file_too_large');

    // No orphan files left on disk from rejected uploads
    expect(await fs.readdir(uploadDir)).toHaveLength(0);

    // Valid PDF upload -> random stored name, download as attachment
    const okRes = await contractorA
      .post(`/grievances/${grievance.id}/attachments`)
      .attach('file', VALID_PDF, 'invoice-claim.pdf');
    expect(okRes.status).toBe(201);
    expect(okRes.body.attachment.storedName).toBeUndefined();

    const diskFiles = await fs.readdir(uploadDir);
    expect(diskFiles).toHaveLength(1);
    expect(diskFiles[0]).not.toBe('invoice-claim.pdf');
    expect(diskFiles[0]).toMatch(/^[0-9a-f-]{36}\.pdf$/);

    const dlRes = await contractorA.get(`/attachments/${okRes.body.attachment.id}`);
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers['content-disposition']).toContain('attachment');
    expect(dlRes.headers['content-disposition']).toContain('invoice-claim.pdf');
    expect(dlRes.headers['x-content-type-options']).toBe('nosniff');
  });

  it('cleans up stored file and writes no audit row when attachment transaction fails', async () => {
    const { agent: contractorA, user } = await loginAs(app, 'asha@apexroads.example');
    const grievance = await raiseSampleGrievance(contractorA);

    const { rows: beforeAudit } = await adminPool.query(
      "SELECT COUNT(*)::int AS cnt FROM audit_log WHERE entity = 'grievance' AND entity_id = $1",
      [String(grievance.id)]
    );

    // Passing a pool that fails on INSERT into attachments triggers rollback + file cleanup
    const failingPool = {
      connect: async () => {
        const realClient = await appPool.connect();
        return {
          query: async (sql, params) => {
            if (typeof sql === 'string' && sql.includes('INSERT INTO attachments')) {
              throw new Error('simulated_db_failure');
            }
            return realClient.query(sql, params);
          },
          release: () => realClient.release()
        };
      },
      query: (sql, params) => appPool.query(sql, params)
    };

    await expect(
      createAttachment(failingPool, {
        actor: user,
        grievanceId: grievance.id,
        file: { buffer: VALID_PDF, originalname: 'rollback-test.pdf' },
        uploadOptions: { uploadDir, maxUploadMb: 1 }
      })
    ).rejects.toThrow('simulated_db_failure');

    expect(await fs.readdir(uploadDir)).toHaveLength(0);
    const { rows: afterAudit } = await adminPool.query(
      "SELECT COUNT(*)::int AS cnt FROM audit_log WHERE entity = 'grievance' AND entity_id = $1",
      [String(grievance.id)]
    );
    expect(afterAudit[0].cnt).toBe(beforeAudit[0].cnt);
  });

  it('enforces append-only audit_log for both restricted app role and owner role', async () => {
    const { agent: contractorA } = await loginAs(app, 'asha@apexroads.example');
    const grievance = await raiseSampleGrievance(contractorA);

    const { rows } = await adminPool.query(
      "SELECT id FROM audit_log WHERE entity = 'grievance' AND entity_id = $1 LIMIT 1",
      [String(grievance.id)]
    );
    const auditId = rows[0].id;

    // Restricted role (grievance_app) cannot UPDATE, DELETE, or TRUNCATE audit_log
    const restrictedClient = await adminPool.connect();
    try {
      await restrictedClient.query('SET ROLE grievance_app');
      await expect(
        restrictedClient.query("UPDATE audit_log SET action = 'tampered' WHERE id = $1", [auditId])
      ).rejects.toThrow(/permission denied/i);
      await expect(
        restrictedClient.query('DELETE FROM audit_log WHERE id = $1', [auditId])
      ).rejects.toThrow(/permission denied/i);
      await expect(
        restrictedClient.query('TRUNCATE audit_log')
      ).rejects.toThrow(/permission denied/i);
    } finally {
      await restrictedClient.query('RESET ROLE');
      restrictedClient.release();
    }

    // Owner/admin role is also blocked by triggers (audit_no_row_change / audit_no_truncate)
    await expect(
      adminPool.query("UPDATE audit_log SET action = 'tampered' WHERE id = $1", [auditId])
    ).rejects.toThrow(/append-only/i);
    await expect(
      adminPool.query('DELETE FROM audit_log WHERE id = $1', [auditId])
    ).rejects.toThrow(/append-only/i);
    await expect(
      adminPool.query('TRUNCATE audit_log')
    ).rejects.toThrow(/append-only/i);
  });
});
