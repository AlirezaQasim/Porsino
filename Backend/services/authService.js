const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { prisma } = require('../config/db');
const { env } = require('../config/env');
const { AppError } = require('../middleware/errorMiddleware');
const { loadUserAuthContext } = require('../middleware/authMiddleware');
const {
  OTP_TTL_MS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_MAX_ATTEMPTS,
  generateOtpCode,
  normalizeEmail,
  hashOtp,
  verifyOtpHash,
} = require('../utils/otp');
const { sendOtpEmail } = require('../utils/mailer');
const { logAudit } = require('../utils/audit');

const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

function signAccessToken(user) {
  return jwt.sign(
    {
      id: user.id,
      tv: user.tokenVersion,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn },
  );
}

async function generateUniqueUsername(email) {
  const local = normalizeEmail(email).split('@')[0].replace(/[^a-z0-9_.-]/g, '') || 'user';
  const base = local.slice(0, 20);
  const existing = await prisma.user.findUnique({ where: { username: base } });
  if (!existing) return base;
  return `${base}_${crypto.randomBytes(3).toString('hex')}`;
}

async function registerUser({ username, email, password, fullName, preferredLang = 'fa', fieldId = null, specialty = null, req }) {
  const normalizedEmail = normalizeEmail(email);
  const cleanUsername = username.trim();

  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ email: normalizedEmail }, { username: cleanUsername }],
    },
  });

  if (existing) {
    const field = existing.email === normalizedEmail ? 'EMAIL_EXISTS' : 'USERNAME_EXISTS';
    throw new AppError(409, field, existing.email === normalizedEmail ? 'Email already registered.' : 'Username already taken.');
  }

  const studentRole = await prisma.role.findUnique({ where: { code: 'STUDENT' } });
  if (!studentRole) {
    throw new AppError(500, 'SYSTEM_NOT_SEEDED', 'Default STUDENT role is missing. Please run database seed.');
  }

  const salt = await bcrypt.genSalt(12);
  const hashedPassword = await bcrypt.hash(password, salt);

  const created = await prisma.user.create({
    data: {
      username: cleanUsername,
      email: normalizedEmail,
      fullName: fullName || cleanUsername,
      password: hashedPassword,
      preferredLang,
      fieldId: fieldId || null,
      specialty: specialty || null,
      userRoles: {
        create: {
          roleId: studentRole.id,
          isActive: true,
        },
      },
    },
  });

  await logAudit({
    actorId: created.id,
    action: 'AUTH_REGISTER',
    targetType: 'User',
    targetId: created.id,
    req,
  });

  const user = await loadUserAuthContext(created.id);
  const token = signAccessToken(created);
  return { user, token };
}

async function loginWithPassword({ identifier, email, password, req }) {
  const lookup = (identifier || email || '').trim();
  const normalized = lookup.includes('@') ? normalizeEmail(lookup) : lookup;

  const userRecord = await prisma.user.findFirst({
    where: {
      OR: [{ email: normalized }, { username: lookup }],
    },
  });

  if (!userRecord || !userRecord.password) {
    await logAudit({
      action: 'AUTH_LOGIN_FAILED',
      targetType: 'User',
      targetId: lookup,
      status: 'FAILED',
      req,
      metadata: { reason: 'INVALID_CREDENTIALS' },
    });
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid username/email or password.');
  }

  if (userRecord.status === 'SUSPENDED') {
    throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account has been suspended by an administrator.');
  }

  if (userRecord.lockedUntil && userRecord.lockedUntil > new Date()) {
    throw new AppError(423, 'ACCOUNT_LOCKED', 'Account temporarily locked due to repeated failed attempts.', {
      lockedUntil: userRecord.lockedUntil,
    });
  }

  const passwordValid = await bcrypt.compare(password, userRecord.password);
  if (!passwordValid) {
    const nextCount = userRecord.failedLoginCount + 1;
    const shouldLock = nextCount >= MAX_FAILED_LOGINS;
    await prisma.user.update({
      where: { id: userRecord.id },
      data: {
        failedLoginCount: shouldLock ? 0 : nextCount,
        lockedUntil: shouldLock ? new Date(Date.now() + LOCKOUT_MS) : null,
      },
    });
    await logAudit({
      actorId: userRecord.id,
      action: 'AUTH_LOGIN_FAILED',
      targetType: 'User',
      targetId: userRecord.id,
      status: 'FAILED',
      req,
      metadata: { attempts: nextCount, locked: shouldLock },
    });
    throw new AppError(
      shouldLock ? 423 : 401,
      shouldLock ? 'ACCOUNT_LOCKED' : 'INVALID_CREDENTIALS',
      shouldLock ? 'Too many failed attempts. Account locked for 15 minutes.' : 'Invalid username/email or password.',
    );
  }

  await prisma.user.update({
    where: { id: userRecord.id },
    data: {
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
    },
  });

  await logAudit({
    actorId: userRecord.id,
    action: 'AUTH_LOGIN_PASSWORD',
    targetType: 'User',
    targetId: userRecord.id,
    req,
  });

  const user = await loadUserAuthContext(userRecord.id);
  const token = signAccessToken(userRecord);
  return { user, token };
}

