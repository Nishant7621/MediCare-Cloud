const rateLimit = require('express-rate-limit');
const config = require('../config/env');
const { BadRequestError } = require('../utils/errors');

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const SQL_INJECTION_PATTERNS = [
  /(\bunion\b\s+\bselect\b)/i,
  /(;\s*(drop|delete|alter|truncate)\s+(table|database))/i,
  /('\s*or\s*'?\d+'?\s*=\s*'?\d+)/i,
  /(--\s*$|\/\*.*\*\/)/i
];

const stripHtmlAndXss = (value) => {
  return value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .trim();
};

const sanitizeValue = (input, keyName = '') => {
  if (typeof input === 'string') {
    for (const pattern of SQL_INJECTION_PATTERNS) {
      if (pattern.test(input)) {
        throw new BadRequestError(`Unsafe input pattern detected in ${keyName || 'request'}`);
      }
    }
    return stripHtmlAndXss(input);
  }

  if (Array.isArray(input)) {
    return input.map((item, idx) => sanitizeValue(item, `${keyName}[${idx}]`));
  }

  if (input && typeof input === 'object') {
    const clean = {};
    for (const [key, val] of Object.entries(input)) {
      if (UNSAFE_KEYS.has(key) || key.startsWith('$')) {
        throw new BadRequestError(`Disallowed parameter key: ${key}`);
      }
      clean[key] = sanitizeValue(val, key);
    }
    return clean;
  }

  return input;
};

const sanitizeAndGuardInput = (req, _res, next) => {
  if (req.originalUrl && req.originalUrl.startsWith('/api/v1/payments/webhook')) {
    return next();
  }

  try {
    if (req.body && typeof req.body === 'object') {
      req.body = sanitizeValue(req.body, 'body');
    }
    if (req.query && typeof req.query === 'object') {
      req.query = sanitizeValue(req.query, 'query');
    }
    return next();
  } catch (err) {
    return next(err);
  }
};

const shouldSkipRateLimit = () =>
  process.env.NODE_ENV === 'test' && process.env.ENABLE_TEST_RATE_LIMIT !== 'true';

const createRateLimiter = ({
  windowMs = config.rateLimitWindowMs,
  max = config.rateLimitMaxRequests,
  message = 'Too many requests, please try again later.'
} = {}) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: shouldSkipRateLimit,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        message
      });
    }
  });

const apiRateLimiter = createRateLimiter();
const authRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 20,
  message: 'Too many authentication attempts, please wait one minute.'
});

module.exports = {
  apiRateLimiter,
  authRateLimiter,
  createRateLimiter,
  sanitizeAndGuardInput,
  sanitizeValue
};
