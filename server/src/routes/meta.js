import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getMeta } from '../services/metaService.js';

/**
 * Create metadata router (GET /meta).
 * @param {{ pool: import('pg').Pool, devMode?: boolean }} params
 */
export function createMetaRouter({ pool, devMode }) {
  const router = express.Router();

  router.get('/meta', requireAuth, async (_req, res, next) => {
    try {
      const meta = await getMeta(pool, { devMode });
      res.status(200).json(meta);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