async function requestEmailOtp({ email, purpose, lang = 'fa', req }) {
  const normalizedEmail = normalizeEmail(email);

  const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  if (purpose === 'RESET_PASSWORD' && !existingUser) {
    throw new AppError(404, 'EMAIL_NOT_FOUND', 'No account is registered with this email address.');
  }

  if (existingUser && existingUser.status === 'SUSPENDED') {
    throw new AppError(403, 'ACCOUNT_SUSPENDED', 'This account is suspended.');
  }

  const latestOtp = await prisma.emailOtp.findFirst({
    where: { email: normalizedEmail, purpose, usedAt: null },
    orderBy: { createdAt: 'desc' },
  });

  if (latestOtp && Date.now() - latestOtp.createdAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
    const retryAfterSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (Date.now() - latestOtp.createdAt.getTime())) / 1000);
    throw new AppError(429, 'OTP_COOLDOWN', `Please wait ${retryAfterSec} seconds before requesting another code.`, {
      retryAfterSec,
    });
  }

  const code = generateOtpCode();
  const codeHash = hashOtp(normalizedEmail, purpose, code);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  // Send real Gmail email before persisting active OTP so failed SMTP never invalidates prior state silently
  await sendOtpEmail({ to: normalizedEmail, code, purpose, lang });

  await prisma.emailOtp.updateMany({
    where: { email: normalizedEmail, purpose, usedAt: null },
    data: { usedAt: new Date() },
  });

  await prisma.emailOtp.create({
    data: {
      email: normalizedEmail,
      userId: existingUser ? existingUser.id : null,
      purpose,
      codeHash,
      maxAttempts: OTP_MAX_ATTEMPTS,
      expiresAt,
      requestIp: req?.ip || null,
    },
  });

  await logAudit({
    actorId: existingUser?.id || null,
    action: `AUTH_OTP_SENT_${purpose}`,
    targetType: 'User',
    targetId: normalizedEmail,
    req,
  });

  return {
    email: normalizedEmail,
    expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
    cooldownSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
  };
}

