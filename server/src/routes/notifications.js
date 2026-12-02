import express from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import {
  listNotifications,
  markNotificationsRead
} from '../services/notificationService.js';

const readSchema = z.object({
  ids: z.array(z.coerce.number().int().positive()).max(200).optional()
});

/**
 * Create notification routes for the signed-in user.
 * @param {{ pool: import('pg').Pool }} params
 */
export function createNotificationsRouter({ pool }) {
  const router = express.Router();

  router.get('/notifications', requireAuth, async (req, res, next) => {
    try {
      const unreadOnly = req.query.unreadOnly === 'true';
      const limit = req.query.limit ? Number(req.query.limit) : 50;
      const result = await listNotifications(pool, { actor: req.user, unreadOnly, limit });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/notifications/read', requireAuth, async (req, res, next) => {
    try {
      const { ids } = readSchema.parse(req.body || {});
      const result = await markNotificationsRead(pool, { actor: req.user, ids });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
