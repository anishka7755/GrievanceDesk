import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { loadEnv } from '../config/env.js';
import { AppError } from './errors.js';

/**
 * Inspect file magic bytes to determine a safe MIME type and canonical extension.
 * Never trusts client-supplied Content-Type or filename extensions.
 * @param {Buffer} buffer
 * @returns {{ mime: string, ext: string } | null}
 */
export function detectFileTypeFromBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    return null;
  }

  // PDF: %PDF-
  if (
    buffer.length >= 5 &&
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return { mime: 'application/pdf', ext: '.pdf' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: '.png' };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: '.jpg' };
  }

  // GIF: GIF87a or GIF89a
  if (
    buffer.length >= 6 &&
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return { mime: 'image/gif', ext: '.gif' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: '.webp' };
  }

  return null;
}

/**
 * Sanitize an original filename for safe storage and Content-Disposition headers.
 * @param {string} rawName
 * @returns {string}
 */
export function sanitizeOriginalName(rawName) {
  const base = path.basename(String(rawName || 'attachment')).replace(/[\r\n"\\/\0]/g, '_').trim();
  if (!base) return 'attachment';
  return base.slice(0, 200);
}

/**
 * Resolve the configured upload directory and byte limit.
 * @param {{ uploadDir?: string, maxUploadMb?: number }} [options]
 */
export function getUploadConfig(options = {}) {
  const env = loadEnv();
  const uploadDir = path.resolve(options.uploadDir || env.UPLOAD_DIR);
  const maxUploadMb = options.maxUploadMb ?? env.MAX_UPLOAD_MB;
  const maxBytes = Math.floor(maxUploadMb * 1024 * 1024);
  return { uploadDir, maxBytes, maxUploadMb };
}

/**
 * Validate uploaded bytes and persist them under a random filename.
 * @param {{ buffer: Buffer, originalname?: string }} file
 * @param {{ uploadDir?: string, maxUploadMb?: number }} [options]
 * @returns {Promise<{ originalName: string, storedName: string, mime: string, sizeBytes: number, filePath: string }>}
 */
export async function validateAndStoreUpload(file, options = {}) {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw new AppError(400, 'invalid_input', 'A non-empty file is required.');
  }

  const { uploadDir, maxBytes, maxUploadMb } = getUploadConfig(options);
  if (file.buffer.length > maxBytes) {
    throw new AppError(400, 'file_too_large', `File exceeds the ${maxUploadMb} MB limit.`);
  }

  const detected = detectFileTypeFromBytes(file.buffer);
  if (!detected) {
    throw new AppError(
      400,
      'invalid_file_type',
      'Unsupported file content. Allowed types: PDF, PNG, JPEG, GIF, WebP.'
    );
  }

  const originalName = sanitizeOriginalName(file.originalname);
  const storedName = `${crypto.randomUUID()}${detected.ext}`;
  await fs.mkdir(uploadDir, { recursive: true });
  const filePath = path.join(uploadDir, storedName);
  await fs.writeFile(filePath, file.buffer, { flag: 'wx' });

  return {
    originalName,
    storedName,
    mime: detected.mime,
    sizeBytes: file.buffer.length,
    filePath
  };
}

/**
 * Resolve an existing stored filename safely inside the upload directory.
 * @param {string} storedName
 * @param {{ uploadDir?: string }} [options]
 * @returns {string}
 */
export function resolveStoredFilePath(storedName, options = {}) {
  const { uploadDir } = getUploadConfig(options);
  const safeBase = path.basename(String(storedName || ''));
  if (!safeBase || safeBase !== storedName) {
    throw new AppError(404, 'not_found', 'Attachment not found.');
  }
  const fullPath = path.resolve(uploadDir, safeBase);
  if (!fullPath.startsWith(`${uploadDir}${path.sep}`)) {
    throw new AppError(404, 'not_found', 'Attachment not found.');
  }
  return fullPath;
}

/**
 * Remove a stored file if it exists (used for transaction rollback cleanup).
 * @param {string} storedName
 * @param {{ uploadDir?: string }} [options]
 */
export async function removeStoredFile(storedName, options = {}) {
  try {
    const filePath = resolveStoredFilePath(storedName, options);
    await fs.unlink(filePath);
  } catch {
    // Ignore missing files during cleanup
  }
}
