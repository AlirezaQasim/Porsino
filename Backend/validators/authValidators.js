const { z } = require('zod');

const registerSchema = z.object({
  username: z.string().trim().min(3).max(32).regex(/^[a-zA-Z0-9_.-]+$/, 'Username may contain letters, numbers, _, ., -'),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128),
  fullName: z.string().trim().min(2).max(100).optional(),
  preferredLang: z.enum(['fa', 'en']).optional(),
  fieldId: z.number().int().positive().nullable().optional(),
  specialty: z.string().trim().max(120).nullable().optional(),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(3).max(160).optional(),
  email: z.string().trim().email().max(160).optional(),
  password: z.string().min(1).max(128),
}).refine((v) => Boolean(v.identifier || v.email), {
  message: 'Email or username is required.',
});

const requestOtpSchema = z.object({
  email: z.string().trim().email().max(160),
  purpose: z.enum(['LOGIN', 'RESET_PASSWORD']).default('LOGIN'),
  lang: z.enum(['fa', 'en']).optional(),
});

const verifyOtpLoginSchema = z.object({
  email: z.string().trim().email().max(160),
  code: z.string().trim().regex(/^\d{6}$/, 'OTP code must be exactly 6 digits'),
});

const resetPasswordSchema = z.object({
  email: z.string().trim().email().max(160),
  code: z.string().trim().regex(/^\d{6}$/, 'OTP code must be exactly 6 digits'),
  newPassword: z.string().min(8).max(128),
});

const updateProfileSchema = z.object({
  username: z.string().trim().min(3).max(32).regex(/^[a-zA-Z0-9_.-]+$/).optional(),
  fullName: z.string().trim().min(2).max(100).nullable().optional(),
  preferredLang: z.enum(['fa', 'en']).optional(),
  avatar: z.string().trim().max(255).nullable().optional(),
  fieldId: z.number().int().positive().nullable().optional(),
  specialty: z.string().trim().max(120).nullable().optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128).optional(),
  newPassword: z.string().min(8).max(128),
});

module.exports = {
  registerSchema,
  loginSchema,
  requestOtpSchema,
  verifyOtpLoginSchema,
  resetPasswordSchema,
  updateProfileSchema,
  changePasswordSchema,
};
