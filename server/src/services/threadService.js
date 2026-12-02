import { readClockNow } from './clockService.js';
import { AppError } from './errors.js';
import {
  removeStoredFile,
  resolveStoredFilePath,
  validateAndStoreUpload
} from './uploadService.js';

/**
 * Load a grievance and verify the actor is authorized to access it.
 * Contractors from other companies always receive 404.
 * @param {import('pg').Pool | import('pg').PoolClient} db
 * @param {{ actor: { id: number, role: string, companyId: number | null }, grievanceId: number }} params
 */
export async function loadAccessibleGrievance(db, { actor, grievanceId }) {
  const { rows } = await db.query(
    'SELECT id, company_id, l1_id, l2_id, l3_id, status FROM grievances WHERE id = $1',
    [grievanceId]
  );
  if (rows.length === 0) {
    throw new AppError(404, 'not_found', 'Grievance not found.');
  }
  const row = rows[0];

  if (actor.role === 'contractor' && row.company_id !== actor.companyId) {
    throw new AppError(404, 'not_found', 'Grievance not found.');
  }

  if (actor.role === 'officer') {
    const isAssigned =
      row.l1_id === actor.id || row.l2_id === actor.id || row.l3_id === actor.id;
    if (!isAssigned) {
      const { rows: historyRows } = await db.query(
        'SELECT 1 FROM assignments WHERE grievance_id = $1 AND officer_id = $2 LIMIT 1',
        [grievanceId, actor.id]
      );
      if (historyRows.length === 0) {
        throw new AppError(403, 'forbidden', 'You are not assigned to this grievance.');
      }
    }
  }

  return row;
}

/**
 * Reject contractors with 404 on internal staff-only resources so existence is not leaked.
 * @param {{ role: string }} actor
 */
function assertStaffOnly(actor) {
  if (actor.role === 'contractor') {
    throw new AppError(404, 'not_found', 'Not found.');
  }
  if (actor.role !== 'officer' && actor.role !== 'admin') {
    throw new AppError(403, 'forbidden', 'Staff access required.');
  }
}

function serializeMessage(row) {
  return {
    id: row.id,
    grievanceId: row.grievance_id,
    authorId: row.author_id,
    authorName: row.author_name,
    authorRole: row.author_role,
    kind: row.kind,
    body: row.body,
    createdAt: row.created_at
  };
}

function serializeAttachment(row) {
  return {
    id: row.id,
    grievanceId: row.grievance_id,
    uploadedBy: row.uploaded_by,
    uploadedByName: row.uploaded_by_name,
    originalName: row.original_name,
    mime: row.mime,
    sizeBytes: row.size_bytes,
    createdAt: row.created_at
  };
}

function serializeInternalNote(row) {
  return {
    id: row.id,
    grievanceId: row.grievance_id,
    authorId: row.author_id,
    authorName: row.author_name,
    authorRole: row.author_role,
    body: row.body,
    createdAt: row.created_at
  };
}

/**
 * List public thread messages for a grievance.
 * @param {import('pg').Pool} pool
 * @param {{ actor: object, grievanceId: number }} params
 */
export async function listMessages(pool, { actor, grievanceId }) {
  await loadAccessibleGrievance(pool, { actor, grievanceId });
  const { rows } = await pool.query(
    `SELECT m.id, m.grievance_id, m.author_id, m.kind, m.body, m.created_at,
            u.name AS author_name, u.role AS author_role
     FROM messages m
     JOIN users u ON u.id = m.author_id
     WHERE m.grievance_id = $1
     ORDER BY m.id ASC`,
    [grievanceId]
  );
  return rows.map(serializeMessage);
}

/**
 * Post a public thread message on a grievance and record an audit row.
 * @param {import('pg').Pool} pool
 * @param {{ actor: object, grievanceId: number, body: string }} params
 */
