const crypto = require('crypto');
const { env } = require('../config/env');

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

function generateOtpCode() {
  return crypto.randomInt(100000, 1000000).toString();
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function hashOtp(email, purpose, code) {
  const payload = `${normalizeEmail(email)}:${purpose}:${String(code).trim()}`;
  return crypto.createHmac('sha256', env.jwtSecret).update(payload).digest('hex');
}

function verifyOtpHash(email, purpose, code, expectedHash) {
  const actualHash = hashOtp(email, purpose, code);
  const actualBuf = Buffer.from(actualHash, 'hex');
  const expectedBuf = Buffer.from(String(expectedHash || ''), 'hex');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

module.exports = {
  OTP_TTL_MS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_MAX_ATTEMPTS,
  generateOtpCode,
  normalizeEmail,
  hashOtp,
  verifyOtpHash,
};
