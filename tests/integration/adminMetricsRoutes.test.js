const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { mockClient } = require('aws-sdk-client-mock');
const { DynamoDBDocumentClient, GetCommand, QueryCommand } = require('@aws-sdk/lib-dynamodb');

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

const signJwt = (sub, email, role) => {
  const issuer =
    config.jwtIssuer ||
    `https://cognito-idp.${config.awsRegion}.amazonaws.com/${config.cognitoUserPoolId}`;
  return jwt.sign({ sub, email, 'custom:role': role }, mockPrivateKey, {
    algorithm: 'RS256',
    keyid: 'kid-m1',
    issuer,
    expiresIn: '1h'
  });
};

describe('Admin Analytics Metrics API Integration Tests', () => {
  beforeEach(() => {
    ddbMock.reset();
    resetJwksClientForTest();
  });

  test('GET /admin/metrics blocks lower roles (403) and aggregates multi-page metrics for ADMIN', async () => {
    const patToken = signJwt('pat-1', 'pat@test.com', 'PATIENT');
    const admToken = signJwt('adm-1', 'adm@test.com', 'ADMIN');

    ddbMock
      .on(GetCommand)
      .resolvesOnce({ Item: { userId: 'pat-1', role: 'PATIENT' } })
      .resolvesOnce({ Item: { userId: 'adm-1', role: 'ADMIN' } });

    ddbMock
      .on(QueryCommand)
      .resolvesOnce({
        Items: [
          { date: '2026-12-09', status: 'COMPLETED', paymentStatus: 'PAID', feeAmount: 600 },
          { date: '2026-12-09', status: 'CANCELLED', paymentStatus: 'REFUNDED', feeAmount: 500 }
        ],
        LastEvaluatedKey: { PK: 'APPT#2' }
      })
      .resolvesOnce({
        Items: [
          { date: '2026-12-10', status: 'CONFIRMED', paymentStatus: 'PAID', feeAmount: 800 },
          { date: '2026-12-10', status: 'PENDING', paymentStatus: 'UNPAID', feeAmount: 500 }
        ],
        LastEvaluatedKey: null
      });

    const patRes = await request(app)
      .get('/api/v1/admin/metrics')
      .set('Authorization', `Bearer ${patToken}`);
    expect(patRes.statusCode).toBe(403);

    const admRes = await request(app)
      .get('/api/v1/admin/metrics')
      .set('Authorization', `Bearer ${admToken}`);
    expect(admRes.statusCode).toBe(200);
    expect(admRes.body.data.totalAppointments).toBe(4);
    expect(admRes.body.data.totalPaidRevenue).toBe(1400);
    expect(admRes.body.data.statusCounts).toEqual({
      PENDING: 1,
      CONFIRMED: 1,
      COMPLETED: 1,
      CANCELLED: 1
    });
    expect(admRes.body.data.dailySeries).toHaveLength(2);
    expect(admRes.body.data.dailySeries[0].date).toBe('2026-12-09');
  });
});
