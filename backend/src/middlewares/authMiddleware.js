const jwt = require('jsonwebtoken');
const jwksRsa = require('jwks-rsa');
const config = require('../config/env');
const userDao = require('../dao/userDao');
const { UnauthorizedError } = require('../utils/errors');

let jwksClientInstance = null;

const getJwksClient = () => {
  if (!jwksClientInstance) {
    const jwksUri = `https://cognito-idp.${config.awsRegion}.amazonaws.com/${config.cognitoUserPoolId}/.well-known/jwks.json`;
    jwksClientInstance = jwksRsa({
      jwksUri,
      cache: true,
      cacheMaxEntries: 5,
      cacheMaxAge: 600000,
      rateLimit: true
    });
  }
  return jwksClientInstance;
};

const getSigningKey = (header, callback) => {
  const client = getJwksClient();
  client.getSigningKey(header.kid, (err, key) => {
    if (err) {
      return callback(err);
    }
    const signingKey = key.getPublicKey();
    return callback(null, signingKey);
  });
};

const verifyToken = (token) =>
  new Promise((resolve, reject) => {
    const issuer =
      config.jwtIssuer ||
      `https://cognito-idp.${config.awsRegion}.amazonaws.com/${config.cognitoUserPoolId}`;

    jwt.verify(
      token,
      getSigningKey,
      {
        algorithms: ['RS256'],
        issuer
      },
      (err, decoded) => {
        if (err) {
          return reject(err);
        }
        return resolve(decoded);
      }
    );
  });

const authMiddleware = async (req, _res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or malformed Bearer token');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedError('Empty authentication token');
    }

    const decoded = await verifyToken(token);
    const userId = decoded.sub;
    const dbUser = await userDao.findById(userId);
    const role = dbUser?.role || decoded['custom:role'] || 'PATIENT';

    req.user = {
      userId,
      email: dbUser?.email || decoded.email,
      fullName: dbUser?.fullName || decoded['custom:fullName'] || '',
      role,
      specialization: dbUser?.specialization || null
    };

    return next();
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return next(err);
    }
    return next(new UnauthorizedError('Invalid or expired authentication token'));
  }
};

const resetJwksClientForTest = () => {
  jwksClientInstance = null;
};

module.exports = {
  authMiddleware,
  verifyToken,
  getJwksClient,
  resetJwksClientForTest
};
