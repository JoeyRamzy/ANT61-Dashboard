
/*
 * Tests for GraphQL Subscription functionality.
 *
 * Covers:
 * - GraphQL WebSocket client configuration
 * - WebSocket authentication and lifecycle
 * - Message subscriptions
 * - Telemetry subscriptions
 * - Task result subscriptions
 * - Subscription input validation
 * - Incoming subscription data
 * - GraphQL and connection errors
 * - Unsubscribe functionality
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');

// =========================================
// GRAPHQL SUBSCRIPTION CLIENT TESTS
// =========================================

test('graphqlSubscriptionService should configure the GraphQL WebSocket client correctly', async (t) => {
  const graphqlWs = require('graphql-ws');
  const WebSocket = require('ws');
  const authService = require('../services/authService');

  let clientOptions;
  let disposeCalled = false;

  const mockClient = {
    dispose: async () => {
      disposeCalled = true;
    },
  };

  t.mock.method(
    authService,
    'getANT61Token',
    async () => 'test-jwt-token'
  );

  t.mock.method(
    graphqlWs,
    'createClient',
    (options) => {
      clientOptions = options;
      return mockClient;
    }
  );

  const servicePath = require.resolve(
    '../services/graphqlSubscriptionService'
  );

  delete require.cache[servicePath];

  const {
    subscriptionClient,
    closeSubscriptionClient,
  } = require('../services/graphqlSubscriptionService');

  t.after(() => {
    delete require.cache[servicePath];
  });

  assert.equal(subscriptionClient, mockClient);

  assert.equal(
    clientOptions.url,
    'wss://api-demo.beacon.ant61.com/v1/graphql'
  );

  assert.equal(clientOptions.webSocketImpl, WebSocket);
  assert.equal(clientOptions.retryAttempts, 5);

  assert.equal(clientOptions.shouldRetry(), true);

  const connectionParams = await clientOptions.connectionParams();

  assert.deepEqual(connectionParams, {
    headers: {
      Authorization: 'Bearer test-jwt-token',
    },
  });

  assert.equal(typeof clientOptions.on.connected, 'function');
  assert.equal(typeof clientOptions.on.closed, 'function');
  assert.equal(typeof clientOptions.on.error, 'function');

  const logMock = t.mock.method(console, 'log', () => {});
  const errorMock = t.mock.method(console, 'error', () => {});

  clientOptions.on.connected();
  clientOptions.on.closed({ code: 1000 });
  clientOptions.on.error(new Error('WebSocket error'));

  assert.equal(logMock.mock.callCount(), 2);
  assert.equal(errorMock.mock.callCount(), 1);

  await closeSubscriptionClient();

  assert.equal(disposeCalled, true);
});

test('graphqlSubscriptionService should propagate authentication errors during connection setup', async (t) => {
  const graphqlWs = require('graphql-ws');
  const authService = require('../services/authService');

  let clientOptions;

  t.mock.method(
    authService,
    'getANT61Token',
    async () => {
      throw new Error('Authentication failed');
    }
  );

  t.mock.method(
    graphqlWs,
    'createClient',
    (options) => {
      clientOptions = options;

      return {
        dispose: async () => {},
      };
    }
  );

  const servicePath = require.resolve(
    '../services/graphqlSubscriptionService'
  );

  delete require.cache[servicePath];

  require('../services/graphqlSubscriptionService');

  t.after(() => {
    delete require.cache[servicePath];
  });

  await assert.rejects(
    () => clientOptions.connectionParams(),
    {
      message: 'Authentication failed',
    }
  );
});

// =========================================
// SUBSCRIPTION TEST HELPERS
// =========================================

// Create a mocked subscription client
function createSubscriptionHarness(t, servicePath) {
  const { subscriptionClient } = require(
    '../services/graphqlSubscriptionService'
  );

  let subscriptionRequest;
  let subscriptionHandlers;
  let unsubscribeCalled = false;

  const unsubscribe = () => {
    unsubscribeCalled = true;
  };

  const subscribeMock = t.mock.method(
    subscriptionClient,
    'subscribe',
    (request, handlers) => {
      subscriptionRequest = request;
      subscriptionHandlers = handlers;

      return unsubscribe;
    }
  );

  delete require.cache[require.resolve(servicePath)];

  const service = require(servicePath);

  return {
    service,
    subscriptionClient,
    subscribeMock,

    getRequest: () => subscriptionRequest,
    getHandlers: () => subscriptionHandlers,

    getUnsubscribeCalled: () => unsubscribeCalled,
  };
}

// =========================================
// MESSAGE SUBSCRIPTION TESTS
// =========================================

test('subscribeToMessages should successfully subscribe to a Beacon alias', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/messageSubscriptionService'
  );

  const onData = () => {};
  const onError = () => {};

  const unsubscribe = harness.service.subscribeToMessages(
    '  BEACON-001  ',
    onData,
    onError
  );

  assert.equal(harness.subscribeMock.mock.callCount(), 1);

  const request = harness.getRequest();

  assert.deepEqual(request.variables, {
    beaconAlias: 'BEACON-001',
  });

  assert.match(request.query, /subscription WatchNewMessages/);
  assert.match(request.query, /direction: \{ _eq: downstream \}/);
  assert.match(request.query, /beacon_uid/);
  assert.match(request.query, /payload_string/);
  assert.match(request.query, /mission_control_progress/);
  assert.match(request.query, /obc_progress/);

  assert.equal(typeof unsubscribe, 'function');

  unsubscribe();

  assert.equal(harness.getUnsubscribeCalled(), true);
});

test('subscribeToMessages should reject an invalid Beacon alias', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/messageSubscriptionService'
  );

  const onData = () => {};
  const onError = () => {};

  assert.throws(
    () => harness.service.subscribeToMessages('', onData, onError),
    {
      message: 'A valid Beacon alias is required.',
    }
  );

  assert.throws(
    () => harness.service.subscribeToMessages('   ', onData, onError),
    {
      message: 'A valid Beacon alias is required.',
    }
  );

  assert.throws(
    () => harness.service.subscribeToMessages(null, onData, onError),
    {
      message: 'A valid Beacon alias is required.',
    }
  );

  assert.equal(harness.subscribeMock.mock.callCount(), 0);
});

test('subscribeToMessages should reject invalid subscription callbacks', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/messageSubscriptionService'
  );

  assert.throws(
    () => harness.service.subscribeToMessages(
      'BEACON-001',
      null,
      () => {}
    ),
    {
      message: 'Valid subscription callbacks are required.',
    }
  );

  assert.throws(
    () => harness.service.subscribeToMessages(
      'BEACON-001',
      () => {},
      null
    ),
    {
      message: 'Valid subscription callbacks are required.',
    }
  );

  assert.equal(harness.subscribeMock.mock.callCount(), 0);
});

test('subscribeToMessages should forward received messages to onData', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/messageSubscriptionService'
  );

  let receivedMessages;

  harness.service.subscribeToMessages(
    'BEACON-001',
    (messages) => {
      receivedMessages = messages;
    },
    () => {}
  );

  const mockMessages = [
    {
      uid: 'message-123',
      direction: 'downstream',
      payload_string: 'Hello Mission Control',
    },
  ];

  harness.getHandlers().next({
    data: {
      message: mockMessages,
    },
  });

  assert.deepEqual(receivedMessages, mockMessages);
});

test('subscribeToMessages should report GraphQL errors through onError', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/messageSubscriptionService'
  );

  let receivedError;

  harness.service.subscribeToMessages(
    'BEACON-001',
    () => {},
    (error) => {
      receivedError = error;
    }
  );

  harness.getHandlers().next({
    errors: [
      { message: 'First error' },
      { message: 'Second error' },
    ],
    data: {
      message: [],
    },
  });

  assert.ok(receivedError instanceof Error);

  assert.equal(
    receivedError.message,
    'First error, Second error'
  );
});

test('subscribeToMessages should ignore empty or missing message data', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/messageSubscriptionService'
  );

  let dataCallCount = 0;

  harness.service.subscribeToMessages(
    'BEACON-001',
    () => {
      dataCallCount++;
    },
    () => {}
  );

  harness.getHandlers().next({
    data: {
      message: [],
    },
  });

  harness.getHandlers().next({
    data: {},
  });

  harness.getHandlers().next({
    data: null,
  });

  assert.equal(dataCallCount, 0);
});

test('subscribeToMessages should normalize subscription connection errors', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/messageSubscriptionService'
  );

  let receivedError;

  const consoleMock = t.mock.method(console, 'error', () => {});

  harness.service.subscribeToMessages(
    'BEACON-001',
    () => {},
    (error) => {
      receivedError = error;
    }
  );

  harness.getHandlers().error('Connection lost');

  assert.ok(receivedError instanceof Error);
  assert.equal(receivedError.message, 'Connection lost');
  assert.equal(consoleMock.mock.callCount(), 1);
});

test('subscribeToMessages should preserve existing Error objects', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/messageSubscriptionService'
  );

  let receivedError;

  t.mock.method(console, 'error', () => {});

  harness.service.subscribeToMessages(
    'BEACON-001',
    () => {},
    (error) => {
      receivedError = error;
    }
  );

  const originalError = new Error('WebSocket disconnected');

  harness.getHandlers().error(originalError);

  assert.equal(receivedError, originalError);
});

test('subscribeToMessages should handle subscription completion', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/messageSubscriptionService'
  );

  const consoleMock = t.mock.method(console, 'log', () => {});

  harness.service.subscribeToMessages(
    'BEACON-001',
    () => {},
    () => {}
  );

  harness.getHandlers().complete();

  assert.equal(consoleMock.mock.callCount(), 1);
});

// =========================================
// TELEMETRY SUBSCRIPTION TESTS
// =========================================

test('subscribeToTelemetry should successfully subscribe to a Beacon UUID', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/telemetrySubscriptionService'
  );

  const onData = () => {};
  const onError = () => {};

  const beaconUid = '123e4567-e89b-12d3-a456-426614174000';

  const unsubscribe = harness.service.subscribeToTelemetry(
    beaconUid,
    onData,
    onError
  );

  assert.equal(harness.subscribeMock.mock.callCount(), 1);

  const request = harness.getRequest();

  assert.deepEqual(request.variables, {
    beaconUid,
  });

  assert.match(request.query, /subscription WatchTelemetry/);
  assert.match(request.query, /beacon_telemetry_message/);
  assert.match(request.query, /battery_remaining/);
  assert.match(request.query, /temperature/);
  assert.match(request.query, /signal_quality/);
  assert.match(request.query, /location_latitude/);
  assert.match(request.query, /location_longitude/);
  assert.match(request.query, /firmware_version/);

  assert.equal(typeof unsubscribe, 'function');

  unsubscribe();

  assert.equal(harness.getUnsubscribeCalled(), true);
});

test('subscribeToTelemetry should reject an invalid Beacon UUID', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/telemetrySubscriptionService'
  );

  const onData = () => {};
  const onError = () => {};

  assert.throws(
    () => harness.service.subscribeToTelemetry('', onData, onError),
    {
      message: 'A valid Beacon UUID is required.',
    }
  );

  assert.throws(
    () => harness.service.subscribeToTelemetry(
      'not-a-uuid',
      onData,
      onError
    ),
    {
      message: 'A valid Beacon UUID is required.',
    }
  );

  assert.throws(
    () => harness.service.subscribeToTelemetry(
      null,
      onData,
      onError
    ),
    {
      message: 'A valid Beacon UUID is required.',
    }
  );

  assert.equal(harness.subscribeMock.mock.callCount(), 0);
});

test('subscribeToTelemetry should reject invalid subscription callbacks', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/telemetrySubscriptionService'
  );

  const beaconUid = '123e4567-e89b-12d3-a456-426614174000';

  assert.throws(
    () => harness.service.subscribeToTelemetry(
      beaconUid,
      null,
      () => {}
    ),
    {
      message: 'Valid subscription callbacks are required.',
    }
  );

  assert.throws(
    () => harness.service.subscribeToTelemetry(
      beaconUid,
      () => {},
      null
    ),
    {
      message: 'Valid subscription callbacks are required.',
    }
  );

  assert.equal(harness.subscribeMock.mock.callCount(), 0);
});

test('subscribeToTelemetry should forward received telemetry records to onData', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/telemetrySubscriptionService'
  );

  let receivedRecords;

  harness.service.subscribeToTelemetry(
    '123e4567-e89b-12d3-a456-426614174000',
    (records) => {
      receivedRecords = records;
    },
    () => {}
  );

  const mockRecords = [
    {
      uid: 'telemetry-123',
      battery_remaining: 85,
      temperature: 24.5,
      signal_quality: 8,
    },
  ];

  harness.getHandlers().next({
    data: {
      beacon_telemetry_message: mockRecords,
    },
  });

  assert.deepEqual(receivedRecords, mockRecords);
});

test('subscribeToTelemetry should report GraphQL errors through onError', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/telemetrySubscriptionService'
  );

  let receivedError;

  harness.service.subscribeToTelemetry(
    '123e4567-e89b-12d3-a456-426614174000',
    () => {},
    (error) => {
      receivedError = error;
    }
  );

  harness.getHandlers().next({
    errors: [
      { message: 'Telemetry query failed' },
    ],
  });

  assert.ok(receivedError instanceof Error);
  assert.equal(receivedError.message, 'Telemetry query failed');
});

test('subscribeToTelemetry should ignore empty or missing telemetry records', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/telemetrySubscriptionService'
  );

  let dataCallCount = 0;

  harness.service.subscribeToTelemetry(
    '123e4567-e89b-12d3-a456-426614174000',
    () => {
      dataCallCount++;
    },
    () => {}
  );

  harness.getHandlers().next({
    data: {
      beacon_telemetry_message: [],
    },
  });

  harness.getHandlers().next({
    data: {},
  });

  harness.getHandlers().next({
    data: null,
  });

  assert.equal(dataCallCount, 0);
});

test('subscribeToTelemetry should normalize subscription connection errors', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/telemetrySubscriptionService'
  );

  let receivedError;

  const consoleMock = t.mock.method(console, 'error', () => {});

  harness.service.subscribeToTelemetry(
    '123e4567-e89b-12d3-a456-426614174000',
    () => {},
    (error) => {
      receivedError = error;
    }
  );

  harness.getHandlers().error('Telemetry connection lost');

  assert.ok(receivedError instanceof Error);
  assert.equal(receivedError.message, 'Telemetry connection lost');
  assert.equal(consoleMock.mock.callCount(), 1);
});

test('subscribeToTelemetry should preserve existing Error objects', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/telemetrySubscriptionService'
  );

  let receivedError;

  t.mock.method(console, 'error', () => {});

  harness.service.subscribeToTelemetry(
    '123e4567-e89b-12d3-a456-426614174000',
    () => {},
    (error) => {
      receivedError = error;
    }
  );

  const originalError = new Error('Telemetry WebSocket disconnected');

  harness.getHandlers().error(originalError);

  assert.equal(receivedError, originalError);
});

test('subscribeToTelemetry should handle subscription completion', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/telemetrySubscriptionService'
  );

  const consoleMock = t.mock.method(console, 'log', () => {});

  harness.service.subscribeToTelemetry(
    '123e4567-e89b-12d3-a456-426614174000',
    () => {},
    () => {}
  );

  harness.getHandlers().complete();

  assert.equal(consoleMock.mock.callCount(), 1);
});

// =========================================
// TASK RESULT SUBSCRIPTION TESTS
// =========================================

test('subscribeToTaskResults should successfully subscribe to a Beacon alias', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/taskSubscriptionService'
  );

  const onData = () => {};
  const onError = () => {};

  const unsubscribe = harness.service.subscribeToTaskResults(
    '  BEACON-001  ',
    onData,
    onError
  );

  assert.equal(harness.subscribeMock.mock.callCount(), 1);

  const request = harness.getRequest();

  assert.deepEqual(request.variables, {
    beaconAlias: 'BEACON-001',
  });

  assert.match(request.query, /subscription WatchTaskResults/);
  assert.match(request.query, /task_result/);
  assert.match(request.query, /operation_ID/);
  assert.match(request.query, /error_description/);
  assert.match(request.query, /task_type/);

  assert.equal(typeof unsubscribe, 'function');

  unsubscribe();

  assert.equal(harness.getUnsubscribeCalled(), true);
});

test('subscribeToTaskResults should reject an invalid Beacon alias', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/taskSubscriptionService'
  );

  const onData = () => {};
  const onError = () => {};

  assert.throws(
    () => harness.service.subscribeToTaskResults('', onData, onError),
    {
      message: 'A valid Beacon alias is required.',
    }
  );

  assert.throws(
    () => harness.service.subscribeToTaskResults('   ', onData, onError),
    {
      message: 'A valid Beacon alias is required.',
    }
  );

  assert.throws(
    () => harness.service.subscribeToTaskResults(null, onData, onError),
    {
      message: 'A valid Beacon alias is required.',
    }
  );

  assert.equal(harness.subscribeMock.mock.callCount(), 0);
});

test('subscribeToTaskResults should reject invalid subscription callbacks', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/taskSubscriptionService'
  );

  assert.throws(
    () => harness.service.subscribeToTaskResults(
      'BEACON-001',
      null,
      () => {}
    ),
    {
      message: 'Valid subscription callbacks are required.',
    }
  );

  assert.throws(
    () => harness.service.subscribeToTaskResults(
      'BEACON-001',
      () => {},
      null
    ),
    {
      message: 'Valid subscription callbacks are required.',
    }
  );

  assert.equal(harness.subscribeMock.mock.callCount(), 0);
});

test('subscribeToTaskResults should forward received task results to onData', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/taskSubscriptionService'
  );

  let receivedResults;

  harness.service.subscribeToTaskResults(
    'BEACON-001',
    (results) => {
      receivedResults = results;
    },
    () => {}
  );

  const mockResults = [
    {
      uid: 'task-result-123',
      operation_ID: 'operation-123',
      task_type: 'obc_reset',
      error_description: null,
    },
  ];

  harness.getHandlers().next({
    data: {
      task_result: mockResults,
    },
  });

  assert.deepEqual(receivedResults, mockResults);
});

test('subscribeToTaskResults should report GraphQL errors through onError', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/taskSubscriptionService'
  );

  let receivedError;

  harness.service.subscribeToTaskResults(
    'BEACON-001',
    () => {},
    (error) => {
      receivedError = error;
    }
  );

  harness.getHandlers().next({
    errors: [
      { message: 'Task query failed' },
      { message: 'Task result unavailable' },
    ],
  });

  assert.ok(receivedError instanceof Error);

  assert.equal(
    receivedError.message,
    'Task query failed, Task result unavailable'
  );
});

test('subscribeToTaskResults should ignore empty or missing task results', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/taskSubscriptionService'
  );

  let dataCallCount = 0;

  harness.service.subscribeToTaskResults(
    'BEACON-001',
    () => {
      dataCallCount++;
    },
    () => {}
  );

  harness.getHandlers().next({
    data: {
      task_result: [],
    },
  });

  harness.getHandlers().next({
    data: {},
  });

  harness.getHandlers().next({
    data: null,
  });

  assert.equal(dataCallCount, 0);
});

test('subscribeToTaskResults should normalize subscription connection errors', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/taskSubscriptionService'
  );

  let receivedError;

  const consoleMock = t.mock.method(console, 'error', () => {});

  harness.service.subscribeToTaskResults(
    'BEACON-001',
    () => {},
    (error) => {
      receivedError = error;
    }
  );

  harness.getHandlers().error('Task connection lost');

  assert.ok(receivedError instanceof Error);
  assert.equal(receivedError.message, 'Task connection lost');
  assert.equal(consoleMock.mock.callCount(), 1);
});

test('subscribeToTaskResults should preserve existing Error objects', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/taskSubscriptionService'
  );

  let receivedError;

  t.mock.method(console, 'error', () => {});

  harness.service.subscribeToTaskResults(
    'BEACON-001',
    () => {},
    (error) => {
      receivedError = error;
    }
  );

  const originalError = new Error('Task WebSocket disconnected');

  harness.getHandlers().error(originalError);

  assert.equal(receivedError, originalError);
});

test('subscribeToTaskResults should handle subscription completion', (t) => {
  const harness = createSubscriptionHarness(
    t,
    '../services/taskSubscriptionService'
  );

  const consoleMock = t.mock.method(console, 'log', () => {});

  harness.service.subscribeToTaskResults(
    'BEACON-001',
    () => {},
    () => {}
  );

  harness.getHandlers().complete();

  assert.equal(consoleMock.mock.callCount(), 1);
});
