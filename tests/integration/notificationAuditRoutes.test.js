const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { mockClient } = require('aws-sdk-client-mock');
const { DynamoDBDocumentClient, GetCommand, QueryCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');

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
    keyid: 'kid-n1',
    issuer,
    expiresIn: '1h'
  });
};

describe('Notifications & Admin Audit Log Routes', () => {
  beforeEach(() => {
    ddbMock.reset();
    resetJwksClientForTest();
  });

  test('GET /notifications lists unread count and PATCH /notifications/read marks item read', async () => {
    const patToken = signJwt('pat-1', 'pat@test.com', 'PATIENT');
    ddbMock.on(GetCommand).resolves({ Item: { userId: 'pat-1', role: 'PATIENT' } });
    ddbMock.on(QueryCommand).resolves({
      Items: [
        { notificationId: 'NTF-1', SK: 'NOTIF#2026-12-10T09:00:00Z#NTF-1', read: false, title: 'Confirmed' },
        { notificationId: 'NTF-2', SK: 'NOTIF#2026-12-09T09:00:00Z#NTF-2', read: true, title: 'Booked' }
      ]
    });
    ddbMock.on(UpdateCommand).resolves({
      Attributes: { notificationId: 'NTF-1', SK: 'NOTIF#2026-12-10T09:00:00Z#NTF-1', read: true }
    });

    const listRes = await request(app)
      .get('/api/v1/notifications?limit=10')
      .set('Authorization', `Bearer ${patToken}`);
    expect(listRes.statusCode).toBe(200);
    expect(listRes.body.data.unreadCount).toBe(1);
    expect(listRes.body.data.items).toHaveLength(2);

    const invalidRead = await request(app)
      .patch('/api/v1/notifications/read')
      .set('Authorization', `Bearer ${patToken}`)
      .send({ sk: 'x' });
    expect(invalidRead.statusCode).toBe(400);

    const readRes = await request(app)
      .patch('/api/v1/notifications/read')
      .set('Authorization', `Bearer ${patToken}`)
      .send({ sk: 'NOTIF#2026-12-10T09:00:00Z#NTF-1' });
    expect(readRes.statusCode).toBe(200);
    expect(readRes.body.data.read).toBe(true);
  });

  test('PATCH /notifications/read returns 404 when notification does not exist', async () => {
    const patToken = signJwt('pat-1', 'pat@test.com', 'PATIENT');
    ddbMock.on(GetCommand).resolves({ Item: { userId: 'pat-1', role: 'PATIENT' } });
    const err = new Error('Conditional check failed');
    err.name = 'ConditionalCheckFailedException';
    ddbMock.on(UpdateCommand).rejects(err);

    const res = await request(app)
      .patch('/api/v1/notifications/read')
      .set('Authorization', `Bearer ${patToken}`)
      .send({ sk: 'NOTIF#missing#NTF-99' });
    expect(res.statusCode).toBe(404);
  });

  test('GET /admin/audit-logs enforces ADMIN RBAC and validates date format', async () => {
    const patToken = signJwt('pat-1', 'pat@test.com', 'PATIENT');
    const docToken = signJwt('doc-1', 'doc@test.com', 'DOCTOR');
    const admToken = signJwt('adm-1', 'adm@test.com', 'ADMIN');

    ddbMock
      .on(GetCommand)
      .resolvesOnce({ Item: { userId: 'pat-1', role: 'PATIENT' } })
      .resolvesOnce({ Item: { userId: 'doc-1', role: 'DOCTOR' } })
      .resolvesOnce({ Item: { userId: 'adm-1', role: 'ADMIN' } })
      .resolvesOnce({ Item: { userId: 'adm-1', role: 'ADMIN' } });

    ddbMock.on(QueryCommand).resolves({
      Items: [{ logId: 'AUD-1', action: 'APPOINTMENT_BOOKED', actorId: 'pat-1' }],
      LastEvaluatedKey: null
    });

    const patRes = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${patToken}`);
    expect(patRes.statusCode).toBe(403);

    const docRes = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${docToken}`);
    expect(docRes.statusCode).toBe(403);

    const badDateRes = await request(app)
      .get('/api/v1/admin/audit-logs?date=10-12-2026')
      .set('Authorization', `Bearer ${admToken}`);
    expect(badDateRes.statusCode).toBe(400);

    const admRes = await request(app)
      .get('/api/v1/admin/audit-logs?date=2026-12-10&limit=25')
      .set('Authorization', `Bearer ${admToken}`);
    expect(admRes.statusCode).toBe(200);
    expect(admRes.body.data.items).toHaveLength(1);
  });
});
