const crypto = require('crypto');
const { mockClient } = require('aws-sdk-client-mock');
const {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand
} = require('@aws-sdk/lib-dynamodb');
const {
  paymentService,
  setRazorpayClientForTest,
  verifyCheckoutSignature
} = require('../../backend/src/services/paymentService');

const ddbMock = mockClient(DynamoDBDocumentClient);

describe('paymentService Branch & Edge-Case Unit Tests', () => {
  const patient = { userId: 'pat-1', role: 'PATIENT', email: 'pat@test.com' };
  const otherPatient = { userId: 'pat-2', role: 'PATIENT', email: 'other@test.com' };
  const doctor = { userId: 'doc-1', role: 'DOCTOR', email: 'doc@test.com' };

  beforeEach(() => {
    ddbMock.reset();
    setRazorpayClientForTest(null);
    process.env.RAZORPAY_KEY_ID = 'rzp_test_unit';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_secret_unit';
    process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_wh_unit';
  });

  afterEach(() => {
    setRazorpayClientForTest(null);
  });

  test('verifyCheckoutSignature rejects mismatched length signatures safely', () => {
    expect(
      verifyCheckoutSignature({
        orderId: 'order_1',
        paymentId: 'pay_1',
        signature: 'short',
        secret: 'secret'
      })
    ).toBe(false);
  });

  test('createOrder validates appointment status, ownership, and missing server credentials', async () => {
    ddbMock
      .on(GetCommand)
      .resolvesOnce({ Item: null })
      .resolvesOnce({ Item: { appointmentId: 'APT-1', patientId: 'pat-1', status: 'PENDING' } })
      .resolvesOnce({ Item: { appointmentId: 'APT-1', patientId: 'pat-1', status: 'CANCELLED' } })
      .resolvesOnce({ Item: { appointmentId: 'APT-1', patientId: 'pat-1', status: 'PENDING', paymentStatus: 'PAID' } })
      .resolvesOnce({ Item: { appointmentId: 'APT-1', patientId: 'pat-1', status: 'PENDING', paymentStatus: 'UNPAID' } });

    await expect(paymentService.createOrder(patient, { appointmentId: 'APT-1' })).rejects.toThrow(
      'Appointment not found'
    );

    await expect(paymentService.createOrder(otherPatient, { appointmentId: 'APT-1' })).rejects.toThrow(
      'Only the appointment patient'
    );

    await expect(paymentService.createOrder(patient, { appointmentId: 'APT-1' })).rejects.toThrow(
      'cancelled appointment'
    );

    await expect(paymentService.createOrder(patient, { appointmentId: 'APT-1' })).rejects.toThrow(
      'already paid'
    );

    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    await expect(paymentService.createOrder(patient, { appointmentId: 'APT-1' })).rejects.toThrow(
      'Razorpay credentials are not configured'
    );
  });

  test('verifyOrderPayment, recordPaymentFailure, refundPayment, and listAppointmentPayments guard missing items', async () => {
    ddbMock
      .on(GetCommand)
      .resolvesOnce({ Item: null })
      .resolvesOnce({ Item: { appointmentId: 'APT-1', patientId: 'pat-1' } })
      .resolvesOnce({ Item: { appointmentId: 'APT-1', patientId: 'pat-1' } })
      .resolvesOnce({ Item: null })
      .resolvesOnce({ Item: { appointmentId: 'APT-1', patientId: 'pat-1' } })
      .resolvesOnce({ Item: null })
      .resolvesOnce({ Item: { appointmentId: 'APT-1', patientId: 'pat-1' } })
      .resolvesOnce({ Item: { paymentId: 'PAY-1', appointmentId: 'APT-1', status: 'FAILED' } })
      .resolvesOnce({ Item: { appointmentId: 'APT-1', patientId: 'pat-1', doctorId: 'doc-9' } });

    ddbMock.on(QueryCommand).resolves({ Items: [] });

    await expect(
      paymentService.verifyOrderPayment(patient, {
        appointmentId: 'APT-1',
        razorpay_order_id: 'o1',
        razorpay_payment_id: 'p1',
        razorpay_signature: 's1'
      })
    ).rejects.toThrow('Appointment not found');

    const sig = crypto
      .createHmac('sha256', 'rzp_secret_unit')
      .update('o1|p1')
      .digest('hex');

    await expect(
      paymentService.verifyOrderPayment(patient, {
        appointmentId: 'APT-1',
        razorpay_order_id: 'o1',
        razorpay_payment_id: 'p1',
        razorpay_signature: sig
      })
    ).rejects.toThrow('Matching payment order not found');

    delete process.env.RAZORPAY_KEY_SECRET;
    await expect(
      paymentService.verifyOrderPayment(patient, {
        appointmentId: 'APT-1',
        razorpay_order_id: 'o1',
        razorpay_payment_id: 'p1',
        razorpay_signature: sig
      })
    ).rejects.toThrow('secret key is missing');

    await expect(
      paymentService.recordPaymentFailure(patient, {
        appointmentId: 'APT-1',
        razorpay_order_id: 'o-missing'
      })
    ).rejects.toThrow('Appointment not found');

    await expect(
      paymentService.refundPayment(patient, 'PAY-MISSING', { appointmentId: 'APT-1' })
    ).rejects.toThrow('Payment record not found');

    await expect(
      paymentService.refundPayment(patient, 'PAY-1', { appointmentId: 'APT-1' })
    ).rejects.toThrow('Only verified PAID transactions can be refunded');

    await expect(paymentService.listAppointmentPayments(doctor, 'APT-1')).rejects.toThrow(
      'Not authorized'
    );
  });

  test('handleWebhook checks config, missing headers, and processes refund.processed event', async () => {
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    await expect(paymentService.handleWebhook('{}', 'sig', {})).rejects.toThrow(
      'Webhook secret not configured'
    );

    process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_wh_unit';
    await expect(paymentService.handleWebhook('{}', '', {})).rejects.toThrow(
      'Missing Razorpay webhook signature'
    );

    const payload = {
      event: 'refund.processed',
      payload: {
        payment: { entity: { order_id: 'order_rfnd_1' } },
        refund: { entity: { id: 'rfnd_webhook_1', payment_id: 'pay_1' } }
      }
    };
    const raw = JSON.stringify(payload);
    const sig = crypto.createHmac('sha256', 'rzp_wh_unit').update(raw).digest('hex');

    ddbMock.on(QueryCommand).resolvesOnce({
      Items: [{ paymentId: 'PAY-1', appointmentId: 'APT-1', status: 'PAID' }]
    });
    ddbMock.on(GetCommand).resolvesOnce({
      Item: { appointmentId: 'APT-1', doctorId: 'doc-1', date: '2026-12-10' }
    });
    ddbMock.on(TransactWriteCommand).resolvesOnce({});
    ddbMock.on(PutCommand).resolves({});

    const res = await paymentService.handleWebhook(raw, sig, payload);
    expect(res).toEqual({ received: true, eventType: 'refund.processed' });
  });
});
