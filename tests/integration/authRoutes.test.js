const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { mockClient } = require('aws-sdk-client-mock');
const { DynamoDBDocumentClient, PutCommand, GetCommand, QueryCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');
const {
  CognitoIdentityProviderClient,
  SignUpCommand,
  ConfirmSignUpCommand,
  ResendConfirmationCodeCommand,
  InitiateAuthCommand,
  RespondToAuthChallengeCommand
} = require('@aws-sdk/client-cognito-identity-provider');

const ddbMock = mockClient(DynamoDBDocumentClient);
const cognitoMock = mockClient(CognitoIdentityProviderClient);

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
const { requireRole } = require('../../backend/src/middlewares/rbacMiddleware');

const signTestJwt = (payload) => {
  const issuer =
    config.jwtIssuer ||
    `https://cognito-idp.${config.awsRegion}.amazonaws.com/${config.cognitoUserPoolId}`;
  return jwt.sign(payload, mockPrivateKey, {
    algorithm: 'RS256',
    keyid: 'test-kid-1',
    issuer,
    expiresIn: '1h'
  });
};

describe('Auth API Routes & RBAC Integration', () => {
  beforeEach(() => {
    ddbMock.reset();
    cognitoMock.reset();
    resetJwksClientForTest();
  });

  test('POST /api/v1/auth/register blocks ADMIN self-signup and allows PATIENT', async () => {
    const adminAttempt = await request(app).post('/api/v1/auth/register').send({
      email: 'evil@test.com',
      password: 'Password1',
      fullName: 'Evil User',
      role: 'ADMIN'
    });
    expect(adminAttempt.statusCode).toBe(400);

    cognitoMock.on(SignUpCommand).resolves({ UserSub: 'user-p1', UserConfirmed: false });
    ddbMock.on(PutCommand).resolves({});

    const validReg = await request(app).post('/api/v1/auth/register').send({
      email: 'patient@test.com',
      password: 'Password1',
      fullName: 'Aarav Sharma',
      role: 'PATIENT'
    });
    expect(validReg.statusCode).toBe(201);
    expect(validReg.body.data.userId).toBe('user-p1');
  });

  test('POST /verify-email, /resend-otp, /login-otp/start, /login-otp/verify and /login succeed', async () => {
    cognitoMock.on(ConfirmSignUpCommand).resolves({});
    cognitoMock.on(ResendConfirmationCodeCommand).resolves({});
    cognitoMock
      .on(InitiateAuthCommand)
      .resolvesOnce({ ChallengeName: 'CUSTOM_CHALLENGE', Session: 'session-xyz-12345' })
      .resolvesOnce({
        AuthenticationResult: { AccessToken: 'a2', IdToken: 'i2', RefreshToken: 'r2', ExpiresIn: 3600 }
      });
    cognitoMock.on(RespondToAuthChallengeCommand).resolves({
      AuthenticationResult: { AccessToken: 'a1', IdToken: 'i1', RefreshToken: 'r1', ExpiresIn: 3600 }
    });
    ddbMock.on(QueryCommand).resolves({
      Items: [{ userId: 'user-p1', email: 'patient@test.com', fullName: 'Aarav', role: 'PATIENT' }]
    });
    ddbMock.on(UpdateCommand).resolves({});

    const verifyRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ email: 'patient@test.com', otp: '123456' });
    expect(verifyRes.statusCode).toBe(200);

    const resendRes = await request(app)
      .post('/api/v1/auth/resend-otp')
      .send({ email: 'patient@test.com' });
    expect(resendRes.statusCode).toBe(200);

    const startRes = await request(app)
      .post('/api/v1/auth/login-otp/start')
      .send({ email: 'patient@test.com' });
    expect(startRes.statusCode).toBe(200);
    expect(startRes.body.data.session).toBe('session-xyz-12345');

    const finishRes = await request(app)
      .post('/api/v1/auth/login-otp/verify')
      .send({ email: 'patient@test.com', session: 'session-xyz-12345', otp: '123456' });
    expect(finishRes.statusCode).toBe(200);
    expect(finishRes.body.data.tokens.idToken).toBe('i1');

    const pwdRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'patient@test.com', password: 'Password1' });
    expect(pwdRes.statusCode).toBe(200);
  });

  test('Protected /auth/me rejects missing/invalid JWT with 401 and returns profile for valid JWT', async () => {
    const noAuth = await request(app).get('/api/v1/auth/me');
    expect(noAuth.statusCode).toBe(401);

    const badJwt = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badJwt.statusCode).toBe(401);

    const token = signTestJwt({
      sub: 'user-p1',
      email: 'patient@test.com',
      'custom:role': 'PATIENT'
    });
    ddbMock.on(GetCommand).resolves({
      Item: { userId: 'user-p1', email: 'patient@test.com', fullName: 'Aarav', role: 'PATIENT' }
    });

    const okRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(okRes.statusCode).toBe(200);
    expect(okRes.body.data.user.role).toBe('PATIENT');
  });

  test('RBAC blocks PATIENT and DOCTOR from /api/v1/admin/overview (403) and allows ADMIN (200)', async () => {
    ddbMock
      .on(GetCommand)
      .resolvesOnce({ Item: { userId: 'u-pat', email: 'pat@test.com', role: 'PATIENT' } })
      .resolvesOnce({ Item: { userId: 'u-doc', email: 'doc@test.com', role: 'DOCTOR' } })
      .resolvesOnce({ Item: { userId: 'u-adm', email: 'adm@test.com', role: 'ADMIN' } });

    const patientToken = signTestJwt({ sub: 'u-pat', email: 'pat@test.com', 'custom:role': 'PATIENT' });
    const patAdminAttempt = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(patAdminAttempt.statusCode).toBe(403);

    const doctorToken = signTestJwt({ sub: 'u-doc', email: 'doc@test.com', 'custom:role': 'DOCTOR' });
    const docAdminAttempt = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(docAdminAttempt.statusCode).toBe(403);

    const adminToken = signTestJwt({ sub: 'u-adm', email: 'adm@test.com', 'custom:role': 'ADMIN' });
    const adminOk = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminOk.statusCode).toBe(200);
    expect(adminOk.body.data.adminEmail).toBe('adm@test.com');
  });

  test('requireRole returns 401 if req.user is missing', () => {
    const next = jest.fn();
    requireRole('ADMIN')({}, {}, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));
  });
});
