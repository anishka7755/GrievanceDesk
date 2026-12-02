import { AppError } from './errors.js';
import { readClockNow } from './clockService.js';

/**
 * List all routing rules with package and officer details.
 * @param {import('pg').Pool} pool
 */
export async function listRoutingRules(pool) {
  const { rows } = await pool.query(
    `SELECT r.id, r.category, r.package_id, p.code AS package_code, p.name AS package_name,
            r.l1_id, u1.name AS l1_name,
            r.l2_id, u2.name AS l2_name,
            r.l3_id, u3.name AS l3_name
     FROM routing_rules r
     JOIN packages p ON p.id = r.package_id
     JOIN users u1 ON u1.id = r.l1_id
     JOIN users u2 ON u2.id = r.l2_id
     JOIN users u3 ON u3.id = r.l3_id
     ORDER BY r.package_id, r.category`
  );
  return rows.map((r) => ({
    id: r.id,
    category: r.category,
    packageId: r.package_id,
    packageCode: r.package_code,
    packageName: r.package_name,
    l1Id: r.l1_id,
    l1Name: r.l1_name,
    l2Id: r.l2_id,
    l2Name: r.l2_name,
    l3Id: r.l3_id,
    l3Name: r.l3_name
  }));
}

/**
 * Update a routing rule's L1/L2/L3 officers. Only affects newly created grievances.
 * @param {import('pg').Pool} pool
 * @param {{ id: number, l1Id: number, l2Id: number, l3Id: number, actorId: number }} params
 */
export async function updateRoutingRule(pool, { id, l1Id, l2Id, l3Id, actorId }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: existingRows } = await client.query(
      'SELECT id, category, package_id, l1_id, l2_id, l3_id FROM routing_rules WHERE id = $1 FOR UPDATE',
      [id]
    );
    if (existingRows.length === 0) {
      throw new AppError(404, 'not_found', 'Routing rule not found.');
    }
    const existing = existingRows[0];

    const { rows: officers } = await client.query(
      `SELECT id, role, officer_level, active
       FROM users
       WHERE id = ANY($1::int[])`,
      [[l1Id, l2Id, l3Id]]
    );
    const byId = new Map(officers.map((u) => [u.id, u]));
    const checks = [
      [l1Id, 1],
      [l2Id, 2],
      [l3Id, 3]
    ];
    for (const [uid, expectedLevel] of checks) {
      const user = byId.get(uid);
      if (!user || !user.active || user.role !== 'officer' || user.officer_level !== expectedLevel) {
        throw new AppError(
          400,
          'invalid_officer',
          `User ${uid} must be an active Level ${expectedLevel} officer.`
        );
      }
    }

    const clockAt = await readClockNow(client);
    const { rows: updatedRows } = await client.query(
      `UPDATE routing_rules
       SET l1_id = $1, l2_id = $2, l3_id = $3
       WHERE id = $4
       RETURNING id, category, package_id, l1_id, l2_id, l3_id`,
      [l1Id, l2Id, l3Id, id]
    );

    await client.query(
      `INSERT INTO audit_log (actor_id, action, entity, entity_id, old, new, clock_at, visibility)
       VALUES ($1, 'routing_rule.update', 'routing_rule', $2, $3, $4, $5, 'staff')`,
      [
        actorId,
        String(id),
        JSON.stringify({ l1Id: existing.l1_id, l2Id: existing.l2_id, l3Id: existing.l3_id }),
        JSON.stringify({ l1Id, l2Id, l3Id }),
        clockAt.toISO()
      ]
    );

    await client.query('COMMIT');
    const updated = updatedRows[0];
    return {
      id: updated.id,
      category: updated.category,
      packageId: updated.package_id,
      l1Id: updated.l1_id,
      l2Id: updated.l2_id,
      l3Id: updated.l3_id
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
