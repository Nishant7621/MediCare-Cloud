const express = require('express');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { requireRole } = require('../middlewares/rbacMiddleware');

const router = express.Router();

router.get('/overview', authMiddleware, requireRole('ADMIN'), (req, res) => {
  return res.status(200).json({
    success: true,
    data: {
      message: 'Admin portal access granted',
      adminEmail: req.user.email
    }
  });
});

module.exports = router;
