const crypto = require('crypto');
const Razorpay = require('razorpay');
const config = require('../config/env');
const appointmentDao = require('../dao/appointmentDao');
const paymentDao = require('../dao/paymentDao');
const auditDao = require('../dao/auditDao');
const realtimeService = require('./realtimeService');
const {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError
} = require('../utils/errors');

let customRazorpayClient = null;

const setRazorpayClientForTest = (client) => {
  customRazorpayClient = client;
};

const getRazorpayCredentials = () => ({
  keyId:
    process.env.RAZORPAY_KEY_ID !== undefined ? process.env.RAZORPAY_KEY_ID : config.razorpayKeyId,
  keySecret:
    process.env.RAZORPAY_KEY_SECRET !== undefined
      ? process.env.RAZORPAY_KEY_SECRET
      : config.razorpayKeySecret,
  webhookSecret:
    process.env.RAZORPAY_WEBHOOK_SECRET !== undefined
      ? process.env.RAZORPAY_WEBHOOK_SECRET
      : config.razorpayWebhookSecret
});

const getRazorpayClient = () => {
  if (customRazorpayClient) return customRazorpayClient;
  const { keyId, keySecret } = getRazorpayCredentials();
  if (!keyId || !keySecret) {
    throw new BadRequestError('Razorpay credentials are not configured on the server');
  }
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
};

const timingSafeHexEqual = (expectedHex, providedHex) => {
  if (!expectedHex || !providedHex || expectedHex.length !== providedHex.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(expectedHex, 'utf8'), Buffer.from(providedHex, 'utf8'));
};

const verifyCheckoutSignature = ({ orderId, paymentId, signature, secret }) => {
  const digest = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return timingSafeHexEqual(digest, signature);
};

const assertPaymentOwner = (actor, appointment) => {
  if (actor.role !== 'ADMIN' && appointment.patientId !== actor.userId) {
    throw new ForbiddenError('Only the appointment patient or an admin can perform payment actions');
  }
};

