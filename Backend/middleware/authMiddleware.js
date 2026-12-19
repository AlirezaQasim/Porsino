const jwt = require('jsonwebtoken');
const asyncHandler = require('express-async-handler');
const { prisma } = require('../config/db');
const { env } = require('../config/env');
const { extractAuthToken, clearAuthCookie } = require('../utils/cookies');
const { AppError } = require('./errorMiddleware');

async function loadUserAuthContext(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      field: {
        select: { id: true, slug: true, code: true, nameFa: true, nameEn: true },
      },
      userRoles: {
        where: { isActive: true, role: { isActive: true } },
        include: {
          role: {
            include: {
              rolePermissions: { include: { permission: true } },
              roleMenus: {
                where: { menu: { isActive: true } },
                include: { menu: true },
              },
            },
          },
        },
      },
    },
  });

  if (!user) return null;

  const roles = [];
  const permissionSet = new Set();
  const menuMap = new Map();

  for (const ur of user.userRoles) {
    const role = ur.role;
    roles.push({
      id: role.id,
      code: role.code,
      nameFa: role.nameFa,
      nameEn: role.nameEn,
    });
    for (const rp of role.rolePermissions) {
      permissionSet.add(rp.permission.key);
    }
    for (const rm of role.roleMenus) {
      menuMap.set(rm.menu.key, rm.menu);
    }
  }

  const isAdmin = roles.some((r) => r.code === 'ADMIN');

  // If ADMIN exists, keep full visibility of active menus even if matrix was partially customized
  let menus = Array.from(menuMap.values());
  if (isAdmin) {
    const allMenus = await prisma.menu.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
    menus = allMenus;
  } else {
    menus.sort((a, b) => a.sortOrder - b.sortOrder);
  }

  return {
    id: user.id,
    username: user.username,
    email: user.email,
    fullName: user.fullName,
    avatar: user.avatar,
    fieldId: user.fieldId,
    field: user.field,
    specialty: user.specialty,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt,
    preferredLang: user.preferredLang,
    tokenVersion: user.tokenVersion,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
    isAdmin,
    roles,
    permissions: Array.from(permissionSet),
    menus,
  };
}

const protect = asyncHandler(async (req, res, next) => {
  const token = extractAuthToken(req);
  if (!token) {
    throw new AppError(401, 'NOT_AUTHENTICATED', 'Authentication required.');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.jwtSecret);
  } catch {
    clearAuthCookie(res);
    throw new AppError(401, 'INVALID_TOKEN', 'Session token is invalid or expired.');
  }

  const userContext = await loadUserAuthContext(Number(decoded.id));
  if (!userContext) {
    clearAuthCookie(res);
    throw new AppError(401, 'USER_NOT_FOUND', 'User account no longer exists.');
  }

  if (decoded.tv !== userContext.tokenVersion) {
    clearAuthCookie(res);
    throw new AppError(401, 'SESSION_REVOKED', 'Session has been invalidated. Please log in again.');
  }

  if (userContext.status !== 'ACTIVE') {
    clearAuthCookie(res);
    throw new AppError(403, 'ACCOUNT_INACTIVE', `Account is ${userContext.status.toLowerCase()}.`);
  }

  req.user = userContext;
  next();
});

module.exports = { protect, loadUserAuthContext };
