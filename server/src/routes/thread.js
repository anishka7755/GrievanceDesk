import express from 'express';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../services/errors.js';
import {
  createAttachment,
  createInternalAttachment,
  createInternalNote,
  createMessage,
  getAttachmentForDownload,
  getGrievanceHistory,
  getInternalAttachmentForDownload,
  listAttachments,
  listInternalAttachments,
  listInternalNotes,
  listMessages
} from '../services/threadService.js';
import { getUploadConfig } from '../services/uploadService.js';

const bodySchema = z.object({
  body: z.string().trim().min(1).max(5000)
});

function parseId(raw, label = 'ID') {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(400, 'invalid_input', `Invalid ${label}.`);
  }
  return num;
}

function sendAttachmentDownload(res, attachment) {
  res.setHeader('Content-Type', attachment.mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.download(attachment.filePath, attachment.originalName);
}

/**
 * Create routes for public thread, internal notes/files, and grievance history.
 * @param {{ pool: import('pg').Pool, uploadOptions?: { uploadDir?: string, maxUploadMb?: number } }} params
 */
export function createThreadRouter({ pool, uploadOptions }) {
  const router = express.Router();
  const { maxBytes } = getUploadConfig(uploadOptions);
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1 }
  });

  router.get('/grievances/:id/messages', requireAuth, async (req, res, next) => {
    try {
      const grievanceId = parseId(req.params.id, 'grievance ID');
      const messages = await listMessages(pool, { actor: req.user, grievanceId });
      res.status(200).json({ messages });
    } catch (err) {
      next(err);
    }
  });

  router.post('/grievances/:id/messages', requireAuth, async (req, res, next) => {
    try {
      const grievanceId = parseId(req.params.id, 'grievance ID');
      const { body } = bodySchema.parse(req.body);
      const message = await createMessage(pool, { actor: req.user, grievanceId, body });
      res.status(201).json({ message });
    } catch (err) {
      next(err);
    }
  });

  router.get('/grievances/:id/attachments', requireAuth, async (req, res, next) => {
    try {
      const grievanceId = parseId(req.params.id, 'grievance ID');
      const attachments = await listAttachments(pool, { actor: req.user, grievanceId });
      res.status(200).json({ attachments });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/grievances/:id/attachments',
    requireAuth,
    upload.single('file'),
    async (req, res, next) => {
      try {
        const grievanceId = parseId(req.params.id, 'grievance ID');
        const attachment = await createAttachment(pool, {
          actor: req.user,
          grievanceId,
          file: req.file,
          uploadOptions
        });
        res.status(201).json({ attachment });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/attachments/:id', requireAuth, async (req, res, next) => {
    try {
      const attachmentId = parseId(req.params.id, 'attachment ID');
      const attachment = await getAttachmentForDownload(pool, {
        actor: req.user,
        attachmentId,
        uploadOptions
      });
      sendAttachmentDownload(res, attachment);
    } catch (err) {
      next(err);
    }
  });

  router.get('/grievances/:id/internal-notes', requireAuth, async (req, res, next) => {
    try {
      const grievanceId = parseId(req.params.id, 'grievance ID');
      const notes = await listInternalNotes(pool, { actor: req.user, grievanceId });
      res.status(200).json({ notes });
    } catch (err) {
      next(err);
    }
  });

  router.post('/grievances/:id/internal-notes', requireAuth, async (req, res, next) => {
    try {
      const grievanceId = parseId(req.params.id, 'grievance ID');
      const { body } = bodySchema.parse(req.body);
      const note = await createInternalNote(pool, { actor: req.user, grievanceId, body });
      res.status(201).json({ note });
    } catch (err) {
      next(err);
    }
  });

  router.get('/grievances/:id/internal-attachments', requireAuth, async (req, res, next) => {
    try {
      const grievanceId = parseId(req.params.id, 'grievance ID');
      const attachments = await listInternalAttachments(pool, { actor: req.user, grievanceId });
      res.status(200).json({ attachments });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/grievances/:id/internal-attachments',
    requireAuth,
    upload.single('file'),
    async (req, res, next) => {
      try {
        const grievanceId = parseId(req.params.id, 'grievance ID');
        const attachment = await createInternalAttachment(pool, {
          actor: req.user,
          grievanceId,
          file: req.file,
          uploadOptions
        });
        res.status(201).json({ attachment });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/internal-attachments/:id', requireAuth, async (req, res, next) => {
    try {
      const attachmentId = parseId(req.params.id, 'attachment ID');
      const attachment = await getInternalAttachmentForDownload(pool, {
        actor: req.user,
        attachmentId,
        uploadOptions
      });
      sendAttachmentDownload(res, attachment);
    } catch (err) {
      next(err);
    }
  });

  router.get('/grievances/:id/history', requireAuth, async (req, res, next) => {
    try {
      const grievanceId = parseId(req.params.id, 'grievance ID');
      const history = await getGrievanceHistory(pool, { actor: req.user, grievanceId });
      res.status(200).json({ history });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
