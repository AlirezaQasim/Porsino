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
  const server = app.listen(env.port, () => {
    console.log(`Porsino server listening on http://localhost:${env.port}`);
  });

  const shutdown = async () => {
    await disconnectDB();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap();
