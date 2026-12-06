const express = require('express');
const auditDao = require('../dao/auditDao');
const appointmentDao = require('../dao/appointmentDao');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { requireRole } = require('../middlewares/rbacMiddleware');
const { BadRequestError } = require('../utils/errors');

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

router.get('/metrics', authMiddleware, requireRole('ADMIN'), async (_req, res, next) => {
  try {
    const summary = await appointmentDao.getAppointmentMetricsSummary();
    return res.status(200).json({
      success: true,
      data: summary
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/audit-logs', authMiddleware, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { date, actorId, cursor } = req.query;
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new BadRequestError('date query parameter must use YYYY-MM-DD format');
    }

    const parsedLimit = Number.parseInt(req.query.limit, 10);
    const limit = Number.isFinite(parsedLimit)
      ? Math.min(Math.max(parsedLimit, 1), 100)
      : 25;

    const result = await auditDao.listAuditLogs({
      date: date || undefined,
      actorId: actorId || undefined,
      limit,
      cursor: cursor || undefined
    });

    return res.status(200).json({
      success: true,
      data: result
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
