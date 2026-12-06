const express = require('express');
const authController = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const { authLimiter, otpRequestLimiter, otpVerifyLimiter } = require('../middleware/rateLimiter');
const {
  registerSchema,
  loginSchema,
  requestOtpSchema,
  verifyOtpLoginSchema,
  resetPasswordSchema,
  updateProfileSchema,
  changePasswordSchema,
} = require('../validators/authValidators');

const router = express.Router();

router.post('/register', authLimiter, validateBody(registerSchema), authController.register);
router.post('/login', authLimiter, validateBody(loginSchema), authController.login);
router.post('/otp/request', otpRequestLimiter, validateBody(requestOtpSchema), authController.requestOtp);
router.post('/otp/verify-login', otpVerifyLimiter, validateBody(verifyOtpLoginSchema), authController.verifyOtpLogin);
router.post('/password/reset', otpVerifyLimiter, validateBody(resetPasswordSchema), authController.resetPassword);
router.post('/logout', authController.logout);

router.get('/me', protect, authController.getMe);
router.patch('/me', protect, validateBody(updateProfileSchema), authController.updateMe);
router.post('/password/change', protect, validateBody(changePasswordSchema), authController.changePassword);

module.exports = router;
