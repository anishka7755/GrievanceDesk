import express from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { AppError } from '../services/errors.js';
import { listRoutingRules, updateRoutingRule } from '../services/routingService.js';

const updateRoutingSchema = z.object({
  l1Id: z.coerce.number().int().positive(),
  l2Id: z.coerce.number().int().positive(),
  l3Id: z.coerce.number().int().positive()
});

/**
 * Create admin routing rules router.
 * @param {{ pool: import('pg').Pool }} params
 */
export function createAdminRoutingRouter({ pool }) {
  const router = express.Router();

  router.get('/admin/routing', requireAuth, requireRole('admin'), async (_req, res, next) => {
    try {
      const rules = await listRoutingRules(pool);
      res.status(200).json({ rules });
    } catch (err) {
      next(err);
    }
  });

  router.put('/admin/routing/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new AppError(400, 'invalid_input', 'Invalid routing rule ID.');
      }
      const { l1Id, l2Id, l3Id } = updateRoutingSchema.parse(req.body);
      const rule = await updateRoutingRule(pool, {
        id,
        l1Id,
        l2Id,
        l3Id,
        actorId: req.user.id
      });
      res.status(200).json({ rule });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
