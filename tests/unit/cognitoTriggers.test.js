const { mockClient } = require('aws-sdk-client-mock');
const { SESClient, SendEmailCommand } = require('@aws-sdk/client-ses');
const {
  defineAuthChallenge,
  createAuthChallenge,
  verifyAuthChallengeResponse
} = require('../../backend/src/handlers/cognitoTriggers');

const sesMock = mockClient(SESClient);

describe('Cognito Email OTP Custom Auth Triggers', () => {
  beforeEach(() => {
    sesMock.reset();
    sesMock.on(SendEmailCommand).resolves({});
  });
  test('defineAuthChallenge requests CUSTOM_CHALLENGE initially', async () => {
    const event = { request: { session: [] }, response: {} };
    const result = await defineAuthChallenge(event);

    expect(result.response.challengeName).toBe('CUSTOM_CHALLENGE');
    expect(result.response.issueTokens).toBe(false);
    expect(result.response.failAuthentication).toBe(false);
  });

  test('defineAuthChallenge issues tokens when challenge passes', async () => {
    const event = {
      request: {
        session: [{ challengeName: 'CUSTOM_CHALLENGE', challengeResult: true }]
      },
      response: {}
    };
    const result = await defineAuthChallenge(event);

    expect(result.response.issueTokens).toBe(true);
    expect(result.response.failAuthentication).toBe(false);
  });

  test('defineAuthChallenge fails auth after 3 failed attempts', async () => {
    const event = {
      request: {
        session: [
          { challengeName: 'CUSTOM_CHALLENGE', challengeResult: false },
          { challengeName: 'CUSTOM_CHALLENGE', challengeResult: false },
          { challengeName: 'CUSTOM_CHALLENGE', challengeResult: false }
        ]
      },
      response: {}
    };
    const result = await defineAuthChallenge(event);

    expect(result.response.issueTokens).toBe(false);
    expect(result.response.failAuthentication).toBe(true);
  });

  test('createAuthChallenge generates 6-digit OTP and stores in privateChallengeParameters', async () => {
    const event = {
      request: {
        userAttributes: { email: 'patient@example.com' },
        session: []
      },
      response: {}
    };
    const result = await createAuthChallenge(event);

    expect(result.response.privateChallengeParameters.answer).toMatch(/^\d{6}$/);
    expect(result.response.publicChallengeParameters.email).toBe('patient@example.com');
  });

  test('createAuthChallenge reuses existing code on retry', async () => {
    const event = {
      request: {
        userAttributes: { email: 'patient@example.com' },
        session: [{ challengeMetadata: '654321' }]
      },
      response: {}
    };
    const result = await createAuthChallenge(event);

    expect(result.response.privateChallengeParameters.answer).toBe('654321');
  });

  test('verifyAuthChallengeResponse validates OTP accurately', async () => {
    const validEvent = {
      request: {
        privateChallengeParameters: { answer: '123456' },
        challengeAnswer: '123456'
      },
      response: {}
    };
    const invalidEvent = {
      request: {
        privateChallengeParameters: { answer: '123456' },
        challengeAnswer: '999999'
      },
      response: {}
    };

    expect((await verifyAuthChallengeResponse(validEvent)).response.answerCorrect).toBe(true);
    expect((await verifyAuthChallengeResponse(invalidEvent)).response.answerCorrect).toBe(false);
  });
});
