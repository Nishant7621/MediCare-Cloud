const notificationDao = require('../dao/notificationDao');
const { NotFoundError } = require('../utils/errors');

const notificationController = {
  listMyNotifications: async (req, res, next) => {
    try {
      const parsedLimit = Number.parseInt(req.query.limit, 10);
      const limit = Number.isFinite(parsedLimit)
        ? Math.min(Math.max(parsedLimit, 1), 100)
        : 20;

      const items = await notificationDao.listUserNotifications(req.user.userId, limit);
      const unreadCount = items.filter((item) => !item.read).length;

      return res.status(200).json({
        success: true,
        data: { items, unreadCount }
      });
    } catch (err) {
      return next(err);
    }
  },

  markNotificationRead: async (req, res, next) => {
    try {
      const updated = await notificationDao.markAsRead(req.user.userId, req.body.sk);
      return res.status(200).json({
        success: true,
        data: updated
      });
    } catch (err) {
      if (err?.name === 'ConditionalCheckFailedException') {
        return next(new NotFoundError('Notification not found'));
      }
      return next(err);
    }
  }
};

module.exports = notificationController;
