const express = require('express');
const rbacController = require('../controllers/rbacController');
const { protect } = require('../middleware/authMiddleware');
const { requirePermissions } = require('../middleware/rbacMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const {
  createRoleSchema,
  updateRoleSchema,
  updateRolePermissionsSchema,
  updateRoleMenusSchema,
  assignUserRolesSchema,
  updateUserStatusSchema,
  updateUserFieldSchema,
} = require('../validators/rbacValidators');

const router = express.Router();

router.use(protect);

router.get('/roles', requirePermissions('roles.view'), rbacController.getRoles);
router.post('/roles', requirePermissions('roles.create'), validateBody(createRoleSchema), rbacController.createRole);
router.patch('/roles/:id', requirePermissions('roles.update'), validateBody(updateRoleSchema), rbacController.updateRole);
router.delete('/roles/:id', requirePermissions('roles.delete'), rbacController.deleteRole);

router.get('/catalog', requirePermissions('rbac.view'), rbacController.getCatalog);
router.put(
  '/roles/:id/permissions',
  requirePermissions('rbac.update'),
  validateBody(updateRolePermissionsSchema),
  rbacController.updateRolePermissions,
);
router.put(
  '/roles/:id/menus',
  requirePermissions('rbac.update'),
  validateBody(updateRoleMenusSchema),
  rbacController.updateRoleMenus,
);

router.get('/users', requirePermissions('users.view'), rbacController.getUsers);
router.put(
  '/users/:id/roles',
  requirePermissions('users.roles_assign'),
  validateBody(assignUserRolesSchema),
  rbacController.assignUserRoles,
);
router.patch(
  '/users/:id/status',
  requirePermissions('users.manage_status'),
  validateBody(updateUserStatusSchema),
  rbacController.updateUserStatus,
);
router.patch(
  '/users/:id/field',
  requirePermissions('users.manage_status'),
  validateBody(updateUserFieldSchema),
  rbacController.updateUserField,
);

router.get('/audit-logs', requirePermissions('audit.view'), rbacController.getAuditLogs);

module.exports = router;
