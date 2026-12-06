const { paymentService } = require('../services/paymentService');

const paymentController = {
  createOrder: async (req, res, next) => {
    try {
      const order = await paymentService.createOrder(req.user, req.body);
      return res.status(201).json({ success: true, data: order });
    } catch (err) {
      return next(err);
    }
  },

  verifyOrder: async (req, res, next) => {
    try {
      const result = await paymentService.verifyOrderPayment(req.user, req.body);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      return next(err);
    }
  },

  recordFailure: async (req, res, next) => {
    try {
      const result = await paymentService.recordPaymentFailure(req.user, req.body);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      return next(err);
    }
  },

  refundPayment: async (req, res, next) => {
    try {
      const result = await paymentService.refundPayment(req.user, req.params.paymentId, req.body);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      return next(err);
    }
  },

  listByAppointment: async (req, res, next) => {
    try {
      const items = await paymentService.listAppointmentPayments(req.user, req.params.appointmentId);
      return res.status(200).json({ success: true, data: { items } });
    } catch (err) {
      return next(err);
    }
  },

  webhook: async (req, res, next) => {
    try {
      const signature = req.headers['x-razorpay-signature'];
      const rawBody = req.rawBody || JSON.stringify(req.body);
      const result = await paymentService.handleWebhook(rawBody, signature, req.body);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      return next(err);
    }
  }
};

module.exports = paymentController;
