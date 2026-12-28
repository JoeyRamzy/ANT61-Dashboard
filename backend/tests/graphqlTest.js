
/**
 * Tests HTTP GraphQL requests and WebSocket subscription configuration.
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  sendGraphQLRequest,
} = require('../services/graphqlService');

const GRAPHQL_URL = 'https://api-demo.beacon.ant61.com/v1/graphql';

test('successfully sends a GraphQL request', async (t) => {
  const responseData = {
    beacon: [
      {
        uid: 'test-beacon-uid',
        alias: 'Test Beacon',
      },
    ],
  };

  const fetchMock = t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({
      data: responseData,
    }),
  }));

  const result = await sendGraphQLRequest(
    'test-jwt-token',
    'query GetBeacons { beacon { uid alias } }',
    { limit: 5 }
  );

  assert.deepEqual(result, responseData);
  assert.equal(fetchMock.mock.callCount(), 1);

  const [url, options] = fetchMock.mock.calls[0].arguments;

  assert.equal(url, GRAPHQL_URL);
  assert.equal(options.method, 'POST');
  assert.equal(options.headers.Authorization, 'Bearer test-jwt-token');
  assert.equal(options.headers['Content-Type'], 'application/json');

  assert.deepEqual(JSON.parse(options.body), {
    query: 'query GetBeacons { beacon { uid alias } }',
    variables: { limit: 5 },
  });
});

test('successfully sends a GraphQL request without variables', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({
      data: {
        beacon: [],
      },
    }),
  }));

  const result = await sendGraphQLRequest(
    'test-jwt-token',
    'query GetBeacons { beacon { uid } }'
  );

  assert.deepEqual(result, { beacon: [] });

  const [, options] = fetchMock.mock.calls[0].arguments;

  assert.deepEqual(JSON.parse(options.body), {
    query: 'query GetBeacons { beacon { uid } }',
    variables: {},
  });
});

test('throws an error when the JWT is missing', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch');

  await assert.rejects(
    sendGraphQLRequest(
      '',
      'query GetBeacons { beacon { uid } }'
    ),
    {
      message: 'A valid JWT is required for GraphQL requests.',
    }
  );

  assert.equal(fetchMock.mock.callCount(), 0);
});

test('throws an error when the JWT is not a string', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch');

  await assert.rejects(
    sendGraphQLRequest(
      null,
      'query GetBeacons { beacon { uid } }'
    ),
    {
      message: 'A valid JWT is required for GraphQL requests.',
    }
  );

  assert.equal(fetchMock.mock.callCount(), 0);
});

test('throws an error when the GraphQL query is missing', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch');

  await assert.rejects(
    sendGraphQLRequest('test-jwt-token', ''),
    {
      message: 'A valid GraphQL query is required.',
    }
  );

  assert.equal(fetchMock.mock.callCount(), 0);
});

test('throws an error when the GraphQL query is not a string', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch');

  await assert.rejects(
    sendGraphQLRequest('test-jwt-token', null),
    {
      message: 'A valid GraphQL query is required.',
    }
  );

  assert.equal(fetchMock.mock.callCount(), 0);
});

test('throws an error when the GraphQL API cannot be reached', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('Network error');
  });

  await assert.rejects(
    sendGraphQLRequest(
      'test-jwt-token',
      'query GetBeacons { beacon { uid } }'
    ),
    {
      message: 'Unable to connect to the ANT61 GraphQL service.',
    }
  );
});

test('throws an error when the response contains invalid JSON', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => {
      throw new Error('Invalid JSON');
    },
  }));

  await assert.rejects(
    sendGraphQLRequest(
      'test-jwt-token',
      'query GetBeacons { beacon { uid } }'
    ),
    {
      message: 'ANT61 returned an invalid GraphQL response.',
    }
  );
});

test('throws an error when the GraphQL API returns an HTTP error', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: false,
    status: 500,
    json: async () => ({
      errors: [{ message: 'Internal server error' }],
    }),
  }));

  await assert.rejects(
    sendGraphQLRequest(
      'test-jwt-token',
      'query GetBeacons { beacon { uid } }'
    ),
    (error) => {
      assert.match(error.message, /GraphQL request failed/);
      assert.match(error.message, /Internal server error/);
      return true;
    }
  );
});

test('throws an error when GraphQL returns errors', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({
      data: null,
      errors: [
        { message: 'Invalid query field' },
      ],
    }),
  }));

  await assert.rejects(
    sendGraphQLRequest(
      'test-jwt-token',
      'query GetBeacons { invalidField }'
    ),
    (error) => {
      assert.match(error.message, /GraphQL request failed/);
      assert.match(error.message, /Invalid query field/);
      return true;
    }
  );
});

test('throws an error when the response does not contain a data property', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({
      result: {},
    }),
  }));

  await assert.rejects(
    sendGraphQLRequest(
      'test-jwt-token',
      'query GetBeacons { beacon { uid } }'
    ),
    {
      message: 'ANT61 returned an invalid GraphQL response structure.',
    }
  );
});
