import { createApp } from './app.js';
import { validateEnv } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { logger } from './lib/logger.js';

// 1. Validate environment variables at boot; refuse to start if invalid (SEC-061)
const env = validateEnv();

// 2. Global process safety handlers (SEC-064)
process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, 'Unhandled Promise rejection');
  process.exit(1);
});

process.on('uncaughtException', (error) => {
  logger.fatal({ err: error }, 'Uncaught Exception');
  process.exit(1);
});

// 3. Connect to database
try {
  await connectDatabase(env.MONGODB_URI, env.NODE_ENV);
  logger.info('Connected to MongoDB successfully');
} catch (err) {
  logger.fatal({ err }, 'Failed to connect to MongoDB at boot');
  process.exit(1);
}

// 4. Create and start HTTP server
const app = createApp({ env });
const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, nodeEnv: env.NODE_ENV }, 'API server listening');
});

// 5. Server hardening: request, headers, and keep-alive timeouts (configurable via env with Node 24 compliant relationships)
// Ref: https://nodejs.org/docs/latest-v24.x/api/http.html#serverheaderstimeout
server.requestTimeout = env.SERVER_REQUEST_TIMEOUT;
server.headersTimeout = env.SERVER_HEADERS_TIMEOUT;
server.keepAliveTimeout = env.SERVER_KEEP_ALIVE_TIMEOUT;

// 6. Graceful shutdown handler
async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, 'Received termination signal, initiating graceful shutdown');
  server.close(async () => {
    logger.info('HTTP server closed');
    try {
      await disconnectDatabase();
      logger.info('MongoDB disconnected cleanly');
      process.exit(0);
    } catch (err) {
      logger.error({ err }, 'Error during database disconnect');
      process.exit(1);
    }
  });

  // Force close if graceful shutdown hangs
  setTimeout(() => {
    logger.fatal('Graceful shutdown timed out, force terminating');
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
