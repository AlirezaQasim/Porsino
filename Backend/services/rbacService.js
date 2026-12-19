const { prisma } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { logAudit } = require('../utils/audit');

async function listRoles() {
  const roles = await prisma.role.findMany({
    orderBy: [{ isSystem: 'desc' }, { id: 'asc' }],
    include: {
      rolePermissions: { include: { permission: { select: { key: true } } } },
      roleMenus: { include: { menu: { select: { key: true } } } },
      _count: { select: { userRoles: true } },
    },
  });

  return roles.map((r) => ({
    id: r.id,
    code: r.code,
    nameFa: r.nameFa,
    nameEn: r.nameEn,
    descriptionFa: r.descriptionFa,
    descriptionEn: r.descriptionEn,
    isSystem: r.isSystem,
    isActive: r.isActive,
    userCount: r._count.userRoles,
    permissionKeys: r.rolePermissions.map((rp) => rp.permission.key),
    menuKeys: r.roleMenus.map((rm) => rm.menu.key),
  }));
}

async function listCatalog() {
  const [permissions, menus] = await Promise.all([
    prisma.permission.findMany({ orderBy: { sortOrder: 'asc' } }),
    prisma.menu.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
  ]);
  return { permissions, menus };
}

async function createRole(data, actorId, req) {
  const created = await prisma.role.create({
    data: {
      code: data.code,
      nameFa: data.nameFa,
      nameEn: data.nameEn,
      descriptionFa: data.descriptionFa || null,
      descriptionEn: data.descriptionEn || null,
      isSystem: false,
      isActive: true,
    },
  });

  await logAudit({
    actorId,
    action: 'RBAC_ROLE_CREATED',
    targetType: 'Role',
    targetId: created.id,
    req,
    metadata: { code: created.code },
  });

  return created;
}

async function updateRole(roleId, data, actorId, req) {
  const role = await prisma.role.findUnique({ where: { id: roleId } });
  if (!role) {
    throw new AppError(404, 'ROLE_NOT_FOUND', 'Role not found.');
  }
  if (role.code === 'ADMIN' && data.isActive === false) {
    throw new AppError(400, 'CANNOT_DEACTIVATE_ADMIN', 'The ADMIN role cannot be deactivated.');
  }

  const updated = await prisma.role.update({
    where: { id: roleId },
    data: {
      ...(data.nameFa !== undefined ? { nameFa: data.nameFa } : {}),
      ...(data.nameEn !== undefined ? { nameEn: data.nameEn } : {}),
      ...(data.descriptionFa !== undefined ? { descriptionFa: data.descriptionFa } : {}),
      ...(data.descriptionEn !== undefined ? { descriptionEn: data.descriptionEn } : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
    },
  });

  await logAudit({
    actorId,
    action: 'RBAC_ROLE_UPDATED',
    targetType: 'Role',
    targetId: roleId,
    req,
    metadata: data,
  });

  return updated;
}

async function deleteRole(roleId, actorId, req) {
  const role = await prisma.role.findUnique({ where: { id: roleId } });
  if (!role) {
    throw new AppError(404, 'ROLE_NOT_FOUND', 'Role not found.');
  }
  if (role.isSystem) {
    throw new AppError(400, 'CANNOT_DELETE_SYSTEM_ROLE', 'Built-in system roles cannot be deleted.');
  }

  await prisma.role.delete({ where: { id: roleId } });

  await logAudit({
    actorId,
    action: 'RBAC_ROLE_DELETED',
    targetType: 'Role',
    targetId: roleId,
    req,
    metadata: { code: role.code },
  });

  return { deleted: true };
}

async function updateRolePermissions(roleId, permissionKeys, actorId, req) {
  const role = await prisma.role.findUnique({ where: { id: roleId } });
  if (!role) {
    throw new AppError(404, 'ROLE_NOT_FOUND', 'Role not found.');
  }

  const uniqueKeys = [...new Set(permissionKeys)];
  if (role.code === 'ADMIN') {
    const requiredAdminKeys = ['rbac.view', 'rbac.update', 'roles.view', 'users.roles_assign'];
    for (const k of requiredAdminKeys) {
      if (!uniqueKeys.includes(k)) uniqueKeys.push(k);
    }
  }

  const perms = await prisma.permission.findMany({
    where: { key: { in: uniqueKeys } },
    select: { id: true, key: true },
  });

  await prisma.$transaction([
    prisma.rolePermission.deleteMany({ where: { roleId } }),
    prisma.rolePermission.createMany({
      data: perms.map((p) => ({ roleId, permissionId: p.id })),
    }),
  ]);

  await logAudit({
    actorId,
    action: 'RBAC_PERMISSIONS_UPDATED',
    targetType: 'Role',
    targetId: roleId,
    req,
    metadata: { roleCode: role.code, count: perms.length },
  });

  return { roleId, permissionKeys: perms.map((p) => p.key) };
}

async function updateRoleMenus(roleId, menuKeys, actorId, req) {
  const role = await prisma.role.findUnique({ where: { id: roleId } });
  if (!role) {
    throw new AppError(404, 'ROLE_NOT_FOUND', 'Role not found.');
  }

  const uniqueKeys = [...new Set(menuKeys)];
  if (role.code === 'ADMIN' && !uniqueKeys.includes('admin_rbac')) {
    uniqueKeys.push('admin_rbac');
  }

  const menus = await prisma.menu.findMany({
    where: { key: { in: uniqueKeys } },
    select: { id: true, key: true },
  });

  await prisma.$transaction([
    prisma.roleMenu.deleteMany({ where: { roleId } }),
    prisma.roleMenu.createMany({
      data: menus.map((m) => ({ roleId, menuId: m.id })),
    }),
  ]);

  await logAudit({
    actorId,
    action: 'RBAC_MENUS_UPDATED',
    targetType: 'Role',
    targetId: roleId,
    req,
    metadata: { roleCode: role.code, count: menus.length },
  });

  return { roleId, menuKeys: menus.map((m) => m.key) };
}

async function listUsers({ search = '', roleCode = '' } = {}) {
  const where = {};
  if (search) {
    where.OR = [
      { username: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
      { fullName: { contains: search, mode: 'insensitive' } },
    ];
  }
  if (roleCode) {
    where.userRoles = {
      some: { isActive: true, role: { code: roleCode } },
    };
  }

  const users = await prisma.user.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      username: true,
      email: true,
      fullName: true,
      fieldId: true,
      specialty: true,
      status: true,
      emailVerifiedAt: true,
      lastLoginAt: true,
      createdAt: true,
      field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
      userRoles: {
        where: { isActive: true },
        include: {
          role: { select: { id: true, code: true, nameFa: true, nameEn: true } },
        },
      },
      _count: { select: { examAttempts: true, tickets: true } },
    },
  });

  return users.map((u) => ({
    id: u.id,
    username: u.username,
    email: u.email,
    fullName: u.fullName,
    fieldId: u.fieldId,
    field: u.field,
    specialty: u.specialty,
    status: u.status,
    emailVerifiedAt: u.emailVerifiedAt,
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
    roles: u.userRoles.map((ur) => ur.role),
    attemptCount: u._count.examAttempts,
    ticketCount: u._count.tickets,
  }));
}

