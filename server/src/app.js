import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import { getAppPool } from './db/pool.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

/**
 * Create the Express application instance.
 * @returns {import('express').Express}
 */
export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', async (_req, res) => {
    try {
      const pool = getAppPool();
      const { rows } = await pool.query(
        'SELECT offset_seconds FROM app_clock WHERE id = 1'
      );
      const offsetSeconds = rows[0] ? Number(rows[0].offset_seconds) : 0;
      res.status(200).json({ ok: true, db: 'connected', clockOffsetSeconds: offsetSeconds });
    } catch (err) {
      res.status(503).json({ error: 'service_unavailable', reason: err.message });
    }
  });

  if (fs.existsSync(CLIENT_DIST)) {
    app.use(express.static(CLIENT_DIST));
    app.get('/', (_req, res) => {
      res.sendFile(path.join(CLIENT_DIST, 'index.html'));
    });
  }

  return app;
}
