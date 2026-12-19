const { env } = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { createApp } = require('./app');

async function bootstrap() {
  try {
    await connectDB();
  } catch (err) {
    console.error('[DB_CONNECTION_FAILED] Ensure PostgreSQL is running and DATABASE_URL is configured in Backend/.env.');
    console.error(err.message);
    process.exit(1);
  }

  const app = createApp();
  const host = process.env.HOST || '127.0.0.1';
  const server = app.listen(env.port, host, (err) => {
    if (err) {
      console.error(`[SERVER_LISTEN_FAILED] Could not bind ${host}:${env.port} (${err.code || err.message})`);
      disconnectDB().finally(() => process.exit(1));
      return;
    }
    console.log(`Porsino server listening on http://localhost:${env.port}`);
  });

  server.on('error', (err) => {
    console.error(`[SERVER_ERROR] ${err.code || ''} ${err.message}`);
    disconnectDB().finally(() => process.exit(1));
  });

  const shutdown = async () => {
    await disconnectDB();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap();
