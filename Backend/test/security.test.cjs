const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ConfigService } = require('@nestjs/config');
const express = require('express');
const helmet = require('helmet');
const { ApiRateLimitService } = require('../dist/src/common/api-rate-limit.service');

test('API limiter rejects requests after the shared Redis window is exhausted', async () => {
  const counts = new Map();
  const redis = {
    async incrementRateLimit(key) {
      const next = (counts.get(key) ?? 0) + 1;
      counts.set(key, next);
      return next;
    },
  };
  const limiter = new ApiRateLimitService(redis, new ConfigService({
    API_RATE_LIMIT_MAX: '2',
    API_RATE_LIMIT_WINDOW_SECONDS: '60',
    RATE_LIMIT_HASH_SECRET: 'test-only-rate-limit-secret',
  }));

  assert.equal((await limiter.check('192.0.2.10', 120_000)).allowed, true);
  assert.equal((await limiter.check('192.0.2.10', 120_001)).remaining, 0);
  const blocked = await limiter.check('192.0.2.10', 120_002);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds, 60);
  assert.equal((await limiter.check('192.0.2.11', 120_002)).allowed, true);
  assert.equal([...counts.keys()].some((key) => key.includes('192.0.2.10')), false);
});

test('API limiter uses a bounded local fallback when Redis is unavailable', async () => {
  const limiter = new ApiRateLimitService({ incrementRateLimit: async () => null }, new ConfigService({
    API_RATE_LIMIT_MAX: '1',
    API_RATE_LIMIT_WINDOW_SECONDS: '60',
    RATE_LIMIT_HASH_SECRET: 'test-only-rate-limit-secret',
  }));

  assert.equal((await limiter.check('192.0.2.20', 120_000)).allowed, true);
  assert.equal((await limiter.check('192.0.2.20', 120_001)).allowed, false);
  assert.equal((await limiter.check('192.0.2.20', 180_000)).allowed, true);
});

test('security headers are applied without a restrictive CSP breaking the website', async (context) => {
  const app = express();
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
  app.get('/health', (_request, response) => response.json({ status: 'ok' }));
  const server = app.listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await new Promise((resolve) => server.once('listening', resolve));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/health`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(response.headers.get('content-security-policy'), null);
});
