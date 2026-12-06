const authService = require('../services/authService');

const authController = {
  register: async (req, res, next) => {
    try {
      const result = await authService.registerUser(req.body);
      return res.status(201).json({ success: true, data: result });
    } catch (err) {
      return next(err);
    }
  },

  verifyEmail: async (req, res, next) => {
    try {
      const result = await authService.verifyRegistrationOtp(req.body);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      return next(err);
    }
  },

  resendOtp: async (req, res, next) => {
    try {
      const result = await authService.resendRegistrationOtp(req.body);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      return next(err);
    }
  },

  startOtpLogin: async (req, res, next) => {
    try {
      const result = await authService.startEmailOtpLogin(req.body);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      return next(err);
    }
  },

  verifyOtpLogin: async (req, res, next) => {
    try {
      const result = await authService.verifyEmailOtpLogin(req.body);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      return next(err);
    }
  },

  loginPassword: async (req, res, next) => {
    try {
      const result = await authService.loginWithPassword(req.body);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      return next(err);
    }
  },

  getMe: async (req, res) => {
    return res.status(200).json({
      success: true,
      data: { user: req.user }
    });
  }
};

module.exports = authController;
