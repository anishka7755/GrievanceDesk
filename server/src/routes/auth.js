import express from 'express';
import { z } from 'zod';
import { SESSION_COOKIE_NAME, requireAuth } from '../middleware/auth.js';
import { loginWithPassword, logoutSession } from '../services/authService.js';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

/**
 * Create authentication router (/auth/login, /auth/logout, /me).
 * @param {{ pool: import('pg').Pool, loginRateLimiter: import('express').RequestHandler }} params
 */
export function createAuthRouter({ pool, loginRateLimiter }) {
  const router = express.Router();

  router.post('/auth/login', loginRateLimiter, async (req, res, next) => {
    try {
      const { email, password } = loginSchema.parse(req.body);
      const { sessionId, expiresAt, user } = await loginWithPassword(pool, { email, password });

      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        expires: expiresAt
      });

      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/logout', async (req, res, next) => {
    try {
      await logoutSession(pool, req.sessionId);
      res.clearCookie(SESSION_COOKIE_NAME, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/'
      });
      res.status(200).json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, (req, res) => {
    res.status(200).json({ user: req.user });
  });

  return router;
}
