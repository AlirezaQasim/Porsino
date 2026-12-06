const rateLimit = require('express-rate-limit');
const { env } = require('../config/env');

const skipInTest = () => env.nodeEnv === 'test';

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: { success: false, code: 'RATE_LIMITED', message: 'Too many requests, please try again later.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: { success: false, code: 'AUTH_RATE_LIMITED', message: 'Too many authentication attempts. Try again later.' },
});

const otpRequestLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: { success: false, code: 'OTP_REQUEST_RATE_LIMITED', message: 'Too many OTP requests. Please wait before retrying.' },
});

const otpVerifyLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: { success: false, code: 'OTP_VERIFY_RATE_LIMITED', message: 'Too many OTP verification attempts.' },
});

module.exports = {
  apiLimiter,
  authLimiter,
  otpRequestLimiter,
  otpVerifyLimiter,
};
