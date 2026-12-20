const { env } = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { createApp } = require('./app');
const { purgeExpiredArchived } = require('./services/archiveService');
const { anonymizeExpiredAuditPii } = require('./services/retentionService');

const PURGE_INTERVAL_MS = 6 * 60 * 60 * 1000; // Every 6 hours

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

  // Periodic archive retention auto-purge (7-14 day policy) & audit IP/UA anonymization (default 60 days)
  const runPurgeSafely = () => {
    purgeExpiredArchived()
      .then((res) => {
        if (res.totalDeleted > 0) {
          console.log(`[ARCHIVE_AUTO_PURGE] Purged ${res.totalDeleted} expired archived records.`);
        }
      })
      .catch((err) => console.error('[ARCHIVE_AUTO_PURGE_ERROR]', err.message));

    anonymizeExpiredAuditPii()
      .then((res) => {
        if (res.anonymizedCount > 0) {
          console.log(`[AUDIT_PII_RETENTION] Anonymized IP/UA on ${res.anonymizedCount} logs older than ${res.retentionDays}d.`);
        }
      })
      .catch((err) => console.error('[AUDIT_PII_RETENTION_ERROR]', err.message));
  };
  const initialPurgeTimer = setTimeout(runPurgeSafely, 15_000);
  initialPurgeTimer.unref();
  const purgeInterval = setInterval(runPurgeSafely, PURGE_INTERVAL_MS);
  purgeInterval.unref();

  const shutdown = async () => {
    clearTimeout(initialPurgeTimer);
    clearInterval(purgeInterval);
    await disconnectDB();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap();
