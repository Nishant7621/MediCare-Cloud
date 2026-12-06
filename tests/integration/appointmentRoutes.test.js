const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { mockClient } = require('aws-sdk-client-mock');
const {
  DynamoDBDocumentClient,
  PutCommand,
  GetCommand,
  QueryCommand,
  TransactWriteCommand
} = require('@aws-sdk/lib-dynamodb');
const { SESClient, SendEmailCommand } = require('@aws-sdk/client-ses');

const ddbMock = mockClient(DynamoDBDocumentClient);
const sesMock = mockClient(SESClient);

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
    keyid: 'kid-1',
    issuer,
    expiresIn: '1h'
  });
};

describe('Appointment CRUD, Pagination & RBAC Routes', () => {
  beforeEach(() => {
    ddbMock.reset();
    sesMock.reset();
    sesMock.on(SendEmailCommand).resolves({});
    resetJwksClientForTest();
  });

  test('DOCTOR publishes slot; PATIENT gets 403 when trying to create slot', async () => {
    const patToken = signJwt('pat-1', 'pat@test.com', 'PATIENT');
    const docToken = signJwt('doc-1', 'doc@test.com', 'DOCTOR');
    ddbMock
      .on(GetCommand)
      .resolvesOnce({ Item: { userId: 'pat-1', role: 'PATIENT', fullName: 'Pat' } })
      .resolvesOnce({
        Item: { userId: 'doc-1', role: 'DOCTOR', fullName: 'Dr. Nair', specialization: 'Cardiology' }
      });
    ddbMock.on(PutCommand).resolves({});

    const patDenied = await request(app)
      .post('/api/v1/appointments/slots')
      .set('Authorization', `Bearer ${patToken}`)
      .send({ date: '2026-12-10', startTime: '09:00', endTime: '09:30', consultationFee: 500 });
    expect(patDenied.statusCode).toBe(403);

    const docOk = await request(app)
      .post('/api/v1/appointments/slots')
      .set('Authorization', `Bearer ${docToken}`)
      .send({ date: '2026-12-10', startTime: '09:00', endTime: '09:30', consultationFee: 700 });
    expect(docOk.statusCode).toBe(201);
    expect(docOk.body.data.status).toBe('AVAILABLE');
  });

  test('PATIENT lists slots and books an appointment atomically', async () => {
    const patToken = signJwt('pat-1', 'pat@test.com', 'PATIENT');
    ddbMock
      .on(GetCommand)
      .resolvesOnce({ Item: { userId: 'pat-1', role: 'PATIENT', fullName: 'Aarav' } })
      .resolvesOnce({ Item: { userId: 'pat-1', role: 'PATIENT', fullName: 'Aarav' } })
      .resolvesOnce({
        Item: {
          slotId: 'SLT-1',
          doctorId: 'doc-1',
          doctorName: 'Dr. Nair',
          specialization: 'Cardiology',
          date: '2026-12-10',
          startTime: '09:00',
          endTime: '09:30',
          consultationFee: 700,
          status: 'AVAILABLE'
        }
      });
    ddbMock.on(QueryCommand).resolves({ Items: [{ slotId: 'SLT-1' }] });
    ddbMock.on(TransactWriteCommand).resolves({});

    const slotsRes = await request(app)
      .get('/api/v1/appointments/slots?date=2026-12-10&limit=10')
      .set('Authorization', `Bearer ${patToken}`);
    expect(slotsRes.statusCode).toBe(200);
    expect(slotsRes.body.data.items).toHaveLength(1);

    const bookRes = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${patToken}`)
      .send({
        doctorId: 'doc-1',
        slotId: 'SLT-1',
        date: '2026-12-10',
        reason: 'Annual cardiac screening'
      });
    expect(bookRes.statusCode).toBe(201);
    expect(bookRes.body.data.status).toBe('PENDING');
  });

  test('PATIENT cannot confirm own slot or read another patient appointment; DOCTOR confirms & prescribes', async () => {
    const patToken = signJwt('pat-1', 'pat@test.com', 'PATIENT');
    const docToken = signJwt('doc-1', 'doc@test.com', 'DOCTOR');

    ddbMock
      .on(GetCommand)
      .resolvesOnce({ Item: { userId: 'pat-1', role: 'PATIENT' } })
      .resolvesOnce({ Item: { appointmentId: 'APT-1', patientId: 'pat-1', doctorId: 'doc-1', date: '2026-12-10', status: 'PENDING' } })
      .resolvesOnce({ Item: { userId: 'pat-1', role: 'PATIENT' } })
      .resolvesOnce({ Item: { appointmentId: 'APT-99', patientId: 'pat-other', doctorId: 'doc-1' } })
      .resolvesOnce({ Item: { userId: 'doc-1', role: 'DOCTOR' } })
      .resolvesOnce({ Item: { appointmentId: 'APT-1', patientId: 'pat-1', doctorId: 'doc-1', date: '2026-12-10', status: 'PENDING' } })
      .resolvesOnce({ Item: { userId: 'doc-1', role: 'DOCTOR' } })
      .resolvesOnce({ Item: { appointmentId: 'APT-1', patientId: 'pat-1', doctorId: 'doc-1', date: '2026-12-10', status: 'CONFIRMED' } });

    ddbMock.on(TransactWriteCommand).resolves({});
    ddbMock.on(PutCommand).resolves({});

    const patConfirmAttempt = await request(app)
      .patch('/api/v1/appointments/APT-1/status')
      .set('Authorization', `Bearer ${patToken}`)
      .send({ status: 'CONFIRMED' });
    expect(patConfirmAttempt.statusCode).toBe(403);

    const crossTenantAttempt = await request(app)
      .get('/api/v1/appointments/APT-99')
      .set('Authorization', `Bearer ${patToken}`);
    expect(crossTenantAttempt.statusCode).toBe(403);

    const docConfirm = await request(app)
      .patch('/api/v1/appointments/APT-1/status')
      .set('Authorization', `Bearer ${docToken}`)
      .send({ status: 'CONFIRMED', notes: 'Slot confirmed' });
    expect(docConfirm.statusCode).toBe(200);

    const rxRes = await request(app)
      .post('/api/v1/appointments/APT-1/prescription')
      .set('Authorization', `Bearer ${docToken}`)
      .send({
        diagnosis: 'Mild hypertension',
        medications: [{ name: 'Amlodipine', dosage: '5mg OD', durationDays: 30 }],
        instructions: 'Monitor BP every morning'
      });
    expect(rxRes.statusCode).toBe(201);
    expect(rxRes.body.data.diagnosis).toBe('Mild hypertension');
  });

  test('List appointments supports pagination, status filter, and search query', async () => {
    const adminToken = signJwt('adm-1', 'adm@test.com', 'ADMIN');
    ddbMock.on(GetCommand).resolvesOnce({ Item: { userId: 'adm-1', role: 'ADMIN' } });
    ddbMock.on(QueryCommand).resolves({ Items: [{ appointmentId: 'APT-101' }], LastEvaluatedKey: null });

    const res = await request(app)
      .get('/api/v1/appointments?status=CONFIRMED&search=nair&limit=10')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.data.items).toHaveLength(1);
  });
});
