const jwt = require('jsonwebtoken');
const asyncHandler = require('express-async-handler');
const authService = require('../services/authService');
const { env } = require('../config/env');
const { setAuthCookie, clearAuthCookie, extractAuthToken } = require('../utils/cookies');
const { removePresence } = require('../utils/presenceStore');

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

const logout = asyncHandler(async (req, res) => {
  const token = extractAuthToken(req);
  if (token) {
    try {
      const decoded = jwt.verify(token, env.jwtSecret);
      if (decoded?.id) removePresence(decoded.id);
    } catch {
      // Ignore expired/invalid tokens during logout
    }
  }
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
