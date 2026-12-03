import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getDashboardData } from '../services/dashboardService.js';
import { AppError } from '../services/errors.js';

/**
 * Create staff dashboard router (Admin, Level 2, Level 3).
 * @param {{ pool: import('pg').Pool }} params
 */
export function createDashboardRouter({ pool }) {
  const router = express.Router();

  router.get('/dashboard', requireAuth, async (req, res, next) => {
    try {
      const isAllowed =
        req.user.role === 'admin' ||
        (req.user.role === 'officer' && (req.user.officerLevel === 2 || req.user.officerLevel === 3));
      if (!isAllowed) {
        throw new AppError(403, 'forbidden', 'Dashboard is available to Level 2, Level 3, and Admin staff only.');
      }

      const data = await getDashboardData(pool);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
