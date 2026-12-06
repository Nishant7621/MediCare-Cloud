const express = require('express');
const request = require('supertest');
const app = require('../../backend/src/app');
const { handler } = require('../../backend/src/handlers/apiHandler');

describe('Health Check API & Lambda Handler', () => {
  test('GET /health returns 200 and service metadata', async () => {
    const res = await request(app).get('/health');

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('status', 'ok');
    expect(res.body).toHaveProperty('service', 'medicare-cloud-api');
    expect(res.body).toHaveProperty('timestamp');
  });

  test('GET /api/v1/health returns 200', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  test('Unknown route returns 404 JSON response', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');

    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({
      success: false,
      message: 'Route not found'
    });
  });

  test('Serverless Lambda apiHandler handles API Gateway HTTP event', async () => {
    const event = {
      version: '2.0',
      routeKey: 'GET /health',
      rawPath: '/health',
      rawQueryString: '',
      headers: { host: 'localhost' },
      requestContext: {
        http: {
          method: 'GET',
          path: '/health',
          sourceIp: '127.0.0.1'
        }
      },
      isBase64Encoded: false
    };

    const result = await handler(event, {});
    expect(result.statusCode).toBe(200);
    const parsed = JSON.parse(result.body);
    expect(parsed.status).toBe('ok');
  });

  test('Serverless Lambda apiHandler strips named API Gateway stage prefix (/prod)', async () => {
    const stagedEvent = {
      version: '2.0',
      routeKey: 'ANY /{proxy+}',
      rawPath: '/prod/api/v1/health',
      rawQueryString: '',
      headers: { host: 'lphms0hr9j.execute-api.ap-southeast-2.amazonaws.com' },
      requestContext: {
        stage: 'prod',
        http: {
          method: 'GET',
          path: '/prod/api/v1/health',
          sourceIp: '127.0.0.1'
        }
      },
      isBase64Encoded: false
    };

    const result = await handler(stagedEvent, {});
    expect(result.statusCode).toBe(200);
    expect(JSON.parse(result.body).status).toBe('ok');
  });

  test('Global error handler formats errors cleanly', async () => {
    const testApp = express();
    testApp.get('/boom-custom', (_req, _res, next) => {
      const err = new Error('Bad payload');
      err.statusCode = 400;
      next(err);
    });
    testApp.get('/boom-default', (_req, _res, next) => {
      next(new Error());
    });
    const errorLayer = app._router.stack[app._router.stack.length - 1];
    testApp.use(errorLayer.handle);

    const res400 = await request(testApp).get('/boom-custom');
    expect(res400.statusCode).toBe(400);
    expect(res400.body.message).toBe('Bad payload');

    const res500 = await request(testApp).get('/boom-default');
    expect(res500.statusCode).toBe(500);
    expect(res500.body.message).toBe('Internal server error');
  });
});
