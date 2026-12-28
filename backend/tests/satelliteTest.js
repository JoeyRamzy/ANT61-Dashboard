
/*
 * Tests for Satellite functionality.
 *
 * Covers:
 * - Satellite service (ANT61 GraphQL requests)
 * - Satellite controller (HTTP responses and validation)
 * - Satellite routes (Express route registration)
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');

const satelliteService = require('../services/satelliteService');
const satelliteController = require('../controllers/satelliteController');
const satelliteRoutes = require('../routes/satelliteRoutes');

// =========================================
// TEST DATA
// =========================================

const SATELLITE_UID = '123e4567-e89b-12d3-a456-426614174000';

const mockSatellite = {
  uid: SATELLITE_UID,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-02T00:00:00Z',
  name: 'Test Satellite',
  launch_date: '2025-06-15',
  launch_location: 'Cape Canaveral',
  launch_permit_date: '2025-01-01',
  satcat_id: '12345',
  status: 'active',
  team_uid: 'team-123',
  orbit_p_altitude: 400,
  orbit_p_anode: 90,
  orbit_p_apogee: 420,
  orbit_p_inclination: 51.6,
  orbit_p_missionDuration: 365,
  orbit_p_perigee: 380,
};

const TEST_TOKEN = 'test-jwt-token';
const TEST_API_KEY = 'test-api-key';

// =========================================
// HELPERS
// =========================================

// Create a mock fetch response.
function createFetchResponse(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  };
}

// Mock the two fetch requests made by the service:
// 1. Retrieve an authentication token.
// 2. Send the GraphQL request.
function mockANT61Requests(t, graphqlResponse) {
  const calls = [];

  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    calls.push({ url, options });

    if (String(url).includes('/v1/auth/jwt')) {
      return createFetchResponse({
        token: TEST_TOKEN,
        expiresAt: '2026-01-01T01:00:00Z',
      });
    }

    if (String(url).includes('/v1/graphql')) {
      return createFetchResponse(graphqlResponse);
    }

    throw new Error(`Unexpected fetch URL: ${url}`);
  });

  return calls;
}

// Create a mock Express response object.
function createMockResponse() {
  const res = {
    statusCode: null,
    responseBody: null,

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(data) {
      this.responseBody = data;
      return this;
    },
  };

  return res;
}

// =========================================
// SATELLITE SERVICE TESTS
// =========================================

test('Satellite Service - retrieves all Satellites', async (t) => {
  process.env.ANT61_API_KEY = TEST_API_KEY;

  const calls = mockANT61Requests(t, {
    data: {
      satellite: [mockSatellite],
    },
  });

  const result = await satelliteService.getSatellites();

  assert.deepEqual(result, [mockSatellite]);

  // Authentication and GraphQL requests should both occur.
  assert.equal(calls.length, 2);

  // Check the authentication request.
  assert.ok(
    String(calls[0].url).includes('/v1/auth/jwt')
  );

  // Check the GraphQL request.
  assert.ok(
    String(calls[1].url).includes('/v1/graphql')
  );

  const graphqlBody = JSON.parse(calls[1].options.body);

  assert.match(graphqlBody.query, /query GetSatellites/);

  // Check that the query requests the expected Satellite fields.
  const expectedFields = [
    'uid',
    'created_at',
    'updated_at',
    'name',
    'launch_date',
    'launch_location',
    'launch_permit_date',
    'satcat_id',
    'status',
    'team_uid',
    'orbit_p_altitude',
    'orbit_p_anode',
    'orbit_p_apogee',
    'orbit_p_inclination',
    'orbit_p_missionDuration',
    'orbit_p_perigee',
  ];

  for (const field of expectedFields) {
    assert.match(graphqlBody.query, new RegExp(`\\b${field}\\b`));
  }

  assert.equal(
    calls[1].options.headers.Authorization,
    `Bearer ${TEST_TOKEN}`
  );
});

test('Satellite Service - returns an empty array when no Satellites are returned', async (t) => {
  process.env.ANT61_API_KEY = TEST_API_KEY;

  mockANT61Requests(t, {
    data: {
      satellite: null,
    },
  });

  const result = await satelliteService.getSatellites();

  assert.deepEqual(result, []);
});

test('Satellite Service - retrieves a Satellite by UID', async (t) => {
  process.env.ANT61_API_KEY = TEST_API_KEY;

  const calls = mockANT61Requests(t, {
    data: {
      satellite: [mockSatellite],
    },
  });

  const result = await satelliteService.getSatelliteByUid(SATELLITE_UID);

  assert.deepEqual(result, mockSatellite);

  assert.equal(calls.length, 2);

  const graphqlBody = JSON.parse(calls[1].options.body);

  assert.match(graphqlBody.query, /query GetSatelliteByUid/);

  assert.deepEqual(graphqlBody.variables, {
    satelliteUid: SATELLITE_UID,
  });

  assert.match(graphqlBody.query, /uid/);
  assert.match(graphqlBody.query, /_eq/);
});

test('Satellite Service - returns null when a Satellite UID is not found', async (t) => {
  process.env.ANT61_API_KEY = TEST_API_KEY;

  mockANT61Requests(t, {
    data: {
      satellite: [],
    },
  });

  const result = await satelliteService.getSatelliteByUid(SATELLITE_UID);

  assert.equal(result, null);
});

test('Satellite Service - propagates authentication errors', async (t) => {
  process.env.ANT61_API_KEY = TEST_API_KEY;

  t.mock.method(globalThis, 'fetch', async () => {
    return createFetchResponse(
      { message: 'Authentication failed' },
      401
    );
  });

  await assert.rejects(
    satelliteService.getSatellites(),
    /401/
  );
});

test('Satellite Service - propagates GraphQL errors', async (t) => {
  process.env.ANT61_API_KEY = TEST_API_KEY;

  mockANT61Requests(t, {
    errors: [
      {
        message: 'GraphQL request failed',
      },
    ],
  });

  await assert.rejects(
    satelliteService.getSatellites(),
    /GraphQL request failed/
  );
});

// =========================================
// SATELLITE CONTROLLER TESTS
// =========================================

test('Satellite Controller - returns all Satellites with HTTP 200', async (t) => {
  const expectedSatellites = [mockSatellite];

  t.mock.method(
    satelliteService,
    'getSatellites',
    async () => expectedSatellites
  );

  const req = {};
  const res = createMockResponse();

  await satelliteController.getAllSatellites(req, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.responseBody, expectedSatellites);
});

test('Satellite Controller - returns HTTP 500 when retrieving all Satellites fails', async (t) => {
  t.mock.method(
    satelliteService,
    'getSatellites',
    async () => {
      throw new Error('Service unavailable');
    }
  );

  // Suppress expected console output during this test.
  t.mock.method(console, 'error', () => {});

  const req = {};
  const res = createMockResponse();

  await satelliteController.getAllSatellites(req, res);

  assert.equal(res.statusCode, 500);

  assert.deepEqual(res.responseBody, {
    message: 'Unable to retrieve Satellites.',
  });
});

test('Satellite Controller - returns a Satellite with HTTP 200', async (t) => {
  t.mock.method(
    satelliteService,
    'getSatelliteByUid',
    async () => mockSatellite
  );

  const req = {
    params: {
      satelliteUid: SATELLITE_UID,
    },
  };

  const res = createMockResponse();

  await satelliteController.getSatelliteByUid(req, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.responseBody, mockSatellite);
});

test('Satellite Controller - rejects an invalid UUID with HTTP 400', async (t) => {
  let serviceCalled = false;

  t.mock.method(
    satelliteService,
    'getSatelliteByUid',
    async () => {
      serviceCalled = true;
      return mockSatellite;
    }
  );

  const req = {
    params: {
      satelliteUid: 'invalid-uid',
    },
  };

  const res = createMockResponse();

  await satelliteController.getSatelliteByUid(req, res);

  assert.equal(res.statusCode, 400);

  assert.deepEqual(res.responseBody, {
    message: 'A valid Satellite UID is required.',
  });

  // The service should not be called for an invalid UUID.
  assert.equal(serviceCalled, false);
});

test('Satellite Controller - returns HTTP 404 when a Satellite is not found', async (t) => {
  t.mock.method(
    satelliteService,
    'getSatelliteByUid',
    async () => null
  );

  const req = {
    params: {
      satelliteUid: SATELLITE_UID,
    },
  };

  const res = createMockResponse();

  await satelliteController.getSatelliteByUid(req, res);

  assert.equal(res.statusCode, 404);

  assert.deepEqual(res.responseBody, {
    message: 'No Satellite was found with the provided UID.',
    satelliteUid: SATELLITE_UID,
  });
});

test('Satellite Controller - returns HTTP 500 when retrieving a Satellite fails', async (t) => {
  t.mock.method(
    satelliteService,
    'getSatelliteByUid',
    async () => {
      throw new Error('Service unavailable');
    }
  );

  t.mock.method(console, 'error', () => {});

  const req = {
    params: {
      satelliteUid: SATELLITE_UID,
    },
  };

  const res = createMockResponse();

  await satelliteController.getSatelliteByUid(req, res);

  assert.equal(res.statusCode, 500);

  assert.deepEqual(res.responseBody, {
    message: 'Unable to retrieve Satellite.',
  });
});

// =========================================
// SATELLITE ROUTE TESTS
// =========================================

test('Satellite Routes - registers GET /', () => {
  const routes = satelliteRoutes.stack
    .filter((layer) => layer.route)
    .map((layer) => ({
      path: layer.route.path,
      methods: layer.route.methods,
    }));

  assert.ok(
    routes.some(
      (route) => route.path === '/' && route.methods.get
    )
  );
});

test('Satellite Routes - registers GET /:satelliteUid', () => {
  const routes = satelliteRoutes.stack
    .filter((layer) => layer.route)
    .map((layer) => ({
      path: layer.route.path,
      methods: layer.route.methods,
    }));

  assert.ok(
    routes.some(
      (route) =>
        route.path === '/:satelliteUid' && route.methods.get
    )
  );
});
