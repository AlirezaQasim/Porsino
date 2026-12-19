const { z } = require('zod');

const createRoleSchema = z.object({
  code: z.string().trim().min(2).max(32).regex(/^[A-Z][A-Z0-9_]*$/, 'Role code must be UPPER_SNAKE_CASE'),
  nameFa: z.string().trim().min(2).max(80),
  nameEn: z.string().trim().min(2).max(80),
  descriptionFa: z.string().trim().max(300).optional(),
  descriptionEn: z.string().trim().max(300).optional(),
});

const updateRoleSchema = z.object({
  nameFa: z.string().trim().min(2).max(80).optional(),
  nameEn: z.string().trim().min(2).max(80).optional(),
  descriptionFa: z.string().trim().max(300).nullable().optional(),
  descriptionEn: z.string().trim().max(300).nullable().optional(),
  isActive: z.boolean().optional(),
});

const updateRolePermissionsSchema = z.object({
  permissionKeys: z.array(z.string().trim().min(1)).max(200),
});

const updateRoleMenusSchema = z.object({
  menuKeys: z.array(z.string().trim().min(1)).max(100),
});

const assignUserRolesSchema = z.object({
  roleIds: z.array(z.number().int().positive()).min(1, 'At least one role must remain assigned'),
});

const updateUserStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED', 'LOCKED']),
});

const updateUserFieldSchema = z.object({
  fieldId: z.number().int().positive().nullable(),
  specialty: z.string().trim().max(120).nullable().optional(),
});

module.exports = {
  createRoleSchema,
  updateRoleSchema,
  updateRolePermissionsSchema,
  updateRoleMenusSchema,
  assignUserRolesSchema,
  updateUserStatusSchema,
  updateUserFieldSchema,
};
