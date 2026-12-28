
/**
 * Tests authentication with the ANT61 API.
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const { getANT61Token } = require('../services/authService');

const AUTH_URL = 'https://auth-demo.beacon.ant61.com/v1/auth/jwt';

// Restore the original API key after each test
function restoreApiKey(t) {
  const originalApiKey = process.env.ANT61_API_KEY;

  t.after(() => {
    if (originalApiKey === undefined) {
      delete process.env.ANT61_API_KEY;
    } else {
      process.env.ANT61_API_KEY = originalApiKey;
    }
  });
}

test('successfully retrieves a JWT token', async (t) => {
  restoreApiKey(t);
  process.env.ANT61_API_KEY = 'test-api-key';

  const fetchMock = t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({
      token: 'test-jwt-token',
      expiresAt: '2099-01-01T00:00:00.000Z',
    }),
  }));

  const token = await getANT61Token();

  assert.equal(token, 'test-jwt-token');
  assert.equal(fetchMock.mock.callCount(), 1);

  const [url, options] = fetchMock.mock.calls[0].arguments;

  assert.equal(url, AUTH_URL);
  assert.equal(options.method, 'GET');
  assert.equal(options.headers['x-api-key'], 'test-api-key');
  assert.equal(options.headers.Accept, 'application/json');
});

test('throws an error when the API key is missing', async (t) => {
  restoreApiKey(t);
  delete process.env.ANT61_API_KEY;

  const fetchMock = t.mock.method(globalThis, 'fetch');

  await assert.rejects(
    getANT61Token(),
    {
      message: 'ANT61_API_KEY is missing from the root .env file.',
    }
  );

  assert.equal(fetchMock.mock.callCount(), 0);
});

test('throws an error when authentication returns an HTTP error', async (t) => {
  restoreApiKey(t);
  process.env.ANT61_API_KEY = 'test-api-key';

  t.mock.method(globalThis, 'fetch', async () => ({
    ok: false,
    status: 401,
  }));

  await assert.rejects(
    getANT61Token(),
    {
      message: 'Authentication failed: HTTP 401',
    }
  );
});

test('throws an error when the authentication service cannot be reached', async (t) => {
  restoreApiKey(t);
  process.env.ANT61_API_KEY = 'test-api-key';

  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('Network error');
  });

  await assert.rejects(
    getANT61Token(),
    {
      message: 'Unable to connect to the ANT61 authentication service.',
    }
  );
});

test('throws an error when the authentication response contains invalid JSON', async (t) => {
  restoreApiKey(t);
  process.env.ANT61_API_KEY = 'test-api-key';

  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => {
      throw new Error('Invalid JSON');
    },
  }));

  await assert.rejects(
    getANT61Token(),
    {
      message: 'ANT61 returned an invalid authentication response.',
    }
  );
});

test('throws an error when the response does not contain a token', async (t) => {
  restoreApiKey(t);
  process.env.ANT61_API_KEY = 'test-api-key';

  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({
      expiresAt: '2099-01-01T00:00:00.000Z',
    }),
  }));

  await assert.rejects(
    getANT61Token(),
    {
      message: 'ANT61 did not return a valid JWT.',
    }
  );
});

test('throws an error when the returned token is empty', async (t) => {
  restoreApiKey(t);
  process.env.ANT61_API_KEY = 'test-api-key';

  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({
      token: '   ',
    }),
  }));

  await assert.rejects(
    getANT61Token(),
    {
      message: 'ANT61 did not return a valid JWT.',
    }
  );
});

test('throws an error when the returned token is not a string', async (t) => {
  restoreApiKey(t);
  process.env.ANT61_API_KEY = 'test-api-key';

  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({
      token: 12345,
    }),
  }));

  await assert.rejects(
    getANT61Token(),
    {
      message: 'ANT61 did not return a valid JWT.',
    }
  );
});
