import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import multer from 'multer';
import { ZodError } from 'zod';
import { loadEnv } from './config/env.js';
import { getAppPool } from './db/pool.js';
import {
  attachUser,
  createLoginRateLimiter,
  requireSameOrigin
} from './middleware/auth.js';
import { createAdminRouter } from './routes/admin.js';
import { createAdminClockRouter } from './routes/adminClock.js';
import { createAdminRoutingRouter } from './routes/adminRouting.js';
import { createAuthRouter } from './routes/auth.js';
import { createDashboardRouter } from './routes/dashboard.js';
import { createGrievancesRouter } from './routes/grievances.js';
import { createMetaRouter } from './routes/meta.js';
import { createNotificationsRouter } from './routes/notifications.js';
import { createThreadRouter } from './routes/thread.js';
import { AppError } from './services/errors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

/**
 * Create the Express application instance.
 * @param {{ pool?: import('pg').Pool, loginRateLimiter?: import('express').RequestHandler }} [options]
 * @returns {import('express').Express}
 */
export function createApp(options = {}) {
  const app = express();
  app.set('trust proxy', 1);
  const pool = options.pool || getAppPool();
  const devMode = options.devMode ?? loadEnv().DEV_MODE;
  const loginRateLimiter = options.loginRateLimiter || createLoginRateLimiter();

  app.use(helmet());
  app.use(express.json({ limit: '1mb' }));
  app.use(requireSameOrigin);
  app.use(attachUser(pool));

  if (fs.existsSync(CLIENT_DIST)) {
    app.use(express.static(CLIENT_DIST));
    // Serve the React SPA for browser page navigations/refreshes (Accept: text/html),
    // while letting API fetch/JSON requests and file downloads reach the API routers.
    app.use((req, res, next) => {
      if (
        req.method === 'GET' &&
        req.headers.accept &&
        req.headers.accept.includes('text/html') &&
        !req.path.startsWith('/attachments/') &&
        !req.path.startsWith('/internal-attachments/') &&
        req.path !== '/health'
      ) {
        return res.sendFile(path.join(CLIENT_DIST, 'index.html'));
      }
      return next();
    });
  }

  app.get('/health', async (_req, res) => {
    try {
      const { rows } = await pool.query(
        'SELECT offset_seconds FROM app_clock WHERE id = 1'
      );
      const offsetSeconds = rows[0] ? Number(rows[0].offset_seconds) : 0;
      res.status(200).json({ ok: true, db: 'connected', clockOffsetSeconds: offsetSeconds });
    } catch (err) {
      res.status(503).json({ error: 'service_unavailable', reason: err.message });
    }
  });

  app.use(createAuthRouter({ pool, loginRateLimiter, devMode }));
  app.use(createMetaRouter({ pool, devMode }));
  app.use(createGrievancesRouter({ pool }));
  app.use(createNotificationsRouter({ pool }));
  app.use(createThreadRouter({ pool, uploadOptions: options.uploadOptions }));
  app.use(createDashboardRouter({ pool }));
  app.use(createAdminRouter({ pool }));
  app.use(createAdminRoutingRouter({ pool }));
  if (devMode) {
    app.use(createAdminClockRouter({ pool }));
  }

  if (fs.existsSync(CLIENT_DIST)) {
    app.get(/^\/(?!auth|me|meta|grievances|attachments|internal-attachments|notifications|dashboard|admin|health).*/, (_req, res) => {
      res.sendFile(path.join(CLIENT_DIST, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({ error: err.error, reason: err.reason });
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'file_too_large', reason: 'Uploaded file exceeds size limit.' });
      }
      return res.status(400).json({ error: 'invalid_input', reason: err.message });
    }
    if (err instanceof ZodError) {
      const issue = err.issues[0];
      const field = issue?.path?.join('.') || 'input';
      return res.status(400).json({
        error: 'invalid_input',
        reason: `${field}: ${issue?.message || 'Invalid input.'}`
      });
    }
    return res.status(500).json({ error: 'internal_error', reason: 'Unexpected server error.' });
  });

  return app;
}
