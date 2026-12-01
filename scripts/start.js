import { spawn } from 'node:child_process';
import { setupDatabase } from '../server/src/db/setup.js';
import { closePools } from '../server/src/db/pool.js';

/**
 * One-command local startup: apply schema + seed, build client if needed, then start web and worker.
 */
async function main() {
  await setupDatabase();
  await closePools();
  console.log('Setup and seed complete. Starting web and worker...');

  const children = [
    spawn(process.execPath, ['server/src/index.js'], { stdio: 'inherit' }),
    spawn(process.execPath, ['server/src/jobs/worker.js'], { stdio: 'inherit' })
  ];

  const shutdown = (signal) => {
    for (const child of children) {
      if (!child.killed) child.kill(signal);
    }
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  for (const child of children) {
    child.on('exit', (code) => {
      if (code && code !== 0) {
        shutdown('SIGTERM');
        process.exit(code);
      }
    });
  }
}

main().catch(async (err) => {
  console.error('Startup failed:', err);
  await closePools();
  process.exit(1);
});
