
/**
 * Tests Beacon services, controllers and routes.
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const express = require('express');

const beaconService = require('../services/beaconService');
const beaconController = require('../controllers/beaconController');
const beaconRoutes = require('../routes/beaconRoutes');

const AUTH_URL = 'https://auth-demo.beacon.ant61.com/v1/auth/jwt';
const GRAPHQL_URL = 'https://api-demo.beacon.ant61.com/v1/graphql';

const TEST_BEACON_UID = '123e4567-e89b-42d3-a456-426614174000';

const TEST_BEACON = {
  uid: TEST_BEACON_UID,
  alias: 'Test Beacon',
  beacon_type: 'EM',
  status: 'activated',
  hardware_id: 'TEST-HARDWARE',
  imei: '123456789012345',
  satellite_uid: null,
  send_mode: 'IRIDIUM',
};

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

// Mock authentication and GraphQL responses
function mockANT61Responses(t, graphQLResponse) {
  restoreApiKey(t);
  process.env.ANT61_API_KEY = 'test-api-key';

  return t.mock.method(globalThis, 'fetch', async (url) => {
    if (url === AUTH_URL) {
      return {
        ok: true,
        json: async () => ({
          token: 'test-jwt-token',
        }),
      };
    }

    if (url === GRAPHQL_URL) {
      return {
        ok: true,
        json: async () => graphQLResponse,
      };
    }

    throw new Error(`Unexpected request URL: ${url}`);
  });
}

// Create a mock Express response
function createMockResponse() {
  return {
    statusCode: null,
    responseData: null,

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(data) {
      this.responseData = data;
      return this;
    },
  };
}

// =====================================================
// BEACON SERVICE TESTS
// =====================================================

test('Beacon service: successfully retrieves all Beacons', async (t) => {
  const beacons = [TEST_BEACON];

  const fetchMock = mockANT61Responses(t, {
    data: {
      beacon: beacons,
    },
  });

  const result = await beaconService.getBeacons();

  assert.deepEqual(result, beacons);
  assert.equal(fetchMock.mock.callCount(), 2);

  const [, options] = fetchMock.mock.calls[1].arguments;
  const requestBody = JSON.parse(options.body);

  assert.match(requestBody.query, /query GetBeacons/);
  assert.match(requestBody.query, /hardware_id/);
  assert.match(requestBody.query, /satellite_uid/);
  assert.match(requestBody.query, /send_mode/);
  assert.match(requestBody.query, /team_uid/);
});

test('Beacon service: returns an empty array when no Beacons are found', async (t) => {
  mockANT61Responses(t, {
    data: {
      beacon: null,
    },
  });

  const result = await beaconService.getBeacons();

  assert.deepEqual(result, []);
});

test('Beacon service: successfully retrieves a Beacon by UID', async (t) => {
  const fetchMock = mockANT61Responses(t, {
    data: {
      beacon: [TEST_BEACON],
    },
  });

  const result = await beaconService.getBeaconByUid(TEST_BEACON_UID);

  assert.deepEqual(result, TEST_BEACON);
  assert.equal(fetchMock.mock.callCount(), 2);

  const [, options] = fetchMock.mock.calls[1].arguments;
  const requestBody = JSON.parse(options.body);

  assert.match(requestBody.query, /query GetBeaconByUid/);
  assert.match(requestBody.query, /beaconUid: uuid!/);

  assert.deepEqual(requestBody.variables, {
    beaconUid: TEST_BEACON_UID,
  });
});

test('Beacon service: returns null when the requested Beacon does not exist', async (t) => {
  mockANT61Responses(t, {
    data: {
      beacon: [],
    },
  });

  const result = await beaconService.getBeaconByUid(TEST_BEACON_UID);

  assert.equal(result, null);
});

test('Beacon service: propagates authentication errors', async (t) => {
  restoreApiKey(t);
  process.env.ANT61_API_KEY = 'test-api-key';

  t.mock.method(globalThis, 'fetch', async () => ({
    ok: false,
    status: 401,
  }));

  await assert.rejects(
    beaconService.getBeacons(),
    {
      message: 'Authentication failed: HTTP 401',
    }
  );
});

test('Beacon service: propagates GraphQL errors', async (t) => {
  mockANT61Responses(t, {
    errors: [
      {
        message: 'Unable to retrieve Beacons',
      },
    ],
  });

  await assert.rejects(
    beaconService.getBeacons(),
    (error) => {
      assert.match(error.message, /GraphQL request failed/);
      assert.match(error.message, /Unable to retrieve Beacons/);
      return true;
    }
  );
});

// =====================================================
// BEACON CONTROLLER TESTS
// =====================================================

test('Beacon controller: returns all Beacons with HTTP 200', async (t) => {
  const beacons = [TEST_BEACON];

  t.mock.method(beaconService, 'getBeacons', async () => beacons);

  const req = {};
  const res = createMockResponse();

  await beaconController.getAllBeacons(req, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.responseData, beacons);
});

test('Beacon controller: returns HTTP 500 when retrieving Beacons fails', async (t) => {
  t.mock.method(beaconService, 'getBeacons', async () => {
    throw new Error('Database error');
  });

  t.mock.method(console, 'error', () => {});

  const req = {};
  const res = createMockResponse();

  await beaconController.getAllBeacons(req, res);

  assert.equal(res.statusCode, 500);
  assert.deepEqual(res.responseData, {
    message: 'Unable to retrieve Beacons.',
  });
});

test('Beacon controller: returns a Beacon with HTTP 200', async (t) => {
  const serviceMock = t.mock.method(
    beaconService,
    'getBeaconByUid',
    async () => TEST_BEACON
  );

  const req = {
    params: {
      beaconUid: TEST_BEACON_UID,
    },
  };

  const res = createMockResponse();

  await beaconController.getBeaconByUid(req, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.responseData, TEST_BEACON);

  assert.equal(serviceMock.mock.callCount(), 1);
  assert.equal(
    serviceMock.mock.calls[0].arguments[0],
    TEST_BEACON_UID
  );
});

test('Beacon controller: rejects an invalid Beacon UUID', async (t) => {
  const serviceMock = t.mock.method(beaconService, 'getBeaconByUid');

  const req = {
    params: {
      beaconUid: 'invalid-uuid',
    },
  };

  const res = createMockResponse();

  await beaconController.getBeaconByUid(req, res);

  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.responseData, {
    message: 'A valid Beacon UID is required.',
  });

  assert.equal(serviceMock.mock.callCount(), 0);
});

test('Beacon controller: returns HTTP 404 when a Beacon is not found', async (t) => {
  t.mock.method(beaconService, 'getBeaconByUid', async () => null);

  const req = {
    params: {
      beaconUid: TEST_BEACON_UID,
    },
  };

  const res = createMockResponse();

  await beaconController.getBeaconByUid(req, res);

  assert.equal(res.statusCode, 404);
  assert.deepEqual(res.responseData, {
    message: 'No Beacon was found with the provided UID.',
    beaconUid: TEST_BEACON_UID,
  });
});

test('Beacon controller: returns HTTP 500 when retrieving one Beacon fails', async (t) => {
  t.mock.method(beaconService, 'getBeaconByUid', async () => {
    throw new Error('GraphQL error');
  });

  t.mock.method(console, 'error', () => {});

  const req = {
    params: {
      beaconUid: TEST_BEACON_UID,
    },
  };

  const res = createMockResponse();

  await beaconController.getBeaconByUid(req, res);

  assert.equal(res.statusCode, 500);
  assert.deepEqual(res.responseData, {
    message: 'Unable to retrieve Beacon.',
  });
});

// =====================================================
// BEACON ROUTE TESTS
// =====================================================

test('Beacon routes: registers the GET all Beacons endpoint', () => {
  const route = beaconRoutes.stack.find(
    (layer) => layer.route?.path === '/'
  );

  assert.ok(route);
  assert.equal(route.route.methods.get, true);
});

test('Beacon routes: registers the GET Beacon by UID endpoint', () => {
  const route = beaconRoutes.stack.find(
    (layer) => layer.route?.path === '/:beaconUid'
  );

  assert.ok(route);
  assert.equal(route.route.methods.get, true);
});
