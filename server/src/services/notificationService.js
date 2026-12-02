import { getCurrentOfficerId } from '../domain/transitions.js';
import { readClockNow } from './clockService.js';

/**
 * Insert one email row and one inapp row into the outbox in the active transaction.
 * @param {import('pg').PoolClient} client
 * @param {{ recipientId: number, event: string, grievanceId: number, title: string, body: string, createdAt: string }} params
 */
export async function insertOutboxPair(
  client,
  { recipientId, event, grievanceId, title, body, createdAt }
) {
  for (const channel of ['email', 'inapp']) {
    await client.query(
      `INSERT INTO outbox (recipient_id, channel, event, grievance_id, title, body, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [recipientId, channel, event, grievanceId, title, body, createdAt]
    );
  }
}

/**
 * Notify active company contractor users and the current officer (excluding actorId if set)
 * inside the active transaction, writing one email + one inapp row per recipient.
 * @param {import('pg').PoolClient} client
 * @param {{ grievance: object, actorId: number | null, event: string, title: string, body: string, createdAt: string }} params
 */
export async function notifyStatusChange(
  client,
  { grievance, actorId, event, title, body, createdAt }
) {
  const { rows: contractorRows } = await client.query(
    `SELECT id
     FROM users
     WHERE company_id = $1 AND role = 'contractor' AND active = true
     ORDER BY id`,
    [grievance.company_id]
  );

  const recipientIds = new Set(contractorRows.map((r) => r.id));
  const currentOfficerId = getCurrentOfficerId(grievance);
  if (currentOfficerId) {
    recipientIds.add(currentOfficerId);
  }
  if (actorId != null) {
    recipientIds.delete(actorId);
  }

  for (const recipientId of recipientIds) {
    await insertOutboxPair(client, {
      recipientId,
      event,
      grievanceId: grievance.id,
      title,
      body,
      createdAt
    });
  }
}

function serializeNotification(row) {
  return {
    id: row.id,
    event: row.event,
    grievanceId: row.grievance_id,
    grievanceNumber: row.grievance_number ?? null,
    title: row.title,
    body: row.body,
    createdAt: row.created_at,
    readAt: row.read_at ?? null
  };
}

/**
 * List in-app notifications for the signed-in user only.
 * @param {import('pg').Pool} pool
 * @param {{ actor: { id: number }, unreadOnly?: boolean, limit?: number }} params
 */
export async function listNotifications(pool, { actor, unreadOnly = false, limit = 50 }) {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const whereRead = unreadOnly ? 'AND o.read_at IS NULL' : '';

  const { rows } = await pool.query(
    `SELECT o.id, o.event, o.grievance_id, g.number AS grievance_number,
            o.title, o.body, o.created_at, o.read_at
     FROM outbox o
     LEFT JOIN grievances g ON g.id = o.grievance_id
     WHERE o.recipient_id = $1
       AND o.channel = 'inapp'
       ${whereRead}
     ORDER BY o.created_at DESC, o.id DESC
     LIMIT $2`,
    [actor.id, safeLimit]
  );

  const { rows: countRows } = await pool.query(
    `SELECT COUNT(*)::int AS unread_count
     FROM outbox
     WHERE recipient_id = $1 AND channel = 'inapp' AND read_at IS NULL`,
    [actor.id]
  );

  return {
    notifications: rows.map(serializeNotification),
    unreadCount: countRows[0]?.unread_count ?? 0
  };
}

/**
 * Mark the signed-in user's in-app notifications as read using the server clock.
 * @param {import('pg').Pool} pool
 * @param {{ actor: { id: number }, ids?: number[] }} params
 */
export async function markNotificationsRead(pool, { actor, ids }) {
  const clockAt = await readClockNow(pool);
  const readAt = clockAt.toISO();

  if (Array.isArray(ids) && ids.length > 0) {
    const { rowCount } = await pool.query(
      `UPDATE outbox
       SET read_at = $1
       WHERE recipient_id = $2
         AND channel = 'inapp'
         AND read_at IS NULL
         AND id = ANY($3::int[])`,
      [readAt, actor.id, ids]
    );
    return { updated: rowCount ?? 0, readAt };
  }

  const { rowCount } = await pool.query(
    `UPDATE outbox
     SET read_at = $1
     WHERE recipient_id = $2
       AND channel = 'inapp'
       AND read_at IS NULL`,
    [readAt, actor.id]
  );
  return { updated: rowCount ?? 0, readAt };
}