async function assignUserRoles(targetUserId, roleIds, actorId, req) {
  const targetUser = await prisma.user.findUnique({
    where: { id: targetUserId },
    include: { userRoles: { include: { role: true } } },
  });
  if (!targetUser) {
    throw new AppError(404, 'USER_NOT_FOUND', 'Target user not found.');
  }

  const roles = await prisma.role.findMany({
    where: { id: { in: roleIds }, isActive: true },
  });
  if (roles.length === 0) {
    throw new AppError(400, 'INVALID_ROLES', 'No valid active roles supplied.');
  }

  // Prevent removing ADMIN from the last active administrator
  const adminRole = await prisma.role.findUnique({ where: { code: 'ADMIN' } });
  const currentlyAdmin = targetUser.userRoles.some((ur) => ur.role.code === 'ADMIN' && ur.isActive);
  const willKeepAdmin = roles.some((r) => r.code === 'ADMIN');

  if (adminRole && currentlyAdmin && !willKeepAdmin) {
    const activeAdmins = await prisma.userRole.count({
      where: { roleId: adminRole.id, isActive: true, user: { status: 'ACTIVE' } },
    });
    if (activeAdmins <= 1) {
      throw new AppError(400, 'LAST_ADMIN_PROTECTED', 'Cannot remove ADMIN role from the last active system administrator.');
    }
  }

  await prisma.$transaction([
    prisma.userRole.deleteMany({ where: { userId: targetUserId } }),
    prisma.userRole.createMany({
      data: roles.map((r) => ({
        userId: targetUserId,
        roleId: r.id,
        assignedById: actorId,
        isActive: true,
      })),
    }),
  ]);

  await logAudit({
    actorId,
    action: 'RBAC_USER_ROLES_UPDATED',
    targetType: 'User',
    targetId: targetUserId,
    req,
    metadata: { roleCodes: roles.map((r) => r.code) },
  });

  return { userId: targetUserId, roles: roles.map((r) => ({ id: r.id, code: r.code, nameFa: r.nameFa, nameEn: r.nameEn })) };
}

async function updateUserStatus(targetUserId, status, actorId, req) {
  if (targetUserId === actorId && status !== 'ACTIVE') {
    throw new AppError(400, 'CANNOT_SUSPEND_SELF', 'You cannot suspend or lock your own active administrator account.');
  }

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: {
      status,
      ...(status === 'ACTIVE' ? { failedLoginCount: 0, lockedUntil: null } : { tokenVersion: { increment: 1 } }),
    },
    select: { id: true, username: true, email: true, status: true },
  });

  await logAudit({
    actorId,
    action: 'USER_STATUS_CHANGED',
    targetType: 'User',
    targetId: targetUserId,
    req,
    metadata: { status },
  });

  return updated;
}

async function updateUserField(targetUserId, { fieldId, specialty = null }, actorId, req) {
  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: { fieldId, specialty },
    select: {
      id: true,
      username: true,
      fieldId: true,
      specialty: true,
      field: { select: { id: true, code: true, nameFa: true, nameEn: true } },
    },
  });

  await logAudit({
    actorId,
    action: 'USER_FIELD_UPDATED',
    targetType: 'User',
    targetId: targetUserId,
    req,
    metadata: { fieldId, specialty },
  });

  return updated;
}

async function listAuditLogs(limit = 80) {
  return prisma.securityAuditLog.findMany({
    take: Math.min(200, Math.max(10, Number(limit) || 80)),
    orderBy: { createdAt: 'desc' },
    include: {
      actor: { select: { id: true, username: true, email: true } },
    },
  });
}

module.exports = {
  listRoles,
  listCatalog,
  createRole,
  updateRole,
  deleteRole,
  updateRolePermissions,
  updateRoleMenus,
  listUsers,
  assignUserRoles,
  updateUserStatus,
  updateUserField,
  listAuditLogs,
};
