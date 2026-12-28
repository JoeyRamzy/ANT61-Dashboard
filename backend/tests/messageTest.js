
/*
 * Tests for Message functionality.
 *
 * Covers:
 * - Message service (ANT61 GraphQL requests)
 * - Message controller (HTTP responses and validation)
 * - Message routes (Express route registration)
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');

const messageService = require('../services/messageService');
const messageController = require('../controllers/messageController');
const messageRoutes = require('../routes/messageRoutes');

// =========================================
// TEST DATA
// =========================================

const BEACON_UID = '123e4567-e89b-12d3-a456-426614174000';
const MESSAGE_UID = '123e4567-e89b-12d3-a456-426614174001';

const mockMessage = {
  uid: MESSAGE_UID,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:01:00Z',
  beacon_uid: BEACON_UID,
  custom_id: '12345',
  direction: 'upstream',
  payload_crc: '12345678',
  payload_length: 12,
  whole_crc_validated: true,
  payload_string: 'Hello Beacon',
  payload_bytes: null,
  duplicate_amount: 0,
  killed: false,
  current_node: 'mission_control',
  mission_control_progress: 100,
  ant61_cloud_progress: 100,
  relay_ground_station_progress: 50,
  relay_constellation_progress: 0,
  beacon_node_progress: 0,
  obc_progress: 0,
};

const mockMessageError = {
  created_at: '2026-01-01T00:02:00Z',
  message_id: MESSAGE_UID,
  error: 'Message delivery failed.',
};

const TEST_TOKEN = 'test-jwt-token';
const TEST_API_KEY = 'test-api-key';

// =========================================
// HELPERS
// =========================================

function createFetchResponse(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  };
}

// Mock authentication and GraphQL requests.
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
  return {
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
}

// =========================================
// MESSAGE SERVICE TESTS
// =========================================

// -----------------------------------------
// Retrieve Messages
// -----------------------------------------

test('Message Service - retrieves Messages by Beacon UID', async (t) => {
  process.env.ANT61_API_KEY = TEST_API_KEY;

  const calls = mockANT61Requests(t, {
    data: {
      message: [mockMessage],
    },
  });

  const result = await messageService.getMessagesByBeacon(BEACON_UID);

  assert.deepEqual(result, [mockMessage]);
  assert.equal(calls.length, 2);

  const graphqlBody = JSON.parse(calls[1].options.body);

  assert.match(graphqlBody.query, /query GetMessagesByBeacon/);

  assert.deepEqual(graphqlBody.variables, {
    beaconUid: BEACON_UID,
  });

  // Messages should be ordered newest first.
  assert.match(graphqlBody.query, /created_at:\s*desc/);

  // Check that the query requests the expected Message fields.
  const expectedFields = [
    'uid',
    'created_at',
    'updated_at',
    'beacon_uid',
    'custom_id',
    'direction',
    'payload_crc',
    'payload_length',
    'whole_crc_validated',
    'payload_string',
    'payload_bytes',
    'duplicate_amount',
    'killed',
    'current_node',
    'mission_control_progress',
    'ant61_cloud_progress',
    'relay_ground_station_progress',
    'relay_constellation_progress',
    'beacon_node_progress',
    'obc_progress',
  ];

  for (const field of expectedFields) {
    assert.match(graphqlBody.query, new RegExp(`\\b${field}\\b`));
  }

  assert.equal(
    calls[1].options.headers.Authorization,
    `Bearer ${TEST_TOKEN}`
  );
});

test('Message Service - returns an empty array when no Messages are returned', async (t) => {
  process.env.ANT61_API_KEY = TEST_API_KEY;

  mockANT61Requests(t, {
    data: {
      message: null,
    },
  });

  const result = await messageService.getMessagesByBeacon(BEACON_UID);

  assert.deepEqual(result, []);
});

test('Message Service - propagates authentication errors when retrieving Messages', async (t) => {
  process.env.ANT61_API_KEY = TEST_API_KEY;

  t.mock.method(globalThis, 'fetch', async () => {
    return createFetchResponse(
      { message: 'Authentication failed' },
      401
    );
  });

  await assert.rejects(
    messageService.getMessagesByBeacon(BEACON_UID),
    /401/
  );
});

test('Message Service - propagates GraphQL errors when retrieving Messages', async (t) => {
  process.env.ANT61_API_KEY = TEST_API_KEY;

  mockANT61Requests(t, {
    errors: [
      {
        message: 'Unable to retrieve Messages',
      },
    ],
  });

  await assert.rejects(
    messageService.getMessagesByBeacon(BEACON_UID),
    /Unable to retrieve Messages/
  );
});

// -----------------------------------------
// Send Message
// -----------------------------------------

test('Message Service - sends an upstream Message', async (t) => {
  process.env.ANT61_API_KEY = TEST_API_KEY;

  const calls = mockANT61Requests(t, {
    data: {
      insert_message: {
        returning: [
          {
            uid: MESSAGE_UID,
          },
        ],
      },
    },
  });

  const result = await messageService.sendMessage({
    beaconUid: BEACON_UID,
    payloadString: 'Hello Beacon',
    customId: '12345',
  });

  assert.deepEqual(result, {
    uid: MESSAGE_UID,
  });

  assert.equal(calls.length, 2);

  const graphqlBody = JSON.parse(calls[1].options.body);

  assert.match(graphqlBody.query, /mutation SendMessageString/);
  assert.match(graphqlBody.query, /direction:\s*upstream/);
  assert.match(graphqlBody.query, /payload_string/);
  assert.match(graphqlBody.query, /custom_id/);

  assert.deepEqual(graphqlBody.variables, {
    beaconUid: BEACON_UID,
    payloadString: 'Hello Beacon',
    customId: '12345',
  });

  assert.equal(
    calls[1].options.headers.Authorization,
    `Bearer ${TEST_TOKEN}`
  );
});

test('Message Service - sends a Message with a null custom ID when omitted', async (t) => {
  process.env.ANT61_API_KEY = TEST_API_KEY;

  const calls = mockANT61Requests(t, {
    data: {
      insert_message: {
        returning: [
          {
            uid: MESSAGE_UID,
          },
        ],
      },
    },
  });

  await messageService.sendMessage({
    beaconUid: BEACON_UID,
    payloadString: 'Hello Beacon',
  });

  const graphqlBody = JSON.parse(calls[1].options.body);

  assert.deepEqual(graphqlBody.variables, {
    beaconUid: BEACON_UID,
    payloadString: 'Hello Beacon',
    customId: null,
  });
});

test('Message Service - throws an error when ANT61 does not return a Message UID', async (t) => {
  process.env.ANT61_API_KEY = TEST_API_KEY;

  mockANT61Requests(t, {
    data: {
      insert_message: {
        returning: [],
      },
    },
  });

  await assert.rejects(
    messageService.sendMessage({
      beaconUid: BEACON_UID,
      payloadString: 'Hello Beacon',
    }),
    /ANT61 did not return a Message UID/
  );
});

test('Message Service - propagates GraphQL errors when sending a Message', async (t) => {
  process.env.ANT61_API_KEY = TEST_API_KEY;

  mockANT61Requests(t, {
    errors: [
      {
        message: 'Message submission failed',
      },
    ],
  });

  await assert.rejects(
    messageService.sendMessage({
      beaconUid: BEACON_UID,
      payloadString: 'Hello Beacon',
    }),
    /Message submission failed/
  );
});

// -----------------------------------------
// Retrieve Message Errors
// -----------------------------------------

test('Message Service - retrieves errors associated with a Message', async (t) => {
  process.env.ANT61_API_KEY = TEST_API_KEY;

  const calls = mockANT61Requests(t, {
    data: {
      message_errors: [mockMessageError],
    },
  });

  const result = await messageService.getMessageErrors(MESSAGE_UID);

  assert.deepEqual(result, [mockMessageError]);
  assert.equal(calls.length, 2);

  const graphqlBody = JSON.parse(calls[1].options.body);

  assert.match(graphqlBody.query, /query GetMessageErrors/);
  assert.match(graphqlBody.query, /message_errors/);
  assert.match(graphqlBody.query, /message_id/);
  assert.match(graphqlBody.query, /created_at:\s*desc/);

  assert.deepEqual(graphqlBody.variables, {
    messageUid: MESSAGE_UID,
  });
});

test('Message Service - returns an empty array when no Message errors are returned', async (t) => {
  process.env.ANT61_API_KEY = TEST_API_KEY;

  mockANT61Requests(t, {
    data: {
      message_errors: null,
    },
  });

  const result = await messageService.getMessageErrors(MESSAGE_UID);

  assert.deepEqual(result, []);
});

test('Message Service - propagates GraphQL errors when retrieving Message errors', async (t) => {
  process.env.ANT61_API_KEY = TEST_API_KEY;

  mockANT61Requests(t, {
    errors: [
      {
        message: 'Unable to retrieve Message errors',
      },
    ],
  });

  await assert.rejects(
    messageService.getMessageErrors(MESSAGE_UID),
    /Unable to retrieve Message errors/
  );
});

// =========================================
// MESSAGE CONTROLLER TESTS
// =========================================

// -----------------------------------------
// Retrieve Messages
// -----------------------------------------

test('Message Controller - retrieves Messages with HTTP 200', async (t) => {
  const expectedMessages = [mockMessage];

  t.mock.method(
    messageService,
    'getMessagesByBeacon',
    async () => expectedMessages
  );

  const req = {
    params: {
      beaconUid: BEACON_UID,
    },
  };

  const res = createMockResponse();

  await messageController.getMessages(req, res);

  assert.equal(res.statusCode, 200);

  assert.deepEqual(res.responseBody, {
    success: true,
    data: expectedMessages,
  });
});

test('Message Controller - rejects an invalid Beacon UID with HTTP 400', async (t) => {
  let serviceCalled = false;

  t.mock.method(
    messageService,
    'getMessagesByBeacon',
    async () => {
      serviceCalled = true;
      return [mockMessage];
    }
  );

  const req = {
    params: {
      beaconUid: 'invalid-uid',
    },
  };

  const res = createMockResponse();

  await messageController.getMessages(req, res);

  assert.equal(res.statusCode, 400);

  assert.deepEqual(res.responseBody, {
    message: 'A valid Beacon UID is required.',
  });

  assert.equal(serviceCalled, false);
});

test('Message Controller - returns HTTP 500 when retrieving Messages fails', async (t) => {
  t.mock.method(
    messageService,
    'getMessagesByBeacon',
    async () => {
      throw new Error('Service unavailable');
    }
  );

  t.mock.method(console, 'error', () => {});

  const req = {
    params: {
      beaconUid: BEACON_UID,
    },
  };

  const res = createMockResponse();

  await messageController.getMessages(req, res);

  assert.equal(res.statusCode, 500);

  assert.deepEqual(res.responseBody, {
    success: false,
    message: 'Failed to retrieve Messages.',
  });
});

// -----------------------------------------
// Send Message
// -----------------------------------------

test('Message Controller - sends a Message with HTTP 201', async (t) => {
  const expectedMessage = {
    uid: MESSAGE_UID,
  };

  let receivedArguments;

  t.mock.method(
    messageService,
    'sendMessage',
    async (args) => {
      receivedArguments = args;
      return expectedMessage;
    }
  );

  const req = {
    body: {
      beaconUid: BEACON_UID,
      payloadString: 'Hello Beacon',
      customId: '12345',
    },
  };

  const res = createMockResponse();

  await messageController.sendMessage(req, res);

  assert.equal(res.statusCode, 201);

  assert.deepEqual(res.responseBody, {
    success: true,
    message: 'Message successfully submitted.',
    data: expectedMessage,
  });

  assert.deepEqual(receivedArguments, {
    beaconUid: BEACON_UID,
    payloadString: 'Hello Beacon',
    customId: '12345',
  });
});

test('Message Controller - sends a Message without an optional custom ID', async (t) => {
  let receivedArguments;

  t.mock.method(
    messageService,
    'sendMessage',
    async (args) => {
      receivedArguments = args;
      return { uid: MESSAGE_UID };
    }
  );

  const req = {
    body: {
      beaconUid: BEACON_UID,
      payloadString: 'Hello Beacon',
    },
  };

  const res = createMockResponse();

  await messageController.sendMessage(req, res);

  assert.equal(res.statusCode, 201);

  assert.deepEqual(receivedArguments, {
    beaconUid: BEACON_UID,
    payloadString: 'Hello Beacon',
    customId: undefined,
  });
});

test('Message Controller - rejects an invalid Beacon UID when sending a Message', async (t) => {
  let serviceCalled = false;

  t.mock.method(
    messageService,
    'sendMessage',
    async () => {
      serviceCalled = true;
      return { uid: MESSAGE_UID };
    }
  );

  const req = {
    body: {
      beaconUid: 'invalid-uid',
      payloadString: 'Hello Beacon',
    },
  };

  const res = createMockResponse();

  await messageController.sendMessage(req, res);

  assert.equal(res.statusCode, 400);

  assert.deepEqual(res.responseBody, {
    message: 'A valid Beacon UID is required.',
  });

  assert.equal(serviceCalled, false);
});

test('Message Controller - rejects a missing payload string', async (t) => {
  let serviceCalled = false;

  t.mock.method(
    messageService,
    'sendMessage',
    async () => {
      serviceCalled = true;
      return { uid: MESSAGE_UID };
    }
  );

  const req = {
    body: {
      beaconUid: BEACON_UID,
    },
  };

  const res = createMockResponse();

  await messageController.sendMessage(req, res);

  assert.equal(res.statusCode, 400);

  assert.deepEqual(res.responseBody, {
    message: 'A non-empty payload string is required.',
  });

  assert.equal(serviceCalled, false);
});

test('Message Controller - rejects a non-string payload', async (t) => {
  let serviceCalled = false;

  t.mock.method(
    messageService,
    'sendMessage',
    async () => {
      serviceCalled = true;
      return { uid: MESSAGE_UID };
    }
  );

  const req = {
    body: {
      beaconUid: BEACON_UID,
      payloadString: 12345,
    },
  };

  const res = createMockResponse();

  await messageController.sendMessage(req, res);

  assert.equal(res.statusCode, 400);

  assert.deepEqual(res.responseBody, {
    message: 'A non-empty payload string is required.',
  });

  assert.equal(serviceCalled, false);
});

test('Message Controller - rejects an empty or whitespace-only payload', async (t) => {
  let serviceCalled = false;

  t.mock.method(
    messageService,
    'sendMessage',
    async () => {
      serviceCalled = true;
      return { uid: MESSAGE_UID };
    }
  );

  const req = {
    body: {
      beaconUid: BEACON_UID,
      payloadString: '   ',
    },
  };

  const res = createMockResponse();

  await messageController.sendMessage(req, res);

  assert.equal(res.statusCode, 400);

  assert.deepEqual(res.responseBody, {
    message: 'A non-empty payload string is required.',
  });

  assert.equal(serviceCalled, false);
});

test('Message Controller - rejects a negative custom ID', async (t) => {
  let serviceCalled = false;

  t.mock.method(
    messageService,
    'sendMessage',
    async () => {
      serviceCalled = true;
      return { uid: MESSAGE_UID };
    }
  );

  const req = {
    body: {
      beaconUid: BEACON_UID,
      payloadString: 'Hello Beacon',
      customId: '-1',
    },
  };

  const res = createMockResponse();

  await messageController.sendMessage(req, res);

  assert.equal(res.statusCode, 400);

  assert.deepEqual(res.responseBody, {
    message: 'Custom ID must be a non-negative integer.',
  });

  assert.equal(serviceCalled, false);
});

test('Message Controller - rejects a non-numeric custom ID', async (t) => {
  let serviceCalled = false;

  t.mock.method(
    messageService,
    'sendMessage',
    async () => {
      serviceCalled = true;
      return { uid: MESSAGE_UID };
    }
  );

  const req = {
    body: {
      beaconUid: BEACON_UID,
      payloadString: 'Hello Beacon',
      customId: 'abc123',
    },
  };

  const res = createMockResponse();

  await messageController.sendMessage(req, res);

  assert.equal(res.statusCode, 400);

  assert.deepEqual(res.responseBody, {
    message: 'Custom ID must be a non-negative integer.',
  });

  assert.equal(serviceCalled, false);
});

test('Message Controller - rejects a decimal custom ID', async (t) => {
  let serviceCalled = false;

  t.mock.method(
    messageService,
    'sendMessage',
    async () => {
      serviceCalled = true;
      return { uid: MESSAGE_UID };
    }
  );

  const req = {
    body: {
      beaconUid: BEACON_UID,
      payloadString: 'Hello Beacon',
      customId: '12.5',
    },
  };

  const res = createMockResponse();

  await messageController.sendMessage(req, res);

  assert.equal(res.statusCode, 400);

  assert.deepEqual(res.responseBody, {
    message: 'Custom ID must be a non-negative integer.',
  });

  assert.equal(serviceCalled, false);
});

test('Message Controller - rejects a custom ID exceeding the BIGINT maximum', async (t) => {
  let serviceCalled = false;

  t.mock.method(
    messageService,
    'sendMessage',
    async () => {
      serviceCalled = true;
      return { uid: MESSAGE_UID };
    }
  );

  const req = {
    body: {
      beaconUid: BEACON_UID,
      payloadString: 'Hello Beacon',
      customId: '9223372036854775808',
    },
  };

  const res = createMockResponse();

  await messageController.sendMessage(req, res);

  assert.equal(res.statusCode, 400);

  assert.deepEqual(res.responseBody, {
    message: 'Custom ID exceeds the maximum supported value.',
  });

  assert.equal(serviceCalled, false);
});

test('Message Controller - accepts the maximum supported BIGINT custom ID', async (t) => {
  let receivedArguments;

  t.mock.method(
    messageService,
    'sendMessage',
    async (args) => {
      receivedArguments = args;
      return { uid: MESSAGE_UID };
    }
  );

  const req = {
    body: {
      beaconUid: BEACON_UID,
      payloadString: 'Hello Beacon',
      customId: '9223372036854775807',
    },
  };

  const res = createMockResponse();

  await messageController.sendMessage(req, res);

  assert.equal(res.statusCode, 201);

  assert.equal(
    receivedArguments.customId,
    '9223372036854775807'
  );
});

test('Message Controller - returns HTTP 500 when sending a Message fails', async (t) => {
  t.mock.method(
    messageService,
    'sendMessage',
    async () => {
      throw new Error('Service unavailable');
    }
  );

  t.mock.method(console, 'error', () => {});

  const req = {
    body: {
      beaconUid: BEACON_UID,
      payloadString: 'Hello Beacon',
    },
  };

  const res = createMockResponse();

  await messageController.sendMessage(req, res);

  assert.equal(res.statusCode, 500);

  assert.deepEqual(res.responseBody, {
    success: false,
    message: 'Failed to send Message.',
  });
});

// -----------------------------------------
// Retrieve Message Errors
// -----------------------------------------

test('Message Controller - retrieves Message errors with HTTP 200', async (t) => {
  const expectedErrors = [mockMessageError];

  t.mock.method(
    messageService,
    'getMessageErrors',
    async () => expectedErrors
  );

  const req = {
    params: {
      messageUid: MESSAGE_UID,
    },
  };

  const res = createMockResponse();

  await messageController.getMessageErrors(req, res);

  assert.equal(res.statusCode, 200);

  assert.deepEqual(res.responseBody, {
    success: true,
    data: expectedErrors,
  });
});

test('Message Controller - rejects an invalid Message UID with HTTP 400', async (t) => {
  let serviceCalled = false;

  t.mock.method(
    messageService,
    'getMessageErrors',
    async () => {
      serviceCalled = true;
      return [];
    }
  );

  const req = {
    params: {
      messageUid: 'invalid-uid',
    },
  };

  const res = createMockResponse();

  await messageController.getMessageErrors(req, res);

  assert.equal(res.statusCode, 400);

  assert.deepEqual(res.responseBody, {
    message: 'A valid Message UID is required.',
  });

  assert.equal(serviceCalled, false);
});

test('Message Controller - returns HTTP 500 when retrieving Message errors fails', async (t) => {
  t.mock.method(
    messageService,
    'getMessageErrors',
    async () => {
      throw new Error('Service unavailable');
    }
  );

  t.mock.method(console, 'error', () => {});

  const req = {
    params: {
      messageUid: MESSAGE_UID,
    },
  };

  const res = createMockResponse();

  await messageController.getMessageErrors(req, res);

  assert.equal(res.statusCode, 500);

  assert.deepEqual(res.responseBody, {
    success: false,
    message: 'Failed to retrieve Message errors.',
  });
});

// =========================================
// MESSAGE ROUTE TESTS
// =========================================

function getRegisteredRoutes() {
  return messageRoutes.stack
    .filter((layer) => layer.route)
    .map((layer) => ({
      path: layer.route.path,
      methods: layer.route.methods,
    }));
}

test('Message Routes - registers GET /beacon/:beaconUid', () => {
  const routes = getRegisteredRoutes();

  assert.ok(
    routes.some(
      (route) =>
        route.path === '/beacon/:beaconUid' &&
        route.methods.get
    )
  );
});

test('Message Routes - registers POST /', () => {
  const routes = getRegisteredRoutes();

  assert.ok(
    routes.some(
      (route) =>
        route.path === '/' &&
        route.methods.post
    )
  );
});

test('Message Routes - registers GET /:messageUid/errors', () => {
  const routes = getRegisteredRoutes();

  assert.ok(
    routes.some(
      (route) =>
        route.path === '/:messageUid/errors' &&
        route.methods.get
    )
  );
});
