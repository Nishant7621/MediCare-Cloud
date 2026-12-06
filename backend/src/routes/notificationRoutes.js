const express = require('express');
const { z } = require('zod');
const notificationController = require('../controllers/notificationController');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { validateBody } = require('../middlewares/validateMiddleware');

const markReadSchema = z.object({
  sk: z.string().trim().min(5, 'Notification key is required').max(180)
});

const router = express.Router();

router.use(authMiddleware);

router.get('/', notificationController.listMyNotifications);
router.patch('/read', validateBody(markReadSchema), notificationController.markNotificationRead);

module.exports = router;
