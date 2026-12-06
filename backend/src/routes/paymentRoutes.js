const express = require('express');
const paymentController = require('../controllers/paymentController');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { requireRole } = require('../middlewares/rbacMiddleware');
const { validateBody } = require('../middlewares/validateMiddleware');
const {
  createOrderSchema,
  verifyOrderSchema,
  recordFailureSchema,
  refundPaymentSchema
} = require('../models/paymentSchemas');

const router = express.Router();

// Razorpay webhook relies on X-Razorpay-Signature HMAC verification (unauthenticated endpoint)
router.post('/webhook', paymentController.webhook);

router.use(authMiddleware);

router.get('/appointment/:appointmentId', paymentController.listByAppointment);
router.post(
  '/create-order',
  requireRole('PATIENT', 'ADMIN'),
  validateBody(createOrderSchema),
  paymentController.createOrder
);
router.post(
  '/verify-order',
  requireRole('PATIENT', 'ADMIN'),
  validateBody(verifyOrderSchema),
  paymentController.verifyOrder
);
router.post(
  '/failure',
  requireRole('PATIENT', 'ADMIN'),
  validateBody(recordFailureSchema),
  paymentController.recordFailure
);
router.post(
  '/:paymentId/refund',
  requireRole('PATIENT', 'ADMIN'),
  validateBody(refundPaymentSchema),
  paymentController.refundPayment
);

module.exports = router;
