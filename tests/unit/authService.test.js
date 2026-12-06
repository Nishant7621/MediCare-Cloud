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
const { SESClient, SendEmailCommand } = require('@aws-sdk/client-ses');
const nodemailer = require('nodemailer');

const ddbMock = mockClient(DynamoDBDocumentClient);
const cognitoMock = mockClient(CognitoIdentityProviderClient);
const sesMock = mockClient(SESClient);

const userDao = require('../../backend/src/dao/userDao');
const authService = require('../../backend/src/services/authService');
const { sendEmail } = require('../../backend/src/utils/emailSender');
const { TooManyRequestsError } = require('../../backend/src/utils/errors');

describe('User DAO, Email Sender & Cognito OTP Auth Service', () => {
  beforeEach(() => {
    ddbMock.reset();
    cognitoMock.reset();
    sesMock.reset();
    delete process.env.EMAIL_FROM;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
  });

  test('userDao creates, finds, updates, and lists users via Single-Table keys', async () => {
    ddbMock.on(PutCommand).resolves({});
    ddbMock.on(GetCommand).resolves({
      Item: { userId: 'u-1', email: 'pat@test.com', role: 'PATIENT' }
    });
    ddbMock.on(QueryCommand).resolves({
      Items: [{ userId: 'u-1', email: 'pat@test.com', role: 'PATIENT' }],
      LastEvaluatedKey: null
    });
    ddbMock.on(UpdateCommand).resolves({
      Attributes: { userId: 'u-1', verified: true }
    });

    const created = await userDao.createUser({
      userId: 'u-1',
      email: 'Pat@Test.com',
      fullName: 'Pat One',
      role: 'PATIENT'
    });
    expect(created.PK).toBe('USER#u-1');
    expect(created.GSI2PK).toBe('EMAIL#pat@test.com');

    expect((await userDao.findById('u-1')).userId).toBe('u-1');
    expect((await userDao.findByEmail('pat@test.com')).userId).toBe('u-1');
    expect((await userDao.markEmailVerified('u-1')).verified).toBe(true);
    expect((await userDao.listByRole('PATIENT')).items).toHaveLength(1);
  });

  test('authService registers user and verifies registration OTP', async () => {
    cognitoMock.on(SignUpCommand).resolves({ UserSub: 'sub-123', UserConfirmed: false });
    ddbMock.on(PutCommand).resolves({});

    const reg = await authService.registerUser({
      email: 'doc@test.com',
      password: 'Password1',
      fullName: 'Dr. Roy',
      role: 'DOCTOR',
      specialization: 'Neurology'
    });
    expect(reg.userId).toBe('sub-123');
    expect(reg.userConfirmed).toBe(false);

    cognitoMock.on(ConfirmSignUpCommand).resolves({});
    ddbMock.on(QueryCommand).resolves({ Items: [{ userId: 'sub-123' }] });
    ddbMock.on(UpdateCommand).resolves({ Attributes: { userId: 'sub-123', verified: true } });

    const ver = await authService.verifyRegistrationOtp({ email: 'doc@test.com', otp: '123456' });
    expect(ver.verified).toBe(true);

    cognitoMock.on(ResendConfirmationCodeCommand).resolves({});
    const resent = await authService.resendRegistrationOtp({ email: 'doc@test.com' });
    expect(resent.sent).toBe(true);
  });

  test('authService executes Email+OTP login flow and password fallback flow', async () => {
    cognitoMock.on(InitiateAuthCommand).resolvesOnce({
      ChallengeName: 'CUSTOM_CHALLENGE',
      Session: 'sess-abc'
    });

    const start = await authService.startEmailOtpLogin({ email: 'pat@test.com' });
    expect(start.session).toBe('sess-abc');

    cognitoMock.on(RespondToAuthChallengeCommand).resolves({
      AuthenticationResult: {
        AccessToken: 'acc',
        IdToken: 'id',
        RefreshToken: 'ref',
        ExpiresIn: 3600
      }
    });
    ddbMock.on(QueryCommand).resolves({
      Items: [{ userId: 'u-1', email: 'pat@test.com', fullName: 'Pat One', role: 'PATIENT' }]
    });

    const loginRes = await authService.verifyEmailOtpLogin({
      email: 'pat@test.com',
      session: 'sess-abc',
      otp: '123456'
    });
    expect(loginRes.tokens.idToken).toBe('id');
    expect(loginRes.user.role).toBe('PATIENT');

    cognitoMock.on(InitiateAuthCommand).resolvesOnce({
      AuthenticationResult: { AccessToken: 'acc2', IdToken: 'id2', RefreshToken: 'ref2', ExpiresIn: 3600 }
    });
    const pwdLogin = await authService.loginWithPassword({ email: 'pat@test.com', password: 'Password1' });
    expect(pwdLogin.tokens.accessToken).toBe('acc2');
  });

  test('authService maps Cognito conflict and invalid OTP errors cleanly', async () => {
    const conflictErr = new Error('Exists');
    conflictErr.name = 'UsernameExistsException';
    cognitoMock.on(SignUpCommand).rejects(conflictErr);
    await expect(
      authService.registerUser({ email: 'a@b.com', password: 'Password1', fullName: 'A B', role: 'PATIENT' })
    ).rejects.toThrow('An account with this email already exists');

    const badOtpErr = new Error('Mismatch');
    badOtpErr.name = 'CodeMismatchException';
    cognitoMock.on(ConfirmSignUpCommand).rejects(badOtpErr);
    await expect(authService.verifyRegistrationOtp({ email: 'a@b.com', otp: '000000' })).rejects.toThrow(
      'Invalid or expired verification OTP'
    );

    const notFoundErr = new Error('Missing');
    notFoundErr.name = 'UserNotFoundException';
    cognitoMock.on(InitiateAuthCommand).rejects(notFoundErr);
    await expect(authService.startEmailOtpLogin({ email: 'none@b.com' })).rejects.toThrow(
      'User account not found'
    );

    expect(new TooManyRequestsError().statusCode).toBe(429);
  });

  test('emailSender uses SES primary and falls back to SMTP when SES fails', async () => {
    expect((await sendEmail({ to: '', subject: 'x', text: 'y' })).provider).toBe('skipped');

    process.env.EMAIL_FROM = 'Nishantjha203@gmail.com';
    sesMock.on(SendEmailCommand).resolves({});
    expect((await sendEmail({ to: 'u@test.com', subject: 'Hi', text: 'Code' })).provider).toBe('ses');

    sesMock.on(SendEmailCommand).rejects(new Error('Email address is not verified'));
    process.env.SMTP_USER = 'Nishantjha203@gmail.com';
    process.env.SMTP_PASS = 'apppass123456789';
    const sendMailSpy = jest.fn().mockResolvedValue({ messageId: 'm1' });
    jest.spyOn(nodemailer, 'createTransport').mockReturnValue({ sendMail: sendMailSpy });

    const fallback = await sendEmail({ to: 'eval@company.com', subject: 'OTP', text: '123456' });
    expect(fallback.provider).toBe('smtp');
    expect(fallback.sent).toBe(true);
    jest.restoreAllMocks();
  });
});