const paymentService = {
  createOrder: async (actor, { appointmentId }) => {
    const appointment = await appointmentDao.getAppointmentById(appointmentId);
    if (!appointment) {
      throw new NotFoundError('Appointment not found');
    }
    assertPaymentOwner(actor, appointment);

    if (appointment.status === 'CANCELLED') {
      throw new BadRequestError('Cannot initiate payment for a cancelled appointment');
    }
    if (appointment.paymentStatus === 'PAID') {
      throw new ConflictError('Appointment consultation fee is already paid');
    }

    const { keyId } = getRazorpayCredentials();
    const razorpay = getRazorpayClient();
    const feeAmount = Number(appointment.feeAmount) || 500;
    const amountPaise = Math.round(feeAmount * 100);

    const order = await razorpay.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt: appointmentId,
      notes: {
        appointmentId,
        patientId: appointment.patientId,
        doctorId: appointment.doctorId
      }
    });

    const paymentId = `PAY-${crypto.randomUUID().slice(0, 8)}`;
    await paymentDao.createPaymentRecord({
      paymentId,
      appointmentId,
      patientId: appointment.patientId,
      doctorId: appointment.doctorId,
      razorpayOrderId: order.id,
      amountPaise,
      feeAmount,
      currency: order.currency || 'INR'
    });

    await auditDao.recordAuditLog({
      actorId: actor.userId,
      actorRole: actor.role,
      actorEmail: actor.email,
      action: 'PAYMENT_ORDER_CREATED',
      entityType: 'PAYMENT',
      entityId: paymentId,
      details: { appointmentId, razorpayOrderId: order.id, amountPaise }
    });

    return {
      paymentId,
      appointmentId,
      orderId: order.id,
      amountPaise,
      feeAmount,
      currency: order.currency || 'INR',
      keyId
    };
  },

  verifyOrderPayment: async (
    actor,
    { appointmentId, razorpay_order_id, razorpay_payment_id, razorpay_signature }
  ) => {
    const appointment = await appointmentDao.getAppointmentById(appointmentId);
    if (!appointment) {
      throw new NotFoundError('Appointment not found');
    }
    assertPaymentOwner(actor, appointment);

    const { keySecret } = getRazorpayCredentials();
    if (!keySecret) {
      throw new BadRequestError('Razorpay secret key is missing');
    }

    const valid = verifyCheckoutSignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
      secret: keySecret
    });

    if (!valid) {
      await auditDao.recordAuditLog({
        actorId: actor.userId,
        actorRole: actor.role,
        actorEmail: actor.email,
        action: 'PAYMENT_SIGNATURE_INVALID',
        entityType: 'PAYMENT',
        entityId: razorpay_order_id,
        details: { appointmentId, razorpay_payment_id }
      });
      throw new BadRequestError('Invalid Razorpay payment signature');
    }

    const payment = await paymentDao.getPaymentByOrderId(razorpay_order_id);
    if (!payment || payment.appointmentId !== appointmentId) {
      throw new NotFoundError('Matching payment order not found');
    }

    const updated = await paymentDao.markPaymentPaidTransaction({
      appointmentId,
      paymentId: payment.paymentId,
      doctorId: appointment.doctorId,
      date: appointment.date,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature
    });

    await Promise.all([
      auditDao.recordAuditLog({
        actorId: actor.userId,
        actorRole: actor.role,
        actorEmail: actor.email,
        action: 'PAYMENT_VERIFIED',
        entityType: 'PAYMENT',
        entityId: payment.paymentId,
        details: { appointmentId, razorpayOrderId: razorpay_order_id, razorpayPaymentId: razorpay_payment_id }
      }),
      realtimeService.notifyUserRealtime({
        userId: appointment.patientId,
        email: appointment.patientEmail,
        title: 'Payment Successful',
        message: `Consultation fee INR ${payment.feeAmount} received for appointment ${appointmentId}.`,
        type: 'PAYMENT_PAID',
        entityId: appointmentId,
        eventPayload: { appointmentId, paymentStatus: 'PAID' },
        sendEmailAlert: Boolean(appointment.patientEmail)
      }),
      realtimeService.notifyUserRealtime({
        userId: appointment.doctorId,
        title: 'Consultation Fee Paid',
        message: `Patient paid INR ${payment.feeAmount} for ${appointmentId}.`,
        type: 'PAYMENT_PAID',
        entityId: appointmentId,
        eventPayload: { appointmentId, paymentStatus: 'PAID' },
        sendEmailAlert: false
      })
    ]);

    return updated;
  },

  recordPaymentFailure: async (
    actor,
    { appointmentId, razorpay_order_id, errorCode, errorDescription }
  ) => {
    const appointment = await appointmentDao.getAppointmentById(appointmentId);
    if (!appointment) {
      throw new NotFoundError('Appointment not found');
    }
    assertPaymentOwner(actor, appointment);

    const payment = await paymentDao.getPaymentByOrderId(razorpay_order_id);
    if (!payment || payment.appointmentId !== appointmentId) {
      throw new NotFoundError('Matching payment order not found');
    }

    const failed = await paymentDao.markPaymentFailed({
      appointmentId,
      paymentId: payment.paymentId,
      errorCode,
      errorDescription
    });

    await Promise.all([
      auditDao.recordAuditLog({
        actorId: actor.userId,
        actorRole: actor.role,
        actorEmail: actor.email,
        action: 'PAYMENT_FAILED',
        entityType: 'PAYMENT',
        entityId: payment.paymentId,
        details: { appointmentId, razorpayOrderId: razorpay_order_id, errorCode, errorDescription }
      }),
      realtimeService.notifyUserRealtime({
        userId: appointment.patientId,
        email: appointment.patientEmail,
        title: 'Payment Failed',
        message: `Payment for appointment ${appointmentId} failed (${errorDescription || 'Declined'}). You can safely retry from your dashboard.`,
        type: 'PAYMENT_FAILED',
        entityId: appointmentId,
        eventPayload: { appointmentId, paymentStatus: 'FAILED' },
        sendEmailAlert: Boolean(appointment.patientEmail)
      })
    ]);

    return failed;
  },

  refundPayment: async (actor, paymentId, { appointmentId, reason }) => {
    const appointment = await appointmentDao.getAppointmentById(appointmentId);
    if (!appointment) {
      throw new NotFoundError('Appointment not found');
    }
    assertPaymentOwner(actor, appointment);

    const payment = await paymentDao.getPaymentById(appointmentId, paymentId);
    if (!payment) {
      throw new NotFoundError('Payment record not found');
    }
    if (payment.status !== 'PAID' || !payment.razorpayPaymentId) {
      throw new BadRequestError('Only verified PAID transactions can be refunded');
    }

    const razorpay = getRazorpayClient();
    const refund = await razorpay.payments.refund(payment.razorpayPaymentId, {
      amount: payment.amountPaise,
      notes: {
        appointmentId,
        reason: reason || 'Appointment cancelled'
      }
    });

    const refunded = await paymentDao.markPaymentRefundedTransaction({
      appointmentId,
      paymentId,
      doctorId: appointment.doctorId,
      date: appointment.date,
      refundId: refund.id,
      refundReason: reason || 'Appointment cancelled'
    });

    await Promise.all([
      auditDao.recordAuditLog({
        actorId: actor.userId,
        actorRole: actor.role,
        actorEmail: actor.email,
        action: 'PAYMENT_REFUNDED',
        entityType: 'PAYMENT',
        entityId: paymentId,
        details: { appointmentId, refundId: refund.id, reason: refunded.refundReason }
      }),
      realtimeService.notifyUserRealtime({
        userId: appointment.patientId,
        email: appointment.patientEmail,
        title: 'Refund Initiated',
        message: `Refund ${refund.id} for INR ${payment.feeAmount} on appointment ${appointmentId} has been processed.`,
        type: 'PAYMENT_REFUNDED',
        entityId: appointmentId,
        eventPayload: { appointmentId, paymentStatus: 'REFUNDED' },
        sendEmailAlert: Boolean(appointment.patientEmail)
      })
    ]);

    return refunded;
  },

  listAppointmentPayments: async (actor, appointmentId) => {
    const appointment = await appointmentDao.getAppointmentById(appointmentId);
    if (!appointment) {
      throw new NotFoundError('Appointment not found');
    }
    const allowed =
      actor.role === 'ADMIN' ||
      appointment.patientId === actor.userId ||
      appointment.doctorId === actor.userId;
    if (!allowed) {
      throw new ForbiddenError('Not authorized to inspect appointment payments');
    }

    return paymentDao.listPaymentsByAppointment(appointmentId);
  },

  handleWebhook: async (rawBody, signatureHeader, eventBody) => {
    const { webhookSecret } = getRazorpayCredentials();
    if (!webhookSecret) {
      throw new BadRequestError('Webhook secret not configured');
    }
    if (!signatureHeader || !rawBody) {
      throw new BadRequestError('Missing Razorpay webhook signature');
    }

    const expected = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    if (!timingSafeHexEqual(expected, signatureHeader)) {
      throw new BadRequestError('Invalid Razorpay webhook signature');
    }

    const eventType = eventBody?.event;
    const payEntity = eventBody?.payload?.payment?.entity;
    const refundEntity = eventBody?.payload?.refund?.entity;
    const orderId = payEntity?.order_id;

    if (eventType === 'payment.failed' && orderId) {
      const payment = await paymentDao.getPaymentByOrderId(orderId);
      if (payment && payment.status !== 'PAID') {
        await paymentDao.markPaymentFailed({
          appointmentId: payment.appointmentId,
          paymentId: payment.paymentId,
          errorCode: payEntity.error_code || 'WEBHOOK_FAILED',
          errorDescription: payEntity.error_description || 'Razorpay webhook reported failure'
        });
      }
    } else if (eventType === 'refund.processed' && refundEntity?.payment_id && orderId) {
      const payment = await paymentDao.getPaymentByOrderId(orderId);
      if (payment && payment.status === 'PAID') {
        const appt = await appointmentDao.getAppointmentById(payment.appointmentId);
        if (appt) {
          await paymentDao.markPaymentRefundedTransaction({
            appointmentId: payment.appointmentId,
            paymentId: payment.paymentId,
            doctorId: appt.doctorId,
            date: appt.date,
            refundId: refundEntity.id,
            refundReason: 'Webhook refund confirmation'
          });
        }
      }
    }

    return { received: true, eventType };
  }
};

module.exports = {
  paymentService,
  verifyCheckoutSignature,
  setRazorpayClientForTest
};
