const assert = require('node:assert/strict');
const { afterEach, test } = require('node:test');
const { Logger } = require('@nestjs/common');
const { ConfigService } = require('@nestjs/config');
const { firstValueFrom, of } = require('rxjs');
const { CatalogCacheInterceptor } = require('../dist/src/common/catalog-cache.interceptor');
const { RedisRestCacheService } = require('../dist/src/common/redis-rest-cache.service');

const originalFetch = global.fetch;
const originalDateNow = Date.now;
const originalWarn = Logger.prototype.warn;
const testToken = 'phase5-test-token-do-not-log';
function makeCache() {
  return new RedisRestCacheService(new ConfigService({
    UPSTASH_REDIS_REST_URL: 'https://redis.test.invalid',
    UPSTASH_REDIS_REST_TOKEN: testToken,
  }));
}

function response(result) {
  return { ok: true, json: async () => ({ result }) };
}

afterEach(() => {
  global.fetch = originalFetch;
  Date.now = originalDateNow;
  Logger.prototype.warn = originalWarn;
});

test('Redis command tolerates a cold response longer than 500 ms', async () => {
  const cache = makeCache();
  global.fetch = async (_url, options) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(response('PONG')), 600);
    options.signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(options.signal.reason);
    }, { once: true });
  });

  assert.equal(await cache.ping(), true);
});

test('Redis rate-limit command tolerates a cold response longer than 500 ms', async () => {
  const cache = makeCache();
  global.fetch = async (_url, options) => new Promise((resolve, reject) => {
    const command = JSON.parse(options.body);
    assert.equal(command[0], 'EVAL');
    const timer = setTimeout(() => resolve(response(1)), 600);
    options.signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(options.signal.reason);
    }, { once: true });
  });

  assert.equal(await cache.incrementRateLimit('agri-one:test:rate-limit', 60), 1);
});

test('Redis failure opens the 30-second circuit and recovery resumes commands', async () => {
  const cache = makeCache();
  let now = 1_000;
  let calls = 0;
  const loggedWarnings = [];
  Date.now = () => now;
  Logger.prototype.warn = function (message) { loggedWarnings.push(String(message)); };
  global.fetch = async () => {
    calls += 1;
    if (calls === 1) throw new Error('simulated Redis outage');
    return response(JSON.stringify({ recovered: true }));
  };

  assert.equal(await cache.get('agri-one:diagnostic:test'), null);
  await cache.set('agri-one:diagnostic:test', { skipped: true }, 10);
  assert.equal(calls, 1, 'commands are skipped while the circuit is open');

  now += 30_001;
  assert.deepEqual(await cache.get('agri-one:diagnostic:test'), { recovered: true });
  assert.equal(calls, 2, 'Redis is retried after the circuit window');
  await cache.set('agri-one:diagnostic:test', { recovered: true }, 10);
  assert.equal(calls, 3, 'writes resume after Redis recovers');
  assert.equal(loggedWarnings.length, 1);
  assert.equal(loggedWarnings.some((entry) => entry.includes(testToken)), false, 'warnings do not contain credentials');
});

test('catalog interceptor returns cache MISS then HIT for the same product query', async () => {
  const cache = makeCache();
  const store = new Map();
  global.fetch = async (_url, options) => {
    const [command, key, value, , ttl] = JSON.parse(options.body);
    if (command === 'GET') return response(store.get(key) ?? null);
    if (command === 'SET') {
      store.set(key, value);
      assert.equal(ttl, 300, 'product list keeps its existing 5-minute TTL');
      return response('OK');
    }
    throw new Error('unexpected command in cache test');
  };

  const headers = {};
  const request = {
    method: 'GET',
    route: { path: '/products' },
    baseUrl: '/api/v1/catalog',
    path: '/api/v1/catalog/products',
    originalUrl: '/api/v1/catalog/products',
    query: {},
  };
  const context = {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => ({ setHeader: (name, value) => { headers[name] = value; } }),
    }),
  };
  let handlerCalls = 0;
  const next = { handle: () => { handlerCalls += 1; return of({ data: [{ id: 'test-product' }] }); } };

  const first = await firstValueFrom(new CatalogCacheInterceptor(cache).intercept(context, next));
  assert.equal(headers['X-Agri-Cache'], 'MISS');
  assert.deepEqual(first, { data: [{ id: 'test-product' }] });

  const second = await firstValueFrom(new CatalogCacheInterceptor(cache).intercept(context, next));
  assert.equal(headers['X-Agri-Cache'], 'HIT');
  assert.deepEqual(second, first);
  assert.equal(handlerCalls, 1, 'the handler only runs on cache miss');
});

test('catalog invalidation removes all hashed product, detail, category, and brand keys', async () => {
  const cache = makeCache();
  const store = new Map();
  global.fetch = async (_url, options) => {
    const [command, keyOrCursor, value, , ttl] = JSON.parse(options.body);
    if (command === 'SET') {
      store.set(keyOrCursor, value);
      assert.equal(ttl, 90);
      return response('OK');
    }
    if (command === 'SCAN') {
      const pattern = JSON.parse(options.body)[3];
      const prefix = pattern.endsWith('*') ? pattern.slice(0, -1) : pattern;
      return response(['0', [...store.keys()].filter((key) => key.startsWith(prefix))]);
    }
    if (command === 'DEL') {
      let deleted = 0;
      for (const key of JSON.parse(options.body).slice(1)) deleted += Number(store.delete(key));
      return response(deleted);
    }
    if (command === 'GET') return response(store.get(keyOrCursor) ?? null);
    throw new Error('unexpected command in invalidation test');
  };

  const keys = [
    'agri-one:v1:catalog:products:test-hash',
    'agri-one:v1:catalog:product:test-hash',
    'agri-one:v1:catalog:categories:test-hash',
    'agri-one:v1:catalog:brands:test-hash',
  ];
  for (const key of keys) await cache.set(key, { cached: true }, 90);

  await cache.invalidateCatalog();

  for (const key of keys) assert.equal(await cache.get(key), null, `${key} should be invalidated`);
});