export async function createMessage(pool, { actor, grievanceId, body }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await loadAccessibleGrievance(client, { actor, grievanceId });
    const clockAt = await readClockNow(client);

    const { rows } = await client.query(
      `INSERT INTO messages (grievance_id, author_id, kind, body, created_at)
       VALUES ($1, $2, 'message', $3, $4)
       RETURNING id, grievance_id, author_id, kind, body, created_at`,
      [grievanceId, actor.id, body, clockAt.toISO()]
    );
    const created = rows[0];

    await client.query(
      `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
       VALUES ($1, 'message_posted', 'grievance', $2, NULL, $3::jsonb, $4, 'all')`,
      [
        actor.id,
        String(grievanceId),
        JSON.stringify({ messageId: created.id, kind: 'message' }),
        clockAt.toISO()
      ]
    );

    await client.query('COMMIT');
    return serializeMessage({
      ...created,
      author_name: actor.name,
      author_role: actor.role
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * List public attachments for a grievance (never exposes storedName).
 * @param {import('pg').Pool} pool
 * @param {{ actor: object, grievanceId: number }} params
 */
export async function listAttachments(pool, { actor, grievanceId }) {
  await loadAccessibleGrievance(pool, { actor, grievanceId });
  const { rows } = await pool.query(
    `SELECT a.id, a.grievance_id, a.uploaded_by, a.original_name, a.mime, a.size_bytes, a.created_at,
            u.name AS uploaded_by_name
     FROM attachments a
     JOIN users u ON u.id = a.uploaded_by
     WHERE a.grievance_id = $1
     ORDER BY a.id ASC`,
    [grievanceId]
  );
  return rows.map(serializeAttachment);
}

/**
 * Upload and record a public attachment on a grievance.
 * @param {import('pg').Pool} pool
 * @param {{ actor: object, grievanceId: number, file: { buffer: Buffer, originalname?: string }, uploadOptions?: object }} params
 */
export async function createAttachment(pool, { actor, grievanceId, file, uploadOptions }) {
  await loadAccessibleGrievance(pool, { actor, grievanceId });
  const stored = await validateAndStoreUpload(file, uploadOptions);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await loadAccessibleGrievance(client, { actor, grievanceId });
    const clockAt = await readClockNow(client);

    const { rows } = await client.query(
      `INSERT INTO attachments
       (grievance_id, uploaded_by, original_name, stored_name, mime, size_bytes, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, grievance_id, uploaded_by, original_name, mime, size_bytes, created_at`,
      [
        grievanceId,
        actor.id,
        stored.originalName,
        stored.storedName,
        stored.mime,
        stored.sizeBytes,
        clockAt.toISO()
      ]
    );
    const created = rows[0];

    await client.query(
      `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
       VALUES ($1, 'attachment_uploaded', 'grievance', $2, NULL, $3::jsonb, $4, 'all')`,
      [
        actor.id,
        String(grievanceId),
        JSON.stringify({
          attachmentId: created.id,
          originalName: created.original_name,
          mime: created.mime,
          sizeBytes: created.size_bytes
        }),
        clockAt.toISO()
      ]
    );

    await client.query('COMMIT');
    return serializeAttachment({ ...created, uploaded_by_name: actor.name });
  } catch (err) {
    await client.query('ROLLBACK');
    await removeStoredFile(stored.storedName, uploadOptions);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Authorize and resolve a public attachment for download.
 * @param {import('pg').Pool} pool
 * @param {{ actor: object, attachmentId: number, uploadOptions?: object }} params
 */
export async function getAttachmentForDownload(pool, { actor, attachmentId, uploadOptions }) {
  const { rows } = await pool.query(
    `SELECT id, grievance_id, original_name, stored_name, mime, size_bytes
     FROM attachments WHERE id = $1`,
    [attachmentId]
  );
  if (rows.length === 0) {
    throw new AppError(404, 'not_found', 'Attachment not found.');
  }
  const row = rows[0];
  await loadAccessibleGrievance(pool, { actor, grievanceId: row.grievance_id });

  return {
    originalName: row.original_name,
    mime: row.mime,
    sizeBytes: row.size_bytes,
    filePath: resolveStoredFilePath(row.stored_name, uploadOptions)
  };
}

/**
 * List staff-only internal notes for a grievance (404 for contractors).
 * @param {import('pg').Pool} pool
 * @param {{ actor: object, grievanceId: number }} params
 */
export async function listInternalNotes(pool, { actor, grievanceId }) {
  assertStaffOnly(actor);
  await loadAccessibleGrievance(pool, { actor, grievanceId });

  const { rows } = await pool.query(
    `SELECT n.id, n.grievance_id, n.author_id, n.body, n.created_at,
            u.name AS author_name, u.role AS author_role
     FROM internal_notes n
     JOIN users u ON u.id = n.author_id
     WHERE n.grievance_id = $1
     ORDER BY n.id ASC`,
    [grievanceId]
  );
  return rows.map(serializeInternalNote);
}

/**
 * Create a staff-only internal note and write a staff-visibility audit row.
 * @param {import('pg').Pool} pool
 * @param {{ actor: object, grievanceId: number, body: string }} params
 */
export async function createInternalNote(pool, { actor, grievanceId, body }) {
  assertStaffOnly(actor);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await loadAccessibleGrievance(client, { actor, grievanceId });
    const clockAt = await readClockNow(client);

    const { rows } = await client.query(
      `INSERT INTO internal_notes (grievance_id, author_id, body, created_at)
       VALUES ($1, $2, $3, $4)
       RETURNING id, grievance_id, author_id, body, created_at`,
      [grievanceId, actor.id, body, clockAt.toISO()]
    );
    const created = rows[0];

    await client.query(
      `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
       VALUES ($1, 'internal_note_added', 'grievance', $2, NULL, $3::jsonb, $4, 'staff')`,
      [
        actor.id,
        String(grievanceId),
        JSON.stringify({ noteId: created.id }),
        clockAt.toISO()
      ]
    );

    await client.query('COMMIT');
    return serializeInternalNote({
      ...created,
      author_name: actor.name,
      author_role: actor.role
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * List staff-only internal attachments for a grievance (404 for contractors).
 * @param {import('pg').Pool} pool
 * @param {{ actor: object, grievanceId: number }} params
 */
export async function listInternalAttachments(pool, { actor, grievanceId }) {
  assertStaffOnly(actor);
  await loadAccessibleGrievance(pool, { actor, grievanceId });

  const { rows } = await pool.query(
    `SELECT a.id, a.grievance_id, a.uploaded_by, a.original_name, a.mime, a.size_bytes, a.created_at,
            u.name AS uploaded_by_name
     FROM internal_attachments a
     JOIN users u ON u.id = a.uploaded_by
     WHERE a.grievance_id = $1
     ORDER BY a.id ASC`,
    [grievanceId]
  );
  return rows.map(serializeAttachment);
}

/**
 * Upload and record a staff-only internal attachment (404 for contractors).
 * @param {import('pg').Pool} pool
 * @param {{ actor: object, grievanceId: number, file: { buffer: Buffer, originalname?: string }, uploadOptions?: object }} params
 */
export async function createInternalAttachment(pool, { actor, grievanceId, file, uploadOptions }) {
  assertStaffOnly(actor);
  await loadAccessibleGrievance(pool, { actor, grievanceId });
  const stored = await validateAndStoreUpload(file, uploadOptions);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await loadAccessibleGrievance(client, { actor, grievanceId });
    const clockAt = await readClockNow(client);

    const { rows } = await client.query(
      `INSERT INTO internal_attachments
       (grievance_id, uploaded_by, original_name, stored_name, mime, size_bytes, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, grievance_id, uploaded_by, original_name, mime, size_bytes, created_at`,
      [
        grievanceId,
        actor.id,
        stored.originalName,
        stored.storedName,
        stored.mime,
        stored.sizeBytes,
        clockAt.toISO()
      ]
    );
    const created = rows[0];

    await client.query(
      `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
       VALUES ($1, 'internal_attachment_uploaded', 'grievance', $2, NULL, $3::jsonb, $4, 'staff')`,
      [
        actor.id,
        String(grievanceId),
        JSON.stringify({
          attachmentId: created.id,
          originalName: created.original_name,
          mime: created.mime,
          sizeBytes: created.size_bytes
        }),
        clockAt.toISO()
      ]
    );

    await client.query('COMMIT');
    return serializeAttachment({ ...created, uploaded_by_name: actor.name });
  } catch (err) {
    await client.query('ROLLBACK');
    await removeStoredFile(stored.storedName, uploadOptions);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Authorize and resolve a staff-only internal attachment for download (404 for contractors).
 * @param {import('pg').Pool} pool
 * @param {{ actor: object, attachmentId: number, uploadOptions?: object }} params
 */
export async function getInternalAttachmentForDownload(pool, { actor, attachmentId, uploadOptions }) {
  assertStaffOnly(actor);
  const { rows } = await pool.query(
    `SELECT id, grievance_id, original_name, stored_name, mime, size_bytes
     FROM internal_attachments WHERE id = $1`,
    [attachmentId]
  );
  if (rows.length === 0) {
    throw new AppError(404, 'not_found', 'Attachment not found.');
  }
  const row = rows[0];
  await loadAccessibleGrievance(pool, { actor, grievanceId: row.grievance_id });

  return {
    originalName: row.original_name,
    mime: row.mime,
    sizeBytes: row.size_bytes,
    filePath: resolveStoredFilePath(row.stored_name, uploadOptions)
  };
}

/**
 * Return the audit history for a grievance, filtering out staff-only rows for contractors.
 * @param {import('pg').Pool} pool
 * @param {{ actor: object, grievanceId: number }} params
 */
export async function getGrievanceHistory(pool, { actor, grievanceId }) {
  await loadAccessibleGrievance(pool, { actor, grievanceId });

  const visibilityFilter = actor.role === 'contractor' ? "AND a.visibility = 'all'" : '';
  const { rows } = await pool.query(
    `SELECT a.id, a.actor_id, a.action, a.old, a.new, a.clock_at, a.recorded_at, a.visibility,
            u.name AS actor_name, u.role AS actor_role
     FROM audit_log a
     LEFT JOIN users u ON u.id = a.actor_id
     WHERE a.entity = 'grievance' AND a.entity_id = $1 ${visibilityFilter}
     ORDER BY a.id ASC`,
    [String(grievanceId)]
  );

  return rows.map((row) => {
    const entry = {
      id: Number(row.id),
      actorId: row.actor_id ?? null,
      actorName: row.actor_name ?? 'System',
      actorRole: row.actor_role ?? 'system',
      action: row.action,
      old: row.old ?? null,
      new: row.new ?? null,
      clockAt: row.clock_at,
      recordedAt: row.recorded_at
    };
    if (actor.role !== 'contractor') {
      entry.visibility = row.visibility;
    }
    return entry;
  });
}
