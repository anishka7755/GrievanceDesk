import express from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  getClockState,
  listClockEvents,
  resetSampleData,
  updateTestClock
} from '../services/clockService.js';
import { AppError } from '../services/errors.js';

const updateClockSchema = z
  .object({
    clockAt: z.string().min(1).optional(),
    jumpDays: z.coerce.number().optional(),
    jumpHours: z.coerce.number().optional(),
    reset: z.boolean().optional()
  })
  .refine(
    (v) =>
      v.reset === true ||
      v.clockAt !== undefined ||
      v.jumpDays !== undefined ||
      v.jumpHours !== undefined,
    { message: 'Provide clockAt, jumpDays, jumpHours, or reset: true.' }
  );

/**
 * Create admin test-clock router (mounted only when DEV_MODE=true).
 * @param {{ pool: import('pg').Pool }} params
 */
export function createAdminClockRouter({ pool }) {
  const router = express.Router();

  router.get('/admin/clock', requireAuth, requireRole('admin'), async (_req, res, next) => {
    try {
      const [state, recentEvents] = await Promise.all([
        getClockState(pool),
        listClockEvents(pool, 25)
      ]);
      res.status(200).json({ ...state, recentEvents });
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/clock/reset-sample-data', requireAuth, requireRole('admin'), async (req, res, next) => {
    try {
      const result = await resetSampleData(pool, { actorId: req.user.id });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.put('/admin/clock', requireAuth, requireRole('admin'), async (req, res, next) => {
    try {
      const parsed = updateClockSchema.parse(req.body);
      if (parsed.clockAt !== undefined && (parsed.jumpDays !== undefined || parsed.jumpHours !== undefined)) {
        throw new AppError(400, 'invalid_input', 'Provide either clockAt or jumpDays/jumpHours, not both.');
      }
      const result = await updateTestClock(pool, {
        actorId: req.user.id,
        clockAt: parsed.clockAt,
        jumpDays: parsed.jumpDays,
        jumpHours: parsed.jumpHours,
        reset: parsed.reset
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
