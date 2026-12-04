import express from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  createCompany,
  createHoliday,
  createPackage,
  createUser,
  deleteHoliday,
  listHolidays,
  listPackages,
  listUsersAndCompanies,
  updateUser
} from '../services/adminService.js';
import { AppError } from '../services/errors.js';

const holidaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD.'),
  name: z.string().trim().min(1, 'Holiday name is required.').max(120)
});

const createUserSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.').max(120),
  email: z.string().trim().email('Valid email is required.'),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(100),
  role: z.enum(['contractor', 'officer', 'admin']),
  companyId: z.coerce.number().int().positive().nullable().optional(),
  officerLevel: z.coerce.number().int().min(1).max(3).nullable().optional()
});

const updateUserSchema = z.object({
  active: z.boolean().optional(),
  name: z.string().trim().min(1).max(120).optional()
});

const createPackageSchema = z.object({
  code: z.string().trim().min(1, 'Package code is required.').max(30),
  name: z.string().trim().min(1, 'Package name is required.').max(160)
});

const createCompanySchema = z.object({
  name: z.string().trim().min(2, 'Company name must be at least 2 characters.').max(160)
});

/**
 * Create admin governance router for holidays, users, and packages.
 * @param {{ pool: import('pg').Pool }} params
 */
export function createAdminRouter({ pool }) {
  const router = express.Router();

  router.get('/admin/holidays', requireAuth, requireRole('admin'), async (_req, res, next) => {
    try {
      const holidays = await listHolidays(pool);
      res.status(200).json({ holidays });
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/holidays', requireAuth, requireRole('admin'), async (req, res, next) => {
    try {
      const parsed = holidaySchema.parse(req.body);
      const holiday = await createHoliday(pool, {
        date: parsed.date,
        name: parsed.name,
        actorId: req.user.id
      });
      res.status(201).json({ holiday });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/admin/holidays/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new AppError(400, 'invalid_input', 'Invalid holiday ID.');
      }
      const result = await deleteHoliday(pool, { id, actorId: req.user.id });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin/users', requireAuth, requireRole('admin'), async (_req, res, next) => {
    try {
      const data = await listUsersAndCompanies(pool);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/users', requireAuth, requireRole('admin'), async (req, res, next) => {
    try {
      const parsed = createUserSchema.parse(req.body);
      const user = await createUser(pool, {
        ...parsed,
        actorId: req.user.id
      });
      res.status(201).json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/admin/users/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new AppError(400, 'invalid_input', 'Invalid user ID.');
      }
      const parsed = updateUserSchema.parse(req.body);
      const user = await updateUser(pool, {
        id,
        active: parsed.active,
        name: parsed.name,
        actorId: req.user.id
      });
      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin/packages', requireAuth, requireRole('admin'), async (_req, res, next) => {
    try {
      const packages = await listPackages(pool);
      res.status(200).json({ packages });
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/packages', requireAuth, requireRole('admin'), async (req, res, next) => {
    try {
      const parsed = createPackageSchema.parse(req.body);
      const pkg = await createPackage(pool, {
        code: parsed.code,
        name: parsed.name,
        actorId: req.user.id
      });
      res.status(201).json({ package: pkg });
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/companies', requireAuth, requireRole('admin'), async (req, res, next) => {
    try {
      const parsed = createCompanySchema.parse(req.body);
      const company = await createCompany(pool, {
        name: parsed.name,
        actorId: req.user.id
      });
      res.status(201).json({ company });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
