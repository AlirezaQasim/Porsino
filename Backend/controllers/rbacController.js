const asyncHandler = require('express-async-handler');
const rbacService = require('../services/rbacService');

const getRoles = asyncHandler(async (_req, res) => {
  const roles = await rbacService.listRoles();
  res.json({ success: true, roles });
});

const getCatalog = asyncHandler(async (_req, res) => {
  const catalog = await rbacService.listCatalog();
  res.json({ success: true, ...catalog });
});

const createRole = asyncHandler(async (req, res) => {
  const role = await rbacService.createRole(req.body, req.user.id, req);
  res.status(201).json({ success: true, role });
});

const updateRole = asyncHandler(async (req, res) => {
  const role = await rbacService.updateRole(Number(req.params.id), req.body, req.user.id, req);
  res.json({ success: true, role });
});

const deleteRole = asyncHandler(async (req, res) => {
  await rbacService.deleteRole(Number(req.params.id), req.user.id, req);
  res.json({ success: true });
});

const updateRolePermissions = asyncHandler(async (req, res) => {
  const result = await rbacService.updateRolePermissions(
    Number(req.params.id),
    req.body.permissionKeys,
    req.user.id,
    req,
  );
  res.json({ success: true, ...result });
});

const updateRoleMenus = asyncHandler(async (req, res) => {
  const result = await rbacService.updateRoleMenus(
    Number(req.params.id),
    req.body.menuKeys,
    req.user.id,
    req,
  );
  res.json({ success: true, ...result });
});

const getUsers = asyncHandler(async (req, res) => {
  const users = await rbacService.listUsers({
    search: req.query.search || '',
    roleCode: req.query.role || '',
  });
  res.json({ success: true, users });
});

const assignUserRoles = asyncHandler(async (req, res) => {
  const result = await rbacService.assignUserRoles(
    Number(req.params.id),
    req.body.roleIds,
    req.user.id,
    req,
  );
  res.json({ success: true, ...result });
});

const updateUserStatus = asyncHandler(async (req, res) => {
  const user = await rbacService.updateUserStatus(
    Number(req.params.id),
    req.body.status,
    req.user.id,
    req,
  );
  res.json({ success: true, user });
});

const getAuditLogs = asyncHandler(async (req, res) => {
  const logs = await rbacService.listAuditLogs(req.query.limit);
  res.json({ success: true, logs });
});

module.exports = {
  getRoles,
  getCatalog,
  createRole,
  updateRole,
  deleteRole,
  updateRolePermissions,
  updateRoleMenus,
  getUsers,
  assignUserRoles,
  updateUserStatus,
  getAuditLogs,
};
