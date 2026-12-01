import { loadEnv } from '../config/env.js';
import { getAppPool, closePools } from '../db/pool.js';

const env = loadEnv();
const pollMs = env.WORKER_POLL_SECONDS * 1000;
let running = true;

/**
 * Single worker tick; verifies DB connectivity and will run escalation/auto-close in M5.
 * @returns {Promise<void>}
 */
export async function runWorkerTick() {
  const pool = getAppPool();
  await pool.query('SELECT 1');
}

async function startWorker() {
  console.log(`Worker started (poll every ${env.WORKER_POLL_SECONDS}s)`);
  while (running) {
    try {
      await runWorkerTick();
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

process.on('SIGINT', stop);
process.on('SIGTERM', stop);

startWorker();
