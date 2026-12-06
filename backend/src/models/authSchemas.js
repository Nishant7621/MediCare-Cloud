const { z } = require('zod');

const PUBLIC_ROLES = ['PATIENT', 'DOCTOR'];
const ALL_ROLES = ['PATIENT', 'DOCTOR', 'ADMIN'];

const registerSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must include an uppercase letter')
    .regex(/[a-z]/, 'Password must include a lowercase letter')
    .regex(/[0-9]/, 'Password must include a number'),
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(80, 'Full name cannot exceed 80 characters')
    .regex(/^[a-zA-Z0-9\s.'-]+$/, 'Full name contains invalid characters'),
  role: z.enum(PUBLIC_ROLES, {
    errorMap: () => ({ message: 'Public registration only permits PATIENT or DOCTOR role' })
  }),
  specialization: z
    .string()
    .trim()
    .max(80)
    .regex(/^[a-zA-Z0-9\s,&-]*$/, 'Invalid specialization characters')
    .optional()
});

const verifyEmailOtpSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code')
});

const resendOtpSchema = z.object({
  email: z.string().trim().email().toLowerCase()
});

const loginOtpStartSchema = z.object({
  email: z.string().trim().email().toLowerCase()
});

const loginOtpVerifySchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  session: z.string().min(10, 'Auth session token is required'),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code')
});

const loginPasswordSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8)
});

module.exports = {
  PUBLIC_ROLES,
  ALL_ROLES,
  registerSchema,
  verifyEmailOtpSchema,
  resendOtpSchema,
  loginOtpStartSchema,
  loginOtpVerifySchema,
  loginPasswordSchema
};
