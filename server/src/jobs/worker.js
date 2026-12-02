import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadEnv } from '../config/env.js';
import { getAppPool, closePools } from '../db/pool.js';
import { runEscalationSweep } from '../services/escalationService.js';
import { autoCloseExpiredResolved } from '../services/grievanceService.js';

let running = true;

/**
 * Single worker tick: runs overdue escalations and auto-closes expired dispute windows.
 * @param {import('pg').Pool} [pool]
 * @returns {Promise<{ escalated: number, autoClosed: number }>}
 */
export async function runWorkerTick(pool = getAppPool()) {
  const escalated = await runEscalationSweep(pool);
  const autoClosed = await autoCloseExpiredResolved(pool);
  return { escalated, autoClosed };
}

async function startWorker() {
  const env = loadEnv();
  const pollMs = env.WORKER_POLL_SECONDS * 1000;
  console.log(`Worker started (poll every ${env.WORKER_POLL_SECONDS}s)`);
  while (running) {
    try {
      await runWorkerTick(getAppPool());
    } catch (err) {
      console.error('Worker tick error:', err.message);
    }
    if (!running) break;
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
  await closePools();
}

function stop() {
  running = false;
}

const isEntrypoint =
  Boolean(process.argv[1]) && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isEntrypoint) {
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  startWorker();
}
