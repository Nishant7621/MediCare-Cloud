const express = require('express');
const request = require('supertest');
const {
  createRateLimiter,
  sanitizeAndGuardInput,
  sanitizeValue
} = require('../../backend/src/middlewares/securityMiddleware');

describe('Security Middleware (Rate Limit, XSS Sanitization & Injection Guards)', () => {
  afterEach(() => {
    delete process.env.ENABLE_TEST_RATE_LIMIT;
  });

  test('sanitizeValue strips HTML/script tags and javascript: URIs recursively', () => {
    const clean = sanitizeValue({
      reason: '<script>alert(1)</script>Chest <b>pain</b> followup',
      notes: ['javascript:evil()', '<img onerror=alert(1) src=x>Normal note']
    });

    expect(clean.reason).toBe('Chest pain followup');
    expect(clean.notes[0]).toBe('evil()');
    expect(clean.notes[1]).toBe('Normal note');
  });

  test('sanitizeAndGuardInput blocks NoSQL $ operators, prototype pollution, and SQL injection', async () => {
    const testApp = express();
    testApp.use(express.json());
    testApp.use(sanitizeAndGuardInput);
    testApp.post('/echo', (req, res) => res.status(200).json({ ok: true, body: req.body }));
    testApp.use((err, _req, res, _next) =>
      res.status(err.statusCode || 500).json({ success: false, message: err.message })
    );

    const nosqlRes = await request(testApp)
      .post('/echo')
      .send({ filter: { $ne: '' } });
    expect(nosqlRes.statusCode).toBe(400);
    expect(nosqlRes.body.message).toContain('$ne');

    const sqliRes = await request(testApp)
      .post('/echo')
      .send({ search: "'; DROP TABLE users; --" });
    expect(sqliRes.statusCode).toBe(400);
    expect(sqliRes.body.message).toContain('Unsafe input pattern');

    const unionRes = await request(testApp)
      .post('/echo')
      .send({ search: '1 UNION SELECT password FROM accounts' });
    expect(unionRes.statusCode).toBe(400);

    const safeRes = await request(testApp)
      .post('/echo')
      .send({ reason: '<b>Annual</b> cardiac checkup' });
    expect(safeRes.statusCode).toBe(200);
    expect(safeRes.body.body.reason).toBe('Annual cardiac checkup');
  });

  test('createRateLimiter enforces 429 Too Many Requests when enabled', async () => {
    process.env.ENABLE_TEST_RATE_LIMIT = 'true';
    const limiterApp = express();
    limiterApp.use(createRateLimiter({ windowMs: 60000, max: 2 }));
    limiterApp.get('/ping', (_req, res) => res.status(200).json({ ok: true }));

    const r1 = await request(limiterApp).get('/ping');
    const r2 = await request(limiterApp).get('/ping');
    const r3 = await request(limiterApp).get('/ping');

    expect(r1.statusCode).toBe(200);
    expect(r2.statusCode).toBe(200);
    expect(r3.statusCode).toBe(429);
    expect(r3.body.success).toBe(false);
  });
});
