const { z } = require('zod');

const createOrderSchema = z.object({
  appointmentId: z.string().trim().min(3, 'appointmentId is required').max(64)
});

const verifyOrderSchema = z.object({
  appointmentId: z.string().trim().min(3, 'appointmentId is required').max(64),
  razorpay_order_id: z.string().trim().min(5, 'razorpay_order_id is required').max(100),
  razorpay_payment_id: z.string().trim().min(5, 'razorpay_payment_id is required').max(100),
  razorpay_signature: z.string().trim().min(16, 'razorpay_signature is required').max(200)
});

const recordFailureSchema = z.object({
  appointmentId: z.string().trim().min(3, 'appointmentId is required').max(64),
  razorpay_order_id: z.string().trim().min(5, 'razorpay_order_id is required').max(100),
  errorCode: z.string().trim().max(80).optional(),
  errorDescription: z.string().trim().max(300).optional()
});

const refundPaymentSchema = z.object({
  appointmentId: z.string().trim().min(3, 'appointmentId is required').max(64),
  reason: z.string().trim().min(3).max(300).optional()
});

module.exports = {
  createOrderSchema,
  verifyOrderSchema,
  recordFailureSchema,
  refundPaymentSchema
};
