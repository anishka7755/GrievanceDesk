import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  POSTGRES_DB: z.string().min(1).default('grievance'),
  POSTGRES_USER: z.string().min(1).default('postgres'),
  POSTGRES_PASSWORD: z.string().min(1).default('dev_only_password'),
  APP_DB_PASSWORD: z.string().min(1).default('dev_only_app_password'),
  DATABASE_URL: z.string().min(1),
  ADMIN_DATABASE_URL: z.string().min(1).optional(),
  SESSION_SECRET: z.string().min(16).default('dev_only_change_me_32_chars_minimum'),
  DEV_MODE: z.string().default('false').transform((v) => v === 'true'),
  TZ: z.string().default('Asia/Kolkata'),
  UPLOAD_DIR: z.string().min(1).default('./uploads'),
  MAX_UPLOAD_MB: z.coerce.number().positive().default(5),
  WORKER_POLL_SECONDS: z.coerce.number().int().positive().default(5)
});

/**
 * Load and validate runtime configuration from environment variables.
 * @returns {z.infer<typeof envSchema>}
 */
export function loadEnv() {
  return envSchema.parse(process.env);
}
