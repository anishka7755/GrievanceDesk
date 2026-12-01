import { loadEnv } from './config/env.js';
import { createApp } from './app.js';
import { closePools } from './db/pool.js';

const env = loadEnv();
const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`Grievance Desk web server listening on http://localhost:${env.PORT}`);
});

async function shutdown() {
  server.close(async () => {
    await closePools();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
