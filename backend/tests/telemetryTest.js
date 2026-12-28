
/*
 * Tests for Beacon Telemetry operations.
 *
 * Covers:
 * - Telemetry Service
 * - Telemetry Controller
 * - Telemetry Routes
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');

const graphqlService = require('../services/graphqlService');
const authService = require('../services/authService');
const telemetryService = require('../services/telemetryService');
const telemetryController = require('../controllers/telemetryController');
const telemetryRoutes = require('../routes/telemetryRoutes');

const VALID_BEACON_UID = '123e4567-e89b-12d3-a456-426614174000';

const SECOND_BEACON_UID = '223e4567-e89b-12d3-a456-426614174000';

const sampleTelemetry = {
  uid: '323e4567-e89b-12d3-a456-426614174000',
  created_at: '2026-12-28T10:00:00.000Z',
  updated_at: '2026-12-28T10:00:00.000Z',
  beacon_uid: VALID_BEACON_UID,
  battery_charging: false,
  battery_remaining: 85,
  firmware_version: '1.0.0',
  imu_acc_precision: 2,
  imu_acc_x: 0.1,
  imu_acc_y: 0.2,
  imu_acc_z: 0.3,
  imu_rot_precision: 2,
  imu_rot_x: 1.1,
  imu_rot_y: 1.2,
  imu_rot_z: 1.3,
  latency: 120,
  location_altitude: 400,
  location_latitude: -33.8688,
  location_longitude: 151.2093,
  location_precision: 5,
  location_timestamp: '2026-12-28T09:59:00.000Z',
  orientation_precision: 2,
  orientation_x: 0.5,
  orientation_y: 0.6,
  signal_quality: 8,
  temperature: 24.5,
  crc_verified: true,
};

const sampleTelemetryHistory = [
  sampleTelemetry,
  {
    ...sampleTelemetry,
    uid: '423e4567-e89b-12d3-a456-426614174000',
    created_at: '2026-12-28T09:00:00.000Z',
  },
];

const sampleBeacons = [
  {
    uid: VALID_BEACON_UID,
    alias: 'Beacon Alpha',
    status: 'activated',
    team_uid: 'team-001',
    satellite_uid: 'satellite-001',
  },
  {
    uid: SECOND_BEACON_UID,
    alias: 'Beacon Beta',
    status: 'activated',
    team_uid: 'team-002',
    satellite_uid: 'satellite-002',
  },
];

const sampleLocations = [
  {
    ...sampleBeacons[0],
    location: sampleTelemetry,
  },
  {
    ...sampleBeacons[1],
    location: null,
  },
];

// =========================================
// SERVICE TESTS
// =========================================

function loadTelemetryService(t, graphqlResponse) {
  t.mock.method(authService, 'getANT61Token', async () => 'test-jwt-token');

  t.mock.method(
    graphqlService,
    'sendGraphQLRequest',
    async (...args) => {
      if (typeof graphqlResponse === 'function') {
        return graphqlResponse(...args);
      }

      if (graphqlResponse instanceof Error) {
        throw graphqlResponse;
      }

      return graphqlResponse;
    }
  );

  const servicePath = require.resolve('../services/telemetryService');

  delete require.cache[servicePath];

  const service = require('../services/telemetryService');

  t.after(() => {
    delete require.cache[servicePath];
  });

  return service;
}

// -----------------------------------------
// Get Telemetry By Beacon
// -----------------------------------------

test('Telemetry Service - retrieves telemetry records for a Beacon', async (t) => {
  let receivedArgs;

  const service = loadTelemetryService(t, (...args) => {
    receivedArgs = args;

    return {
      beacon_telemetry_message: sampleTelemetryHistory,
    };
  });

  const result = await service.getTelemetryByBeacon(
    VALID_BEACON_UID,
    10
  );

  assert.deepEqual(result, sampleTelemetryHistory);

  assert.equal(receivedArgs[0], 'test-jwt-token');

  const query = receivedArgs[1];

  assert.match(query, /query GetBeaconTelemetry/);
  assert.match(query, /beacon_telemetry_message/);
  assert.match(query, /limit: \$limit/);
  assert.match(query, /order_by: \{ created_at: desc \}/);
  assert.match(query, /beacon_uid: \{ _eq: \$beaconUid \}/);

  assert.match(query, /battery_charging/);
  assert.match(query, /battery_remaining/);
  assert.match(query, /firmware_version/);
  assert.match(query, /imu_acc_x/);
  assert.match(query, /imu_acc_y/);
  assert.match(query, /imu_acc_z/);
  assert.match(query, /imu_rot_x/);
  assert.match(query, /imu_rot_y/);
  assert.match(query, /imu_rot_z/);
  assert.match(query, /latency/);
  assert.match(query, /location_latitude/);
  assert.match(query, /location_longitude/);
  assert.match(query, /signal_quality/);
  assert.match(query, /temperature/);
  assert.match(query, /crc_verified/);

  assert.deepEqual(receivedArgs[2], {
    beaconUid: VALID_BEACON_UID,
    limit: 10,
  });
});

test('Telemetry Service - uses a default limit of 5', async (t) => {
  let receivedArgs;

  const service = loadTelemetryService(t, (...args) => {
    receivedArgs = args;

    return {
      beacon_telemetry_message: sampleTelemetryHistory,
    };
  });

  await service.getTelemetryByBeacon(VALID_BEACON_UID);

  assert.deepEqual(receivedArgs[2], {
    beaconUid: VALID_BEACON_UID,
    limit: 5,
  });
});

test('Telemetry Service - returns an empty array when no telemetry records exist', async (t) => {
  const service = loadTelemetryService(t, {
    beacon_telemetry_message: null,
  });

  const result = await service.getTelemetryByBeacon(VALID_BEACON_UID);

  assert.deepEqual(result, []);
});

test('Telemetry Service - returns an empty array when telemetry data is missing', async (t) => {
  const service = loadTelemetryService(t, {});

  const result = await service.getTelemetryByBeacon(VALID_BEACON_UID);

  assert.deepEqual(result, []);
});

test('Telemetry Service - propagates authentication errors', async (t) => {
  t.mock.method(authService, 'getANT61Token', async () => {
    throw new Error('Authentication failed');
  });

  const servicePath = require.resolve('../services/telemetryService');

  delete require.cache[servicePath];

  const service = require('../services/telemetryService');

  t.after(() => {
    delete require.cache[servicePath];
  });

  await assert.rejects(
    service.getTelemetryByBeacon(VALID_BEACON_UID),
    /Authentication failed/
  );
});

test('Telemetry Service - propagates GraphQL errors', async (t) => {
  const service = loadTelemetryService(
    t,
    new Error('GraphQL request failed')
  );

  await assert.rejects(
    service.getTelemetryByBeacon(VALID_BEACON_UID),
    /GraphQL request failed/
  );
});

// -----------------------------------------
// Get All Beacon Locations
// -----------------------------------------

test('Telemetry Service - retrieves locations for all Beacons', async (t) => {
  const receivedCalls = [];

  const service = loadTelemetryService(t, (...args) => {
    receivedCalls.push(args);

    const query = args[1];

    if (query.includes('GetBeaconsForLocations')) {
      return {
        beacon: sampleBeacons,
      };
    }

    if (args[2]?.beaconUid === VALID_BEACON_UID) {
      return {
        beacon_telemetry_message: [
          {
            location_latitude: -33.8688,
            location_longitude: 151.2093,
          },
        ],
      };
    }

    if (args[2]?.beaconUid === SECOND_BEACON_UID) {
      return {
        beacon_telemetry_message: [
          {
            location_latitude: null,
            location_longitude: null,
          },
        ],
      };
    }

    throw new Error('Unexpected GraphQL request');
  });

  const result = await service.getAllBeaconLocations();

  assert.equal(result.length, 2);

  assert.deepEqual(result, [
    {
      ...sampleBeacons[0],
      location: {
        location_latitude: -33.8688,
        location_longitude: 151.2093,
      },
    },
    {
      ...sampleBeacons[1],
      location: null,
    },
  ]);

  assert.equal(receivedCalls.length, 3);

  assert.equal(receivedCalls[0][0], 'test-jwt-token');
  assert.match(receivedCalls[0][1], /query GetBeaconsForLocations/);

  const telemetryCalls = receivedCalls.slice(1);

  for (const call of telemetryCalls) {
    assert.equal(call[0], 'test-jwt-token');
    assert.deepEqual(call[2].limit, 10);
    assert.match(call[1], /query GetBeaconTelemetry/);
  }
});

test('Telemetry Service - returns an empty array when no Beacons exist', async (t) => {
  let requestCount = 0;

  const service = loadTelemetryService(t, () => {
    requestCount++;

    return {
      beacon: [],
    };
  });

  const result = await service.getAllBeaconLocations();

  assert.deepEqual(result, []);
  assert.equal(requestCount, 1);
});

test('Telemetry Service - selects the first valid location from the latest 10 records', async (t) => {
  const receivedCalls = [];

  const service = loadTelemetryService(t, (...args) => {
    receivedCalls.push(args);

    if (args[1].includes('GetBeaconsForLocations')) {
      return {
        beacon: [sampleBeacons[0]],
      };
    }

    return {
      beacon_telemetry_message: [
        {
          location_latitude: null,
          location_longitude: 151.2093,
        },
        {
          location_latitude: -33.8688,
          location_longitude: 151.2093,
        },
        {
          location_latitude: -34.0,
          location_longitude: 150.0,
        },
      ],
    };
  });

  const result = await service.getAllBeaconLocations();

  assert.deepEqual(result[0].location, {
    location_latitude: -33.8688,
    location_longitude: 151.2093,
  });

  assert.equal(receivedCalls[1][2].limit, 10);
});

test('Telemetry Service - returns null location when no valid coordinates exist', async (t) => {
  const service = loadTelemetryService(t, (...args) => {
    if (args[1].includes('GetBeaconsForLocations')) {
      return {
        beacon: [sampleBeacons[0]],
      };
    }

    return {
      beacon_telemetry_message: [
        {
          location_latitude: null,
          location_longitude: 151.2093,
        },
        {
          location_latitude: -33.8688,
          location_longitude: undefined,
        },
        {
          location_latitude: 'invalid',
          location_longitude: 'invalid',
        },
      ],
    };
  });

  const result = await service.getAllBeaconLocations();

  assert.equal(result[0].location, null);
});

test('Telemetry Service - propagates errors when retrieving all Beacon locations', async (t) => {
  const service = loadTelemetryService(
    t,
    new Error('GraphQL request failed')
  );

  await assert.rejects(
    service.getAllBeaconLocations(),
    /GraphQL request failed/
  );
});

// =========================================
// CONTROLLER TEST HELPERS
// =========================================

function createMockResponse() {
  const res = {};

  res.statusCode = null;
  res.body = null;

  res.status = function (statusCode) {
    this.statusCode = statusCode;
    return this;
  };

  res.json = function (body) {
    this.body = body;
    return this;
  };

  return res;
}

// =========================================
// CONTROLLER TESTS
// =========================================

// -----------------------------------------
// Get Latest Beacon Telemetry
// -----------------------------------------

test('Telemetry Controller - retrieves the latest telemetry record', async (t) => {
  let receivedArgs;

  t.mock.method(
    telemetryService,
    'getTelemetryByBeacon',
    async (...args) => {
      receivedArgs = args;

      return [sampleTelemetry];
    }
  );

  const req = {
    params: {
      beaconUid: VALID_BEACON_UID,
    },
  };

  const res = createMockResponse();

  await telemetryController.getLatestBeaconTelemetry(req, res);

  assert.deepEqual(receivedArgs, [VALID_BEACON_UID, 1]);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, sampleTelemetry);
});

test('Telemetry Controller - rejects an invalid Beacon UID when retrieving latest telemetry', async (t) => {
  const serviceMock = t.mock.method(
    telemetryService,
    'getTelemetryByBeacon',
    async () => [sampleTelemetry]
  );

  const req = {
    params: {
      beaconUid: 'invalid-uid',
    },
  };

  const res = createMockResponse();

  await telemetryController.getLatestBeaconTelemetry(req, res);

  assert.equal(res.statusCode, 400);

  assert.deepEqual(res.body, {
    message: 'A valid Beacon UID is required.',
  });

  assert.equal(serviceMock.mock.callCount(), 0);
});

test('Telemetry Controller - returns 404 when no latest telemetry exists', async (t) => {
  t.mock.method(
    telemetryService,
    'getTelemetryByBeacon',
    async () => []
  );

  const req = {
    params: {
      beaconUid: VALID_BEACON_UID,
    },
  };

  const res = createMockResponse();

  await telemetryController.getLatestBeaconTelemetry(req, res);

  assert.equal(res.statusCode, 404);

  assert.deepEqual(res.body, {
    message: 'No telemetry data was found for this Beacon.',
    beaconUid: VALID_BEACON_UID,
  });
});

test('Telemetry Controller - handles service errors when retrieving latest telemetry', async (t) => {
  t.mock.method(console, 'error', () => {});

  t.mock.method(
    telemetryService,
    'getTelemetryByBeacon',
    async () => {
      throw new Error('Database error');
    }
  );

  const req = {
    params: {
      beaconUid: VALID_BEACON_UID,
    },
  };

  const res = createMockResponse();

  await telemetryController.getLatestBeaconTelemetry(req, res);

  assert.equal(res.statusCode, 500);

  assert.deepEqual(res.body, {
    message: 'Unable to retrieve Beacon telemetry.',
  });
});

// -----------------------------------------
// Get Beacon Telemetry History
// -----------------------------------------

test('Telemetry Controller - retrieves telemetry history with default limit of 20', async (t) => {
  let receivedArgs;

  t.mock.method(
    telemetryService,
    'getTelemetryByBeacon',
    async (...args) => {
      receivedArgs = args;

      return sampleTelemetryHistory;
    }
  );

  const req = {
    params: {
      beaconUid: VALID_BEACON_UID,
    },
    query: {},
  };

  const res = createMockResponse();

  await telemetryController.getBeaconTelemetryHistory(req, res);

  assert.deepEqual(receivedArgs, [VALID_BEACON_UID, 20]);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, sampleTelemetryHistory);
});

test('Telemetry Controller - retrieves telemetry history with a requested limit', async (t) => {
  let receivedArgs;

  t.mock.method(
    telemetryService,
    'getTelemetryByBeacon',
    async (...args) => {
      receivedArgs = args;

      return sampleTelemetryHistory;
    }
  );

  const req = {
    params: {
      beaconUid: VALID_BEACON_UID,
    },
    query: {
      limit: '10',
    },
  };

  const res = createMockResponse();

  await telemetryController.getBeaconTelemetryHistory(req, res);

  assert.deepEqual(receivedArgs, [VALID_BEACON_UID, 10]);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, sampleTelemetryHistory);
});

test('Telemetry Controller - clamps history limit to a minimum of 1', async (t) => {
  let receivedArgs;

  t.mock.method(
    telemetryService,
    'getTelemetryByBeacon',
    async (...args) => {
      receivedArgs = args;

      return [];
    }
  );

  const req = {
    params: {
      beaconUid: VALID_BEACON_UID,
    },
    query: {
      limit: '0',
    },
  };

  const res = createMockResponse();

  await telemetryController.getBeaconTelemetryHistory(req, res);

  assert.deepEqual(receivedArgs, [VALID_BEACON_UID, 1]);
  assert.equal(res.statusCode, 200);
});

test('Telemetry Controller - clamps history limit to a maximum of 100', async (t) => {
  let receivedArgs;

  t.mock.method(
    telemetryService,
    'getTelemetryByBeacon',
    async (...args) => {
      receivedArgs = args;

      return [];
    }
  );

  const req = {
    params: {
      beaconUid: VALID_BEACON_UID,
    },
    query: {
      limit: '150',
    },
  };

  const res = createMockResponse();

  await telemetryController.getBeaconTelemetryHistory(req, res);

  assert.deepEqual(receivedArgs, [VALID_BEACON_UID, 100]);
  assert.equal(res.statusCode, 200);
});

test('Telemetry Controller - uses default limit for a non-integer value', async (t) => {
  let receivedArgs;

  t.mock.method(
    telemetryService,
    'getTelemetryByBeacon',
    async (...args) => {
      receivedArgs = args;

      return [];
    }
  );

  const req = {
    params: {
      beaconUid: VALID_BEACON_UID,
    },
    query: {
      limit: '2.5',
    },
  };

  const res = createMockResponse();

  await telemetryController.getBeaconTelemetryHistory(req, res);

  assert.deepEqual(receivedArgs, [VALID_BEACON_UID, 20]);
  assert.equal(res.statusCode, 200);
});

test('Telemetry Controller - uses default limit for an invalid limit value', async (t) => {
  let receivedArgs;

  t.mock.method(
    telemetryService,
    'getTelemetryByBeacon',
    async (...args) => {
      receivedArgs = args;

      return [];
    }
  );

  const req = {
    params: {
      beaconUid: VALID_BEACON_UID,
    },
    query: {
      limit: 'invalid',
    },
  };

  const res = createMockResponse();

  await telemetryController.getBeaconTelemetryHistory(req, res);

  assert.deepEqual(receivedArgs, [VALID_BEACON_UID, 20]);
  assert.equal(res.statusCode, 200);
});

test('Telemetry Controller - rejects an invalid Beacon UID when retrieving history', async (t) => {
  const serviceMock = t.mock.method(
    telemetryService,
    'getTelemetryByBeacon',
    async () => []
  );

  const req = {
    params: {
      beaconUid: 'invalid-uid',
    },
    query: {},
  };

  const res = createMockResponse();

  await telemetryController.getBeaconTelemetryHistory(req, res);

  assert.equal(res.statusCode, 400);

  assert.deepEqual(res.body, {
    message: 'A valid Beacon UID is required.',
  });

  assert.equal(serviceMock.mock.callCount(), 0);
});

test('Telemetry Controller - handles service errors when retrieving history', async (t) => {
  t.mock.method(console, 'error', () => {});

  t.mock.method(
    telemetryService,
    'getTelemetryByBeacon',
    async () => {
      throw new Error('Database error');
    }
  );

  const req = {
    params: {
      beaconUid: VALID_BEACON_UID,
    },
    query: {},
  };

  const res = createMockResponse();

  await telemetryController.getBeaconTelemetryHistory(req, res);

  assert.equal(res.statusCode, 500);

  assert.deepEqual(res.body, {
    message: 'Unable to retrieve telemetry history.',
  });
});

// -----------------------------------------
// Get All Beacon Locations
// -----------------------------------------

test('Telemetry Controller - retrieves locations for all Beacons', async (t) => {
  t.mock.method(
    telemetryService,
    'getAllBeaconLocations',
    async () => sampleLocations
  );

  const req = {};

  const res = createMockResponse();

  await telemetryController.getAllBeaconLocations(req, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, sampleLocations);
});

test('Telemetry Controller - handles service errors when retrieving all Beacon locations', async (t) => {
  t.mock.method(console, 'error', () => {});

  t.mock.method(
    telemetryService,
    'getAllBeaconLocations',
    async () => {
      throw new Error('Database error');
    }
  );

  const req = {};

  const res = createMockResponse();

  await telemetryController.getAllBeaconLocations(req, res);

  assert.equal(res.statusCode, 500);

  assert.deepEqual(res.body, {
    message: 'Unable to retrieve Beacon locations.',
  });
});

// =========================================
// ROUTE TESTS
// =========================================

function getRegisteredRoutes() {
  return telemetryRoutes.stack
    .filter((layer) => layer.route)
    .map((layer) => ({
      path: layer.route.path,
      methods: layer.route.methods,
    }));
}

test('Telemetry Routes - registers GET /locations', () => {
  const routes = getRegisteredRoutes();

  assert.ok(
    routes.some(
      (route) =>
        route.path === '/locations' &&
        route.methods.get === true
    )
  );
});

test('Telemetry Routes - registers GET /:beaconUid/history', () => {
  const routes = getRegisteredRoutes();

  assert.ok(
    routes.some(
      (route) =>
        route.path === '/:beaconUid/history' &&
        route.methods.get === true
    )
  );
});

test('Telemetry Routes - registers GET /:beaconUid', () => {
  const routes = getRegisteredRoutes();

  assert.ok(
    routes.some(
      (route) =>
        route.path === '/:beaconUid' &&
        route.methods.get === true
    )
  );
});
