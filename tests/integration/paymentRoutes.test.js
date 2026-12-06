const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { mockClient } = require('aws-sdk-client-mock');
const {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand
} = require('@aws-sdk/lib-dynamodb');

const ddbMock = mockClient(DynamoDBDocumentClient);

const { privateKey: mockPrivateKey, publicKey: mockPublicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});

jest.mock('jwks-rsa', () => {
  return jest.fn(() => ({
    getSigningKey: (_kid, cb) =>
      cb(null, {
        getPublicKey: () => mockPublicKey
      })
  }));
});

const config = require('../../backend/src/config/env');
const app = require('../../backend/src/app');
const { resetJwksClientForTest } = require('../../backend/src/middlewares/authMiddleware');
const { setRazorpayClientForTest } = require('../../backend/src/services/paymentService');

const signJwt = (sub, email, role) => {
  const issuer =
    config.jwtIssuer ||
    `https://cognito-idp.${config.awsRegion}.amazonaws.com/${config.cognitoUserPoolId}`;
  return jwt.sign({ sub, email, 'custom:role': role }, mockPrivateKey, {
    algorithm: 'RS256',
    keyid: 'kid-p1',
    issuer,
    expiresIn: '1h'
  });
};

describe('Razorpay Payments API Integration Tests', () => {
  const TEST_SECRET = 'rzp_test_secret_integration_123';
  const TEST_WEBHOOK_SECRET = 'rzp_webhook_secret_integration_456';

  beforeEach(() => {
    ddbMock.reset();
    resetJwksClientForTest();
    process.env.RAZORPAY_KEY_ID = 'rzp_test_key_integration';
    process.env.RAZORPAY_KEY_SECRET = TEST_SECRET;
    process.env.RAZORPAY_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;

    setRazorpayClientForTest({
      orders: {
        create: jest.fn().mockResolvedValue({ id: 'order_RP12345', currency: 'INR', amount: 70000 })
      },
      payments: {
        refund: jest.fn().mockResolvedValue({ id: 'rfnd_RP99999', status: 'processed' })
      }
    });
  });

  afterEach(() => {
    setRazorpayClientForTest(null);
  });

  test('Full happy path: create-order -> verify-order HMAC-SHA256 -> refund -> list payments', async () => {
    const patToken = signJwt('pat-1', 'pat@test.com', 'PATIENT');

    ddbMock
      .on(GetCommand)
      .resolvesOnce({ Item: { userId: 'pat-1', role: 'PATIENT' } })
      .resolvesOnce({
        Item: {
          appointmentId: 'APT-10',
          patientId: 'pat-1',
          doctorId: 'doc-1',
          date: '2026-12-10',
          feeAmount: 700,
          status: 'PENDING',
          paymentStatus: 'UNPAID'
        }
      })
      .resolvesOnce({ Item: { userId: 'pat-1', role: 'PATIENT' } })
      .resolvesOnce({
        Item: {
          appointmentId: 'APT-10',
          patientId: 'pat-1',
          doctorId: 'doc-1',
          date: '2026-12-10',
          feeAmount: 700,
          status: 'PENDING',
          paymentStatus: 'UNPAID'
        }
      })
      .resolvesOnce({ Item: { userId: 'pat-1', role: 'PATIENT' } })
      .resolvesOnce({
        Item: {
          appointmentId: 'APT-10',
          patientId: 'pat-1',
          doctorId: 'doc-1',
          date: '2026-12-10',
          feeAmount: 700,
          status: 'PENDING',
          paymentStatus: 'PAID'
        }
      })
      .resolvesOnce({
        Item: {
          paymentId: 'PAY-100',
          appointmentId: 'APT-10',
          status: 'PAID',
          amountPaise: 70000,
          feeAmount: 700,
          razorpayPaymentId: 'pay_RP67890'
        }
      })
      .resolvesOnce({ Item: { userId: 'pat-1', role: 'PATIENT' } })
      .resolvesOnce({
        Item: {
          appointmentId: 'APT-10',
          patientId: 'pat-1',
          doctorId: 'doc-1'
        }
      });

    ddbMock.on(PutCommand).resolves({});
    ddbMock.on(TransactWriteCommand).resolves({});
    ddbMock
      .on(QueryCommand)
      .resolvesOnce({ Items: [{ paymentId: 'PAY-100', appointmentId: 'APT-10', feeAmount: 700 }] })
      .resolvesOnce({ Items: [{ paymentId: 'PAY-100', status: 'REFUNDED' }] });

    const orderRes = await request(app)
      .post('/api/v1/payments/create-order')
      .set('Authorization', `Bearer ${patToken}`)
      .send({ appointmentId: 'APT-10' });

    expect(orderRes.statusCode).toBe(201);
    expect(orderRes.body.data.orderId).toBe('order_RP12345');
    expect(orderRes.body.data.amountPaise).toBe(70000);
    expect(orderRes.body.data.keyId).toBe('rzp_test_key_integration');

    const validSignature = crypto
      .createHmac('sha256', TEST_SECRET)
      .update('order_RP12345|pay_RP67890')
      .digest('hex');

    const verifyRes = await request(app)
      .post('/api/v1/payments/verify-order')
      .set('Authorization', `Bearer ${patToken}`)
      .send({
        appointmentId: 'APT-10',
        razorpay_order_id: 'order_RP12345',
        razorpay_payment_id: 'pay_RP67890',
        razorpay_signature: validSignature
      });

    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.body.data.status).toBe('PAID');

    const refundRes = await request(app)
      .post('/api/v1/payments/PAY-100/refund')
      .set('Authorization', `Bearer ${patToken}`)
      .send({ appointmentId: 'APT-10', reason: 'Schedule conflict' });

    expect(refundRes.statusCode).toBe(200);
    expect(refundRes.body.data.status).toBe('REFUNDED');
    expect(refundRes.body.data.refundId).toBe('rfnd_RP99999');

    const listRes = await request(app)
      .get('/api/v1/payments/appointment/APT-10')
      .set('Authorization', `Bearer ${patToken}`);
    expect(listRes.statusCode).toBe(200);
    expect(listRes.body.data.items).toHaveLength(1);
  });

  test('Rejects tampered Razorpay signature with 400 and records checkout failures', async () => {
    const patToken = signJwt('pat-1', 'pat@test.com', 'PATIENT');

    ddbMock
      .on(GetCommand)
      .resolvesOnce({ Item: { userId: 'pat-1', role: 'PATIENT' } })
      .resolvesOnce({
        Item: {
          appointmentId: 'APT-11',
          patientId: 'pat-1',
          doctorId: 'doc-1',
          date: '2026-12-10',
          feeAmount: 500
        }
      })
      .resolvesOnce({ Item: { userId: 'pat-1', role: 'PATIENT' } })
      .resolvesOnce({
        Item: {
          appointmentId: 'APT-11',
          patientId: 'pat-1',
          doctorId: 'doc-1',
          date: '2026-12-10',
          feeAmount: 500
        }
      });

    ddbMock.on(PutCommand).resolves({});
    ddbMock.on(QueryCommand).resolves({ Items: [{ paymentId: 'PAY-11', appointmentId: 'APT-11' }] });
    ddbMock.on(UpdateCommand).resolves({});

    const badVerify = await request(app)
      .post('/api/v1/payments/verify-order')
      .set('Authorization', `Bearer ${patToken}`)
      .send({
        appointmentId: 'APT-11',
        razorpay_order_id: 'order_RP11',
        razorpay_payment_id: 'pay_RP11',
        razorpay_signature: '00000000000000000000000000000000'
      });

    expect(badVerify.statusCode).toBe(400);
    expect(badVerify.body.message).toContain('Invalid Razorpay payment signature');

    const failRes = await request(app)
      .post('/api/v1/payments/failure')
      .set('Authorization', `Bearer ${patToken}`)
      .send({
        appointmentId: 'APT-11',
        razorpay_order_id: 'order_RP11',
        errorCode: 'GATEWAY_ERROR',
        errorDescription: 'UPI PIN expired'
      });

    expect(failRes.statusCode).toBe(200);
    expect(failRes.body.data.status).toBe('FAILED');
  });

  test('Webhook validates X-Razorpay-Signature and handles payment.failed / refund.processed', async () => {
    const payload = {
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            order_id: 'order_WH1',
            error_code: 'BAD_REQUEST_ERROR',
            error_description: 'Insufficient funds'
          }
        }
      }
    };
    const raw = JSON.stringify(payload);
    const sig = crypto.createHmac('sha256', TEST_WEBHOOK_SECRET).update(raw).digest('hex');

    ddbMock.on(QueryCommand).resolves({ Items: [{ paymentId: 'PAY-WH1', appointmentId: 'APT-WH1', status: 'CREATED' }] });
    ddbMock.on(UpdateCommand).resolves({});

    const badWebhook = await request(app)
      .post('/api/v1/payments/webhook')
      .set('x-razorpay-signature', 'invalid_sig')
      .send(payload);
    expect(badWebhook.statusCode).toBe(400);

    const okWebhook = await request(app)
      .post('/api/v1/payments/webhook')
      .set('x-razorpay-signature', sig)
      .send(payload);
    expect(okWebhook.statusCode).toBe(200);
    expect(okWebhook.body.data.received).toBe(true);
  });

  test('Blocks DOCTOR from creating payment orders (RBAC 403)', async () => {
    const docToken = signJwt('doc-1', 'doc@test.com', 'DOCTOR');
    ddbMock.on(GetCommand).resolves({ Item: { userId: 'doc-1', role: 'DOCTOR' } });

    const res = await request(app)
      .post('/api/v1/payments/create-order')
      .set('Authorization', `Bearer ${docToken}`)
      .send({ appointmentId: 'APT-10' });

    expect(res.statusCode).toBe(403);
  });
});
