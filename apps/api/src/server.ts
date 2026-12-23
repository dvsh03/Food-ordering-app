import { createServer } from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { startMaintenanceJobs } from './jobs/maintenance.js';
import { initSocketServer } from './sockets/index.js';

const app = createApp();
const server = createServer(app);
initSocketServer(server);
const stopJobs = startMaintenanceJobs();

server.listen(env.PORT, () => {
  console.log(`API server listening on http://localhost:${env.PORT}`);
});

async function shutdown(signal: string) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  stopJobs();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
