const {
  SignUpCommand,
  ConfirmSignUpCommand,
  ResendConfirmationCodeCommand,
  InitiateAuthCommand,
  RespondToAuthChallengeCommand
} = require('@aws-sdk/client-cognito-identity-provider');
const { cognitoClient } = require('../config/aws');
const config = require('../config/env');
const userDao = require('../dao/userDao');
const { BadRequestError, ConflictError, UnauthorizedError, NotFoundError } = require('../utils/errors');

const mapCognitoError = (err) => {
  const code = err?.name || '';
  if (code === 'UsernameExistsException') {
    return new ConflictError('An account with this email already exists');
  }
  if (code === 'CodeMismatchException' || code === 'ExpiredCodeException') {
    return new BadRequestError('Invalid or expired verification OTP');
  }
  if (code === 'NotAuthorizedException' || code === 'UserNotConfirmedException') {
    return new UnauthorizedError(err.message || 'Authentication failed');
  }
  if (code === 'UserNotFoundException') {
    return new NotFoundError('User account not found');
  }
  return err;
};

const authService = {
  registerUser: async ({ email, password, fullName, role, specialization }) => {
    try {
      const cognitoRes = await cognitoClient.send(
        new SignUpCommand({
          ClientId: config.cognitoClientId,
          Username: email,
          Password: password,
          UserAttributes: [
            { Name: 'email', Value: email },
            { Name: 'custom:role', Value: role },
            { Name: 'custom:fullName', Value: fullName }
          ]
        })
      );

      const userId = cognitoRes.UserSub;
      const profile = await userDao.createUser({
        userId,
        email,
        fullName,
        role,
        specialization: specialization || null,
        verified: false
      });

      return {
        userId: profile.userId,
        email: profile.email,
        role: profile.role,
        userConfirmed: Boolean(cognitoRes.UserConfirmed),
        message: 'Registration successful. Please enter the 6-digit OTP sent to your email.'
      };
    } catch (err) {
      throw mapCognitoError(err);
    }
  },

  verifyRegistrationOtp: async ({ email, otp }) => {
    try {
      await cognitoClient.send(
        new ConfirmSignUpCommand({
          ClientId: config.cognitoClientId,
          Username: email,
          ConfirmationCode: otp
        })
      );

      const existing = await userDao.findByEmail(email);
      if (existing) {
        await userDao.markEmailVerified(existing.userId);
      }

      return {
        verified: true,
        email,
        message: 'Email verified successfully. You can now sign in with Email + OTP.'
      };
    } catch (err) {
      throw mapCognitoError(err);
    }
  },

  resendRegistrationOtp: async ({ email }) => {
    try {
      await cognitoClient.send(
        new ResendConfirmationCodeCommand({
          ClientId: config.cognitoClientId,
          Username: email
        })
      );
      return {
        sent: true,
        email,
        message: 'A new 6-digit verification OTP has been sent to your email.'
      };
    } catch (err) {
      throw mapCognitoError(err);
    }
  },

  startEmailOtpLogin: async ({ email }) => {
    try {
      const authRes = await cognitoClient.send(
        new InitiateAuthCommand({
          ClientId: config.cognitoClientId,
          AuthFlow: 'CUSTOM_AUTH',
          AuthParameters: {
            USERNAME: email
          }
        })
      );

      return {
        challengeName: authRes.ChallengeName || 'CUSTOM_CHALLENGE',
        session: authRes.Session,
        email,
        message: 'A 6-digit login OTP has been sent to your registered email.'
      };
    } catch (err) {
      throw mapCognitoError(err);
    }
  },

  verifyEmailOtpLogin: async ({ email, session, otp }) => {
    try {
      const challengeRes = await cognitoClient.send(
        new RespondToAuthChallengeCommand({
          ClientId: config.cognitoClientId,
          ChallengeName: 'CUSTOM_CHALLENGE',
          Session: session,
          ChallengeResponses: {
            USERNAME: email,
            ANSWER: otp
          }
        })
      );

      if (!challengeRes.AuthenticationResult) {
        throw new UnauthorizedError('Invalid OTP. Please check the code and try again.');
      }

      const profile = await userDao.findByEmail(email);
      return {
        tokens: {
          accessToken: challengeRes.AuthenticationResult.AccessToken,
          idToken: challengeRes.AuthenticationResult.IdToken,
          refreshToken: challengeRes.AuthenticationResult.RefreshToken,
          expiresIn: challengeRes.AuthenticationResult.ExpiresIn
        },
        user: profile
          ? {
              userId: profile.userId,
              email: profile.email,
              fullName: profile.fullName,
              role: profile.role,
              specialization: profile.specialization
            }
          : { email }
      };
    } catch (err) {
      throw mapCognitoError(err);
    }
  },

  loginWithPassword: async ({ email, password }) => {
    try {
      const authRes = await cognitoClient.send(
        new InitiateAuthCommand({
          ClientId: config.cognitoClientId,
          AuthFlow: 'USER_PASSWORD_AUTH',
          AuthParameters: {
            USERNAME: email,
            PASSWORD: password
          }
        })
      );

      if (!authRes || !authRes.AuthenticationResult) {
        throw new UnauthorizedError('Invalid email or password');
      }

      const profile = await userDao.findByEmail(email);
      return {
        tokens: {
          accessToken: authRes.AuthenticationResult.AccessToken,
          idToken: authRes.AuthenticationResult.IdToken,
          refreshToken: authRes.AuthenticationResult.RefreshToken,
          expiresIn: authRes.AuthenticationResult.ExpiresIn
        },
        user: profile
          ? {
              userId: profile.userId,
              email: profile.email,
              fullName: profile.fullName,
              role: profile.role,
              specialization: profile.specialization
            }
          : { email }
      };
    } catch (err) {
      throw mapCognitoError(err);
    }
  }
};

module.exports = authService;