async function consumeValidOtp({ email, purpose, code }) {
  const normalizedEmail = normalizeEmail(email);

  const otpRecord = await prisma.emailOtp.findFirst({
    where: {
      email: normalizedEmail,
      purpose,
      usedAt: null,
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!otpRecord) {
    throw new AppError(400, 'OTP_NOT_FOUND', 'No active verification code found. Please request a new one.');
  }

  if (otpRecord.expiresAt < new Date()) {
    throw new AppError(400, 'OTP_EXPIRED', 'Verification code has expired. Please request a new one.');
  }

  if (otpRecord.attempts >= otpRecord.maxAttempts) {
    throw new AppError(429, 'OTP_MAX_ATTEMPTS', 'Maximum verification attempts exceeded. Request a new code.');
  }

  const matches = verifyOtpHash(normalizedEmail, purpose, code, otpRecord.codeHash);
  if (!matches) {
    await prisma.emailOtp.update({
      where: { id: otpRecord.id },
      data: { attempts: { increment: 1 } },
    });
    const remaining = Math.max(0, otpRecord.maxAttempts - (otpRecord.attempts + 1));
    throw new AppError(400, 'OTP_INVALID', 'Invalid 6-digit verification code.', { remainingAttempts: remaining });
  }

  await prisma.emailOtp.update({
    where: { id: otpRecord.id },
    data: { usedAt: new Date() },
  });

  return otpRecord;
}

async function verifyOtpLogin({ email, code, req }) {
  const normalizedEmail = normalizeEmail(email);
  await consumeValidOtp({ email: normalizedEmail, purpose: 'LOGIN', code });

  let userRecord = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  if (!userRecord) {
    const studentRole = await prisma.role.findUnique({ where: { code: 'STUDENT' } });
    if (!studentRole) {
      throw new AppError(500, 'SYSTEM_NOT_SEEDED', 'Default STUDENT role is missing.');
    }
    const username = await generateUniqueUsername(normalizedEmail);
    userRecord = await prisma.user.create({
      data: {
        username,
        email: normalizedEmail,
        fullName: username,
        emailVerifiedAt: new Date(),
        lastLoginAt: new Date(),
        userRoles: {
          create: {
            roleId: studentRole.id,
            isActive: true,
          },
        },
      },
    });
  } else {
    if (userRecord.status === 'SUSPENDED') {
      throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account is suspended.');
    }
    userRecord = await prisma.user.update({
      where: { id: userRecord.id },
      data: {
        emailVerifiedAt: userRecord.emailVerifiedAt || new Date(),
        failedLoginCount: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });
  }

  await logAudit({
    actorId: userRecord.id,
    action: 'AUTH_LOGIN_GMAIL_OTP',
    targetType: 'User',
    targetId: userRecord.id,
    req,
  });

  const user = await loadUserAuthContext(userRecord.id);
  const token = signAccessToken(userRecord);
  return { user, token };
}

async function resetPasswordWithOtp({ email, code, newPassword, req }) {
  const normalizedEmail = normalizeEmail(email);
  const userRecord = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  if (!userRecord) {
    throw new AppError(404, 'EMAIL_NOT_FOUND', 'No account found with this email.');
  }

  await consumeValidOtp({ email: normalizedEmail, purpose: 'RESET_PASSWORD', code });

  const salt = await bcrypt.genSalt(12);
  const hashedPassword = await bcrypt.hash(newPassword, salt);

  await prisma.user.update({
    where: { id: userRecord.id },
    data: {
      password: hashedPassword,
      emailVerifiedAt: userRecord.emailVerifiedAt || new Date(),
      failedLoginCount: 0,
      lockedUntil: null,
      tokenVersion: { increment: 1 },
    },
  });

  await logAudit({
    actorId: userRecord.id,
    action: 'AUTH_PASSWORD_RESET_OTP',
    targetType: 'User',
    targetId: userRecord.id,
    req,
  });

  return { reset: true };
}

async function updateProfile(userId, payload, req) {
  if (payload.username) {
    const duplicate = await prisma.user.findFirst({
      where: { username: payload.username, NOT: { id: userId } },
    });
    if (duplicate) {
      throw new AppError(409, 'USERNAME_EXISTS', 'Username is already in use.');
    }
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      ...(payload.username !== undefined ? { username: payload.username } : {}),
      ...(payload.fullName !== undefined ? { fullName: payload.fullName } : {}),
      ...(payload.preferredLang !== undefined ? { preferredLang: payload.preferredLang } : {}),
      ...(payload.avatar !== undefined ? { avatar: payload.avatar } : {}),
      ...(payload.fieldId !== undefined ? { fieldId: payload.fieldId } : {}),
      ...(payload.specialty !== undefined ? { specialty: payload.specialty } : {}),
    },
  });

  await logAudit({
    actorId: userId,
    action: 'USER_PROFILE_UPDATED',
    targetType: 'User',
    targetId: userId,
    req,
  });

  return loadUserAuthContext(userId);
}

async function changePassword(userId, { currentPassword, newPassword }, req) {
  const userRecord = await prisma.user.findUnique({ where: { id: userId } });
  if (!userRecord) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
  }

  if (userRecord.password) {
    if (!currentPassword) {
      throw new AppError(400, 'CURRENT_PASSWORD_REQUIRED', 'Current password is required.');
    }
    const valid = await bcrypt.compare(currentPassword, userRecord.password);
    if (!valid) {
      throw new AppError(401, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect.');
    }
  }

  const salt = await bcrypt.genSalt(12);
  const hashedPassword = await bcrypt.hash(newPassword, salt);

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      password: hashedPassword,
      tokenVersion: { increment: 1 },
    },
  });

  await logAudit({
    actorId: userId,
    action: 'AUTH_PASSWORD_CHANGED',
    targetType: 'User',
    targetId: userId,
    req,
  });

  return { token: signAccessToken(updated) };
}

module.exports = {
  registerUser,
  loginWithPassword,
  requestEmailOtp,
  verifyOtpLogin,
  resetPasswordWithOtp,
  updateProfile,
  changePassword,
};
