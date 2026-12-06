const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { mockClient } = require('aws-sdk-client-mock');
const { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } = require('@aws-sdk/lib-dynamodb');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');

const ddbMock = mockClient(DynamoDBDocumentClient);
const s3Mock = mockClient(S3Client);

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

jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: jest.fn().mockResolvedValue('https://private-bucket.s3.ap-southeast-2.amazonaws.com/signed-report?X-Amz-Expires=300')
}));

const config = require('../../backend/src/config/env');
const app = require('../../backend/src/app');
const { resetJwksClientForTest } = require('../../backend/src/middlewares/authMiddleware');

const signJwt = (sub, email, role) => {
  const issuer =
    config.jwtIssuer ||
    `https://cognito-idp.${config.awsRegion}.amazonaws.com/${config.cognitoUserPoolId}`;
  return jwt.sign({ sub, email, 'custom:role': role }, mockPrivateKey, {
    algorithm: 'RS256',
    keyid: 'kid-r1',
    issuer,
    expiresIn: '1h'
  });
};

describe('Private S3 Report Upload & Download Routes', () => {
  beforeEach(() => {
    ddbMock.reset();
    s3Mock.reset();
    resetJwksClientForTest();
  });

  test('POST /reports uploads valid PDF, rejects spoofed headers and >5MB files', async () => {
    const patToken = signJwt('pat-1', 'pat@test.com', 'PATIENT');
    ddbMock
      .on(GetCommand)
      .resolvesOnce({ Item: { userId: 'pat-1', role: 'PATIENT' } })
      .resolvesOnce({ Item: { appointmentId: 'APT-1', patientId: 'pat-1', doctorId: 'doc-1' } })
      .resolvesOnce({ Item: { userId: 'pat-1', role: 'PATIENT' } })
      .resolvesOnce({ Item: { appointmentId: 'APT-1', patientId: 'pat-1', doctorId: 'doc-1' } })
      .resolvesOnce({ Item: { userId: 'pat-1', role: 'PATIENT' } });
    ddbMock.on(PutCommand).resolves({});
    s3Mock.on(PutObjectCommand).resolves({});

    const validPdf = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
    const uploadOk = await request(app)
      .post('/api/v1/appointments/APT-1/reports')
      .set('Authorization', `Bearer ${patToken}`)
      .attach('report', validPdf, { filename: 'ecg.pdf', contentType: 'application/pdf' });
    expect(uploadOk.statusCode).toBe(201);
    expect(uploadOk.body.data.storageVisibility).toBe('PRIVATE');

    const spoofedPdf = Buffer.from([0x4d, 0x5a, 0x90, 0x00]); // EXE masquerading as PDF
    const spoofFail = await request(app)
      .post('/api/v1/appointments/APT-1/reports')
      .set('Authorization', `Bearer ${patToken}`)
      .attach('report', spoofedPdf, { filename: 'malware.pdf', contentType: 'application/pdf' });
    expect(spoofFail.statusCode).toBe(400);

    const oversized = Buffer.alloc(5 * 1024 * 1024 + 100, 0x25);
    const sizeFail = await request(app)
      .post('/api/v1/appointments/APT-1/reports')
      .set('Authorization', `Bearer ${patToken}`)
      .attach('report', oversized, { filename: 'huge.pdf', contentType: 'application/pdf' });
    expect(sizeFail.statusCode).toBe(400);
    expect(sizeFail.body.message).toContain('5 MB');
  });

  test('GET /reports and /download enforce ownership & return pre-signed URL to assigned Doctor', async () => {
    const docToken = signJwt('doc-1', 'doc@test.com', 'DOCTOR');
    ddbMock
      .on(GetCommand)
      .resolvesOnce({ Item: { userId: 'doc-1', role: 'DOCTOR' } })
      .resolvesOnce({ Item: { appointmentId: 'APT-1', patientId: 'pat-1', doctorId: 'doc-1' } })
      .resolvesOnce({ Item: { userId: 'doc-1', role: 'DOCTOR' } })
      .resolvesOnce({ Item: { appointmentId: 'APT-1', patientId: 'pat-1', doctorId: 'doc-1' } })
      .resolvesOnce({
        Item: {
          reportId: 'RPT-1',
          fileName: 'ecg.pdf',
          mimeType: 'application/pdf',
          s3Key: 'reports/APT-1/RPT-1-ecg.pdf'
        }
      });
    ddbMock.on(QueryCommand).resolves({ Items: [{ reportId: 'RPT-1', fileName: 'ecg.pdf' }] });

    const listRes = await request(app)
      .get('/api/v1/appointments/APT-1/reports')
      .set('Authorization', `Bearer ${docToken}`);
    expect(listRes.statusCode).toBe(200);
    expect(listRes.body.data.items).toHaveLength(1);

    const dlRes = await request(app)
      .get('/api/v1/appointments/APT-1/reports/RPT-1/download')
      .set('Authorization', `Bearer ${docToken}`);
    expect(dlRes.statusCode).toBe(200);
    expect(dlRes.body.data.downloadUrl).toContain('X-Amz-Expires=300');
  });
});
