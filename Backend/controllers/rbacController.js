const asyncHandler = require('express-async-handler');
const rbacService = require('../services/rbacService');
const { parsePositiveInt } = require('../utils/params');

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
  const role = await rbacService.updateRole(parsePositiveInt(req.params.id, 'id'), req.body, req.user.id, req);
  res.json({ success: true, role });
});

const deleteRole = asyncHandler(async (req, res) => {
  await rbacService.deleteRole(parsePositiveInt(req.params.id, 'id'), req.user.id, req);
  res.json({ success: true });
});

const updateRolePermissions = asyncHandler(async (req, res) => {
  const result = await rbacService.updateRolePermissions(
    parsePositiveInt(req.params.id, 'id'),
    req.body.permissionKeys,
    req.user.id,
    req,
  );
  res.json({ success: true, ...result });
});

const updateRoleMenus = asyncHandler(async (req, res) => {
  const result = await rbacService.updateRoleMenus(
    parsePositiveInt(req.params.id, 'id'),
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
    parsePositiveInt(req.params.id, 'id'),
    req.body.roleIds,
    req.user.id,
    req,
  );
  res.json({ success: true, ...result });
});

const updateUserStatus = asyncHandler(async (req, res) => {
  const user = await rbacService.updateUserStatus(
    parsePositiveInt(req.params.id, 'id'),
    req.body.status,
    req.user.id,
    req,
  );
  res.json({ success: true, user });
});

const updateUserField = asyncHandler(async (req, res) => {
  const user = await rbacService.updateUserField(
    parsePositiveInt(req.params.id, 'id'),
    req.body,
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
  updateUserField,
  getAuditLogs,
};
