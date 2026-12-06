const crypto = require('crypto');
const { sendEmail } = require('../utils/emailSender');

const defineAuthChallenge = async (event) => {
  const session = event.request.session || [];

  if (
    session.length > 0 &&
    session[session.length - 1].challengeName === 'CUSTOM_CHALLENGE' &&
    session[session.length - 1].challengeResult === true
  ) {
    event.response.issueTokens = true;
    event.response.failAuthentication = false;
    return event;
  }

  if (session.length >= 3) {
    event.response.issueTokens = false;
    event.response.failAuthentication = true;
    return event;
  }

  event.response.issueTokens = false;
  event.response.failAuthentication = false;
  event.response.challengeName = 'CUSTOM_CHALLENGE';
  return event;
};

const createAuthChallenge = async (event) => {
  const email = event.request.userAttributes?.email;
  let secretLoginCode;

  if (!event.request.session || event.request.session.length === 0) {
    secretLoginCode = String(crypto.randomInt(100000, 1000000));

    if (email) {
      await sendEmail({
        to: email,
        subject: 'MediCare Cloud Login OTP',
        text: `Your MediCare Cloud one-time verification code is: ${secretLoginCode}. It expires in 5 minutes.`
      });
    }
  } else {
    const previousChallenge = event.request.session[event.request.session.length - 1];
    secretLoginCode = previousChallenge.challengeMetadata;
  }

  event.response.publicChallengeParameters = { email: email || '' };
  event.response.privateChallengeParameters = { answer: secretLoginCode };
  event.response.challengeMetadata = secretLoginCode;
  return event;
};

const verifyAuthChallengeResponse = async (event) => {
  const expectedAnswer = event.request.privateChallengeParameters?.answer;
  const userAnswer = event.request.challengeAnswer;

  event.response.answerCorrect = Boolean(expectedAnswer && userAnswer === expectedAnswer);
  return event;
};

module.exports = {
  defineAuthChallenge,
  createAuthChallenge,
  verifyAuthChallengeResponse
};
