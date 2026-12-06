const express = require('express');
const authController = require('../controllers/authController');
const { validateBody } = require('../middlewares/validateMiddleware');
const { authMiddleware } = require('../middlewares/authMiddleware');
const {
  registerSchema,
  verifyEmailOtpSchema,
  resendOtpSchema,
  loginOtpStartSchema,
  loginOtpVerifySchema,
  loginPasswordSchema
} = require('../models/authSchemas');

const router = express.Router();

router.post('/register', validateBody(registerSchema), authController.register);
router.post('/verify-email', validateBody(verifyEmailOtpSchema), authController.verifyEmail);
router.post('/resend-otp', validateBody(resendOtpSchema), authController.resendOtp);
router.post('/login-otp/start', validateBody(loginOtpStartSchema), authController.startOtpLogin);
router.post('/login-otp/verify', validateBody(loginOtpVerifySchema), authController.verifyOtpLogin);
router.post('/login', validateBody(loginPasswordSchema), authController.loginPassword);
router.get('/me', authMiddleware, authController.getMe);

module.exports = router;
