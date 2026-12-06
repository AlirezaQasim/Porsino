const asyncHandler = require('express-async-handler');
const authService = require('../services/authService');
const { setAuthCookie, clearAuthCookie } = require('../utils/cookies');

const register = asyncHandler(async (req, res) => {
  const { user, token } = await authService.registerUser({ ...req.body, req });
  setAuthCookie(res, token);
  res.status(201).json({ success: true, user });
});

const login = asyncHandler(async (req, res) => {
  const { user, token } = await authService.loginWithPassword({ ...req.body, req });
  setAuthCookie(res, token);
  res.json({ success: true, user });
});

const requestOtp = asyncHandler(async (req, res) => {
  const result = await authService.requestEmailOtp({ ...req.body, req });
  res.json({ success: true, ...result });
});

const verifyOtpLogin = asyncHandler(async (req, res) => {
  const { user, token } = await authService.verifyOtpLogin({ ...req.body, req });
  setAuthCookie(res, token);
  res.json({ success: true, user });
});

const resetPassword = asyncHandler(async (req, res) => {
  await authService.resetPasswordWithOtp({ ...req.body, req });
  clearAuthCookie(res);
  res.json({ success: true, message: 'Password reset successfully.' });
});

const logout = asyncHandler(async (_req, res) => {
  clearAuthCookie(res);
  res.json({ success: true });
});

const getMe = asyncHandler(async (req, res) => {
  res.json({ success: true, user: req.user });
});

const updateMe = asyncHandler(async (req, res) => {
  const user = await authService.updateProfile(req.user.id, req.body, req);
  res.json({ success: true, user });
});

const changePassword = asyncHandler(async (req, res) => {
  const { token } = await authService.changePassword(req.user.id, req.body, req);
  setAuthCookie(res, token);
  res.json({ success: true, message: 'Password updated successfully.' });
});

module.exports = {
  register,
  login,
  requestOtp,
  verifyOtpLogin,
  resetPassword,
  logout,
  getMe,
  updateMe,
  changePassword,
};
