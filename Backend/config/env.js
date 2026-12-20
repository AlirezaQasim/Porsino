const crypto = require('crypto');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  if (isProduction) {
    throw new Error('JWT_SECRET must be defined in production environment.');
  }
  jwtSecret = crypto.randomBytes(32).toString('hex');
  if (nodeEnv !== 'test') {
    console.warn('[SECURITY] JWT_SECRET is not set in Backend/.env; using ephemeral session secret for dev.');
  }
}

const env = {
  nodeEnv,
  isProduction,
  port: Number(process.env.PORT || 4000),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cookieDomain: process.env.COOKIE_DOMAIN || undefined,
  gmailUser: process.env.GMAIL_USER || '',
  gmailAppPassword: process.env.GMAIL_APP_PASSWORD || '',
  mailFromName: process.env.MAIL_FROM_NAME || 'Porsino Exam Platform',
  smtpHost: process.env.SMTP_HOST || 'smtp.gmail.com',
  smtpPort: Number(process.env.SMTP_PORT || 465),
  smtpSecure: process.env.SMTP_SECURE !== 'false',
  archiveRetentionDays: Math.min(14, Math.max(7, Number(process.env.ARCHIVE_RETENTION_DAYS || 14))),
  auditIpRetentionDays: Math.min(365, Math.max(7, Number(process.env.AUDIT_IP_RETENTION_DAYS || 60))),
};

function isMailConfigured() {
  return Boolean(env.gmailUser && env.gmailAppPassword);
}

module.exports = { env, isMailConfigured };
