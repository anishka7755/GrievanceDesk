import express from 'express';
import { z } from 'zod';
import { CATEGORIES } from '../db/seed.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { AppError } from '../services/errors.js';
import {
  checkDuplicates,
  createGrievance,
  getGrievanceById,
  linkDuplicateNote,
  listGrievances,
  transitionGrievance
} from '../services/grievanceService.js';

const createGrievanceSchema = z.object({
  packageId: z.coerce.number().int().positive(),
  category: z.enum(CATEGORIES),
  subject: z.string().trim().min(3).max(200),
  description: z.string().trim().min(5).max(5000),
  amount: z.union([z.coerce.number().nonnegative(), z.null()]).optional(),
  reference: z.string().trim().max(120).nullable().optional(),
  confirmDuplicates: z.boolean().optional(),
  duplicateReason: z.string().trim().max(1000).nullable().optional(),
  linkedTo: z.coerce.number().int().positive().nullable().optional()
});

const checkDuplicatesSchema = z.object({
  packageId: z.coerce.number().int().positive(),
  category: z.enum(CATEGORIES),
  subject: z.string().trim().min(3).max(200)
});

const linkNoteSchema = z.object({
  body: z.string().trim().min(1).max(5000)
});

function parseId(raw) {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(400, 'invalid_input', 'Invalid grievance ID.');
  }
  return num;
}

const ROUTE_TO_ACTION = {
  acknowledge: 'acknowledge',
  'start-review': 'start_review',
  ask: 'ask',
  reply: 'reply',
  resolve: 'resolve',
  accept: 'accept',
  dispute: 'dispute'
};

/**
 * Create grievance routes.
 * @param {{ pool: import('pg').Pool }} params
 */
export function createGrievancesRouter({ pool }) {
  const router = express.Router();

  router.get('/grievances', requireAuth, async (req, res, next) => {
    try {
      const result = await listGrievances(pool, {
        actor: req.user,
        filters: {
          q: req.query.q,
          status: req.query.status,
          level: req.query.level,
          category: req.query.category,
          packageId: req.query.packageId || req.query.package,
          tab: req.query.tab,
          page: req.query.page,
          pageSize: req.query.pageSize
        }
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/grievances/check-duplicates',
    requireAuth,
    requireRole('contractor'),
    async (req, res, next) => {
      try {
        const input = checkDuplicatesSchema.parse(req.body);
        const duplicates = await checkDuplicates(pool, { actor: req.user, input });
        res.status(200).json({ duplicates });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post('/grievances', requireAuth, requireRole('contractor'), async (req, res, next) => {
    try {
      const input = createGrievanceSchema.parse(req.body);
      const grievance = await createGrievance(pool, { actor: req.user, input });
      res.status(201).json({ grievance });
    } catch (err) {
      next(err);
    }
  });

  router.get('/grievances/:id', requireAuth, async (req, res, next) => {
    try {
      const grievanceId = parseId(req.params.id);
      const grievance = await getGrievanceById(pool, { actor: req.user, grievanceId });
      res.status(200).json({ grievance });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/grievances/:id/link-note',
    requireAuth,
    requireRole('contractor'),
    async (req, res, next) => {
      try {
        const grievanceId = parseId(req.params.id);
        const { body } = linkNoteSchema.parse(req.body);
        const message = await linkDuplicateNote(pool, { actor: req.user, grievanceId, body });
        res.status(201).json({ message });
      } catch (err) {
        next(err);
      }
    }
  );

  for (const [slug, action] of Object.entries(ROUTE_TO_ACTION)) {
    router.post(`/grievances/:id/${slug}`, requireAuth, async (req, res, next) => {
      try {
        const grievanceId = parseId(req.params.id);
        const grievance = await transitionGrievance(pool, {
          actor: req.user,
          grievanceId,
          action,
          payload: req.body || {}
        });
        res.status(200).json({ grievance });
      } catch (err) {
        next(err);
      }
    });
  }

  return router;
}
