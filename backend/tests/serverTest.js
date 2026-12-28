
/*
 * Tests for the Express server and WebSocket functionality.
 *
 * Covers:
 * - Express server initialisation
 * - Middleware configuration
 * - API route mounting
 * - Health-check endpoint
 * - 404 handling
 * - Mock OBC message endpoint
 * - Telemetry WebSocket connections
 * - Message WebSocket connections
 * - Task-result WebSocket connections
 * - Subscription cleanup
 */

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { WebSocket } = require('ws');

// =========================================
// MOCK SUBSCRIPTION SERVICES
// =========================================

// Replace subscription services before loading server.js.
// This prevents tests from connecting to the real ANT61 API.

const telemetryService = require('../services/telemetrySubscriptionService');
const messageService = require('../services/messageSubscriptionService');
const taskService = require('../services/taskSubscriptionService');

const originalTelemetrySubscription =
  telemetryService.subscribeToTelemetry;

const originalMessageSubscription =
  messageService.subscribeToMessages;

const originalTaskSubscription =
  taskService.subscribeToTaskResults;

const subscriptionMocks = {
  telemetry: [],
  messages: [],
  tasks: [],
};

telemetryService.subscribeToTelemetry = (beaconUid, onData, onError) => {
  const subscription = {
    beaconUid,
    onData,
    onError,
    unsubscribed: false,
  };

  subscriptionMocks.telemetry.push(subscription);

  return () => {
    subscription.unsubscribed = true;
  };
};

messageService.subscribeToMessages = (beaconAlias, onData, onError) => {
  const subscription = {
    beaconAlias,
    onData,
    onError,
    unsubscribed: false,
  };

  subscriptionMocks.messages.push(subscription);

  return () => {
    subscription.unsubscribed = true;
  };
};

taskService.subscribeToTaskResults = (beaconAlias, onData, onError) => {
  const subscription = {
    beaconAlias,
    onData,
    onError,
    unsubscribed: false,
  };

  subscriptionMocks.tasks.push(subscription);

  return () => {
    subscription.unsubscribed = true;
  };
};

// Load server after replacing subscription dependencies.
const {
  app,
  server,
  mockMessageSubscribers,
} = require('../server');

const TEST_BEACON_UID =
  '123e4567-e89b-12d3-a456-426614174000';

const TEST_BEACON_ALIAS = 'BEACON-001';

let baseUrl;
let websocketUrl;

// Track client WebSocket connections for reliable cleanup.
const activeSockets = new Set();

// =========================================
// TEST SERVER SETUP
// =========================================

before(async () => {
  await new Promise((resolve, reject) => {
    server.once('error', reject);

    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject);
      resolve();
    });
  });

  const address = server.address();

  baseUrl = `http://127.0.0.1:${address.port}`;
  websocketUrl = `ws://127.0.0.1:${address.port}`;
});

after(async () => {
  // Close any remaining client WebSocket connections.
  await Promise.all(
    [...activeSockets].map((socket) => closeWebSocket(socket))
  );

  // Wait for server-side subscriptions to clean up.
  await waitForCondition(
    () =>
      [...subscriptionMocks.telemetry, ...subscriptionMocks.messages, ...subscriptionMocks.tasks]
        .every((subscription) => subscription.unsubscribed),
    2000
  ).catch(() => {});

  // Restore original subscription services.
  telemetryService.subscribeToTelemetry =
    originalTelemetrySubscription;

  messageService.subscribeToMessages =
    originalMessageSubscription;

  taskService.subscribeToTaskResults =
    originalTaskSubscription;

  mockMessageSubscribers.clear();

  // Close the HTTP and WebSocket server.
  if (server.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }
});

// =========================================
// TEST HELPERS
// =========================================

// Connect to a WebSocket endpoint.
function connectWebSocket(path) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`${websocketUrl}${path}`);

    const cleanupListeners = () => {
      socket.removeListener('open', handleOpen);
      socket.removeListener('error', handleError);
    };

    function handleOpen() {
      cleanupListeners();
      activeSockets.add(socket);
      resolve(socket);
    }

    function handleError(error) {
      cleanupListeners();
      reject(error);
    }

    socket.once('open', handleOpen);
    socket.once('error', handleError);
  });
}

// Send a WebSocket message and wait for its response.
function sendAndReceive(socket, message) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.removeListener('message', handleMessage);
      reject(new Error('Timed out waiting for WebSocket response.'));
    }, 3000);

    function handleMessage(data) {
      clearTimeout(timeout);

      try {
        resolve(JSON.parse(data.toString()));
      } catch (error) {
        reject(error);
      }
    }

    socket.once('message', handleMessage);
    socket.send(message);
  });
}

// Wait for the next WebSocket message.
function receiveNextMessage(socket) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.removeListener('message', handleMessage);
      reject(new Error('Timed out waiting for WebSocket message.'));
    }, 3000);

    function handleMessage(data) {
      clearTimeout(timeout);

      try {
        resolve(JSON.parse(data.toString()));
      } catch (error) {
        reject(error);
      }
    }

    socket.once('message', handleMessage);
  });
}

// Close a WebSocket connection.
function closeWebSocket(socket) {
  if (!socket) {
    return Promise.resolve();
  }

  if (socket.readyState === WebSocket.CLOSED) {
    activeSockets.delete(socket);
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      activeSockets.delete(socket);
      resolve();
    }, 2000);

    socket.once('close', () => {
      clearTimeout(timeout);
      activeSockets.delete(socket);
      resolve();
    });

    if (socket.readyState === WebSocket.CONNECTING) {
      socket.once('open', () => socket.close());
    } else if (socket.readyState === WebSocket.OPEN) {
      socket.close();
    }
  });
}

// Wait until an asynchronous condition becomes true.
function waitForCondition(condition, timeoutMs = 1000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();

    function check() {
      if (condition()) {
        resolve();
        return;
      }

      if (Date.now() - start >= timeoutMs) {
        reject(new Error('Timed out waiting for WebSocket cleanup.'));
        return;
      }

      setTimeout(check, 10);
    }

    check();
  });
}

// =========================================
// EXPRESS SERVER TESTS
// =========================================

test('server should initialise the Express application and HTTP server', () => {
  assert.ok(app);
  assert.equal(typeof app.use, 'function');

  assert.ok(server);
  assert.equal(typeof server.listen, 'function');
  assert.equal(server.listening, true);
});

test('GET /api/health should return the backend health status', async () => {
  const response = await fetch(`${baseUrl}/api/health`);

  assert.equal(response.status, 200);

  const body = await response.json();

  assert.deepEqual(body, {
    status: 'OK',
    message: 'ANT61 backend is running!',
  });
});

test('server should configure CORS for the frontend origin', async () => {
  const frontendUrl =
    process.env.FRONTEND_URL || 'http://localhost:5173';

  const response = await fetch(`${baseUrl}/api/health`, {
    headers: {
      Origin: frontendUrl,
    },
  });

  assert.equal(response.status, 200);

  assert.equal(
    response.headers.get('access-control-allow-origin'),
    frontendUrl
  );
});

test('server should parse incoming JSON request bodies', async () => {
  const response = await fetch(
    `${baseUrl}/api/test/mock-obc-message`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        beaconAlias: '',
        beaconUid: '',
      }),
    }
  );

  assert.equal(response.status, 400);

  const body = await response.json();

  assert.deepEqual(body, {
    success: false,
    message: 'A valid Beacon alias and Beacon UUID are required.',
  });
});

test('server should return a 404 response for unknown API routes', async () => {
  const response = await fetch(`${baseUrl}/api/unknown-route`);

  assert.equal(response.status, 404);

  const body = await response.json();

  assert.deepEqual(body, {
    message: 'API endpoint not found.',
    path: '/api/unknown-route',
  });
});

// =========================================
// API ROUTE MOUNTING TESTS
// =========================================

test('server should mount the Beacon routes', async () => {
  const response = await fetch(
    `${baseUrl}/api/beacons/not-a-valid-uuid`
  );

  assert.equal(response.status, 400);
});

test('server should mount the Satellite routes', async () => {
  const response = await fetch(
    `${baseUrl}/api/satellites/not-a-valid-uuid`
  );

  assert.equal(response.status, 400);
});

test('server should mount the Telemetry routes', async () => {
  const response = await fetch(
    `${baseUrl}/api/telemetry/not-a-valid-uuid`
  );

  assert.equal(response.status, 400);
});

test('server should mount the Message routes', async () => {
  const response = await fetch(
    `${baseUrl}/api/messages/beacon/not-a-valid-uuid`
  );

  assert.equal(response.status, 400);
});

test('server should mount the Message Status routes', async () => {
  const response = await fetch(
    `${baseUrl}/api/message-status/not-a-valid-uuid`
  );

  assert.equal(response.status, 400);
});

test('server should mount the Task routes', async () => {
  const response = await fetch(
    `${baseUrl}/api/tasks/obc-reset`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        beaconUid: 'not-a-valid-uuid',
      }),
    }
  );

  assert.equal(response.status, 400);
});

// =========================================
// MOCK OBC MESSAGE TESTS
// =========================================

test('mock OBC message endpoint should generate a mock downstream message', async () => {
  const response = await fetch(
    `${baseUrl}/api/test/mock-obc-message`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        beaconAlias: TEST_BEACON_ALIAS,
        beaconUid: TEST_BEACON_UID,
      }),
    }
  );

  assert.equal(response.status, 200);

  const body = await response.json();

  assert.equal(body.success, true);
  assert.equal(body.message, 'Mock OBC message generated.');
  assert.equal(body.deliveredTo, 0);

  assert.ok(body.data.uid);
  assert.equal(body.data.beacon_uid, TEST_BEACON_UID);
  assert.equal(body.data.direction, 'downstream');

  assert.equal(
    body.data.payload_string,
    'MOCK OBC MESSAGE: System check completed successfully.'
  );

  assert.equal(body.data.whole_crc_validated, true);
  assert.equal(body.data.current_node, 'mission_control');

  assert.equal(
    body.data.payload_length,
    Buffer.byteLength(body.data.payload_string, 'utf8')
  );

  assert.equal(body.data.mission_control_progress, 100);
  assert.equal(body.data.obc_progress, 100);
});

test('mock OBC message endpoint should reject a missing Beacon alias', async () => {
  const response = await fetch(
    `${baseUrl}/api/test/mock-obc-message`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        beaconUid: TEST_BEACON_UID,
      }),
    }
  );

  assert.equal(response.status, 400);
});

test('mock OBC message endpoint should reject an invalid Beacon UUID', async () => {
  const response = await fetch(
    `${baseUrl}/api/test/mock-obc-message`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        beaconAlias: TEST_BEACON_ALIAS,
        beaconUid: 'invalid-uuid',
      }),
    }
  );

  assert.equal(response.status, 400);
});

test('mock OBC message endpoint should reject an empty Beacon alias', async () => {
  const response = await fetch(
    `${baseUrl}/api/test/mock-obc-message`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        beaconAlias: '   ',
        beaconUid: TEST_BEACON_UID,
      }),
    }
  );

  assert.equal(response.status, 400);
});

test('mock OBC message endpoint should deliver messages to registered WebSocket subscribers', async () => {
  const deliveredMessages = [];

  const mockSocket = {
    readyState: WebSocket.OPEN,

    send(data) {
      deliveredMessages.push(JSON.parse(data));
    },
  };

  mockMessageSubscribers.set(
    TEST_BEACON_ALIAS,
    new Set([mockSocket])
  );

  try {
    const response = await fetch(
      `${baseUrl}/api/test/mock-obc-message`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          beaconAlias: TEST_BEACON_ALIAS,
          beaconUid: TEST_BEACON_UID,
        }),
      }
    );

    assert.equal(response.status, 200);

    const body = await response.json();

    assert.equal(body.deliveredTo, 1);
    assert.equal(deliveredMessages.length, 1);

    assert.deepEqual(deliveredMessages[0], {
      type: 'messages',
      beaconAlias: TEST_BEACON_ALIAS,
      data: [body.data],
    });
  } finally {
    mockMessageSubscribers.delete(TEST_BEACON_ALIAS);
  }
});

test('mock OBC message endpoint should not deliver messages to closed WebSocket subscribers', async () => {
  const deliveredMessages = [];

  const mockSocket = {
    readyState: WebSocket.CLOSED,

    send(data) {
      deliveredMessages.push(data);
    },
  };

  mockMessageSubscribers.set(
    TEST_BEACON_ALIAS,
    new Set([mockSocket])
  );

  try {
    const response = await fetch(
      `${baseUrl}/api/test/mock-obc-message`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          beaconAlias: TEST_BEACON_ALIAS,
          beaconUid: TEST_BEACON_UID,
        }),
      }
    );

    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.deliveredTo, 0);
    assert.equal(deliveredMessages.length, 0);
  } finally {
    mockMessageSubscribers.delete(TEST_BEACON_ALIAS);
  }
});

test('mock OBC message endpoint should be unavailable in production', async () => {
  const originalNodeEnv = process.env.NODE_ENV;

  process.env.NODE_ENV = 'production';

  try {
    const response = await fetch(
      `${baseUrl}/api/test/mock-obc-message`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          beaconAlias: TEST_BEACON_ALIAS,
          beaconUid: TEST_BEACON_UID,
        }),
      }
    );

    assert.equal(response.status, 404);

    const body = await response.json();

    assert.deepEqual(body, {
      success: false,
      message: 'API endpoint not found.',
    });
  } finally {
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
  }
});

// =========================================
// TELEMETRY WEBSOCKET TESTS
// =========================================

test('telemetry WebSocket should accept connections at /ws/telemetry', async () => {
  const socket = await connectWebSocket('/ws/telemetry');

  try {
    assert.equal(socket.readyState, WebSocket.OPEN);
  } finally {
    await closeWebSocket(socket);
  }
});

test('telemetry WebSocket should reject invalid JSON messages', async () => {
  const socket = await connectWebSocket('/ws/telemetry');

  try {
    const response = await sendAndReceive(socket, 'not-json');

    assert.deepEqual(response, {
      type: 'error',
      message: 'Invalid WebSocket message.',
    });
  } finally {
    await closeWebSocket(socket);
  }
});

test('telemetry WebSocket should reject invalid subscription requests', async () => {
  const socket = await connectWebSocket('/ws/telemetry');

  try {
    const response = await sendAndReceive(
      socket,
      JSON.stringify({
        type: 'subscribe',
        beaconUid: 'invalid-uuid',
      })
    );

    assert.deepEqual(response, {
      type: 'error',
      message: 'A valid telemetry subscription request is required.',
    });

    assert.equal(subscriptionMocks.telemetry.length, 0);
  } finally {
    await closeWebSocket(socket);
  }
});

test('telemetry WebSocket should start a valid subscription and forward telemetry', async () => {
  const socket = await connectWebSocket('/ws/telemetry');

  try {
    const response = await sendAndReceive(
      socket,
      JSON.stringify({
        type: 'subscribe',
        beaconUid: TEST_BEACON_UID,
      })
    );

    assert.deepEqual(response, {
      type: 'subscribed',
      beaconUid: TEST_BEACON_UID,
    });

    const subscription = subscriptionMocks.telemetry.at(-1);

    assert.equal(subscription.beaconUid, TEST_BEACON_UID);
    assert.equal(subscription.unsubscribed, false);

    const pendingMessage = receiveNextMessage(socket);

    const mockRecords = [
      {
        uid: 'telemetry-123',
        battery_remaining: 90,
      },
    ];

    subscription.onData(mockRecords);

    const telemetryMessage = await pendingMessage;

    assert.deepEqual(telemetryMessage, {
      type: 'telemetry',
      beaconUid: TEST_BEACON_UID,
      data: mockRecords,
    });
  } finally {
    await closeWebSocket(socket);
  }
});

test('telemetry WebSocket should replace an existing subscription when subscribing again', async () => {
  const socket = await connectWebSocket('/ws/telemetry');

  try {
    await sendAndReceive(
      socket,
      JSON.stringify({
        type: 'subscribe',
        beaconUid: TEST_BEACON_UID,
      })
    );

    const firstSubscription = subscriptionMocks.telemetry.at(-1);

    const secondBeaconUid =
      '223e4567-e89b-12d3-a456-426614174000';

    await sendAndReceive(
      socket,
      JSON.stringify({
        type: 'subscribe',
        beaconUid: secondBeaconUid,
      })
    );

    const secondSubscription = subscriptionMocks.telemetry.at(-1);

    assert.equal(firstSubscription.unsubscribed, true);
    assert.equal(secondSubscription.beaconUid, secondBeaconUid);
    assert.equal(secondSubscription.unsubscribed, false);
  } finally {
    await closeWebSocket(socket);
  }
});

test('telemetry WebSocket should clean up its subscription when disconnected', async () => {
  const socket = await connectWebSocket('/ws/telemetry');

  await sendAndReceive(
    socket,
    JSON.stringify({
      type: 'subscribe',
      beaconUid: TEST_BEACON_UID,
    })
  );

  const subscription = subscriptionMocks.telemetry.at(-1);

  await closeWebSocket(socket);

  await waitForCondition(() => subscription.unsubscribed);

  assert.equal(subscription.unsubscribed, true);
});

// =========================================
// MESSAGE WEBSOCKET TESTS
// =========================================

test('messages WebSocket should accept connections at /ws/messages', async () => {
  const socket = await connectWebSocket('/ws/messages');

  try {
    assert.equal(socket.readyState, WebSocket.OPEN);
  } finally {
    await closeWebSocket(socket);
  }
});

test('messages WebSocket should reject invalid JSON messages', async () => {
  const socket = await connectWebSocket('/ws/messages');

  try {
    const response = await sendAndReceive(socket, 'not-json');

    assert.deepEqual(response, {
      type: 'error',
      message: 'Invalid WebSocket message.',
    });
  } finally {
    await closeWebSocket(socket);
  }
});

test('messages WebSocket should reject invalid request objects', async () => {
  const socket = await connectWebSocket('/ws/messages');

  try {
    const response = await sendAndReceive(
      socket,
      JSON.stringify([])
    );

    assert.deepEqual(response, {
      type: 'error',
      message: 'Invalid WebSocket request.',
    });
  } finally {
    await closeWebSocket(socket);
  }
});

test('messages WebSocket should reject an invalid Beacon alias', async () => {
  const socket = await connectWebSocket('/ws/messages');

  try {
    const response = await sendAndReceive(
      socket,
      JSON.stringify({
        type: 'subscribe',
        beaconAlias: '   ',
      })
    );

    assert.deepEqual(response, {
      type: 'error',
      message: 'A valid Beacon alias is required.',
    });

    assert.equal(subscriptionMocks.messages.length, 0);
  } finally {
    await closeWebSocket(socket);
  }
});

test('messages WebSocket should subscribe to a Beacon and forward messages', async () => {
  const socket = await connectWebSocket('/ws/messages');

  try {
    const response = await sendAndReceive(
      socket,
      JSON.stringify({
        type: 'subscribe',
        beaconAlias: `  ${TEST_BEACON_ALIAS}  `,
      })
    );

    assert.deepEqual(response, {
      type: 'subscribed',
      beaconAlias: TEST_BEACON_ALIAS,
    });

    const subscription = subscriptionMocks.messages.at(-1);

    assert.equal(subscription.beaconAlias, TEST_BEACON_ALIAS);
    assert.equal(subscription.unsubscribed, false);

    // The server stores its own WebSocket connection, not the client socket.
    assert.equal(
      mockMessageSubscribers.get(TEST_BEACON_ALIAS).size,
      1
    );

    const pendingMessage = receiveNextMessage(socket);

    const mockMessages = [
      {
        uid: 'message-123',
        direction: 'downstream',
      },
    ];

    subscription.onData(mockMessages);

    const message = await pendingMessage;

    assert.deepEqual(message, {
      type: 'messages',
      beaconAlias: TEST_BEACON_ALIAS,
      data: mockMessages,
    });
  } finally {
    await closeWebSocket(socket);
  }
});

test('messages WebSocket should unsubscribe from a Beacon', async () => {
  const socket = await connectWebSocket('/ws/messages');

  try {
    await sendAndReceive(
      socket,
      JSON.stringify({
        type: 'subscribe',
        beaconAlias: TEST_BEACON_ALIAS,
      })
    );

    const subscription = subscriptionMocks.messages.at(-1);

    const response = await sendAndReceive(
      socket,
      JSON.stringify({
        type: 'unsubscribe',
        beaconAlias: TEST_BEACON_ALIAS,
      })
    );

    assert.deepEqual(response, {
      type: 'unsubscribed',
      beaconAlias: TEST_BEACON_ALIAS,
    });

    assert.equal(subscription.unsubscribed, true);

    assert.equal(
      mockMessageSubscribers.has(TEST_BEACON_ALIAS),
      false
    );
  } finally {
    await closeWebSocket(socket);
  }
});

test('messages WebSocket should replace an existing subscription for the same Beacon', async () => {
  const socket = await connectWebSocket('/ws/messages');

  try {
    await sendAndReceive(
      socket,
      JSON.stringify({
        type: 'subscribe',
        beaconAlias: TEST_BEACON_ALIAS,
      })
    );

    const firstSubscription = subscriptionMocks.messages.at(-1);

    await sendAndReceive(
      socket,
      JSON.stringify({
        type: 'subscribe',
        beaconAlias: TEST_BEACON_ALIAS,
      })
    );

    const secondSubscription = subscriptionMocks.messages.at(-1);

    assert.equal(firstSubscription.unsubscribed, true);
    assert.equal(secondSubscription.unsubscribed, false);

    assert.equal(
      mockMessageSubscribers.get(TEST_BEACON_ALIAS).size,
      1
    );
  } finally {
    await closeWebSocket(socket);
  }
});

test('messages WebSocket should reject unsupported subscription requests', async () => {
  const socket = await connectWebSocket('/ws/messages');

  try {
    const response = await sendAndReceive(
      socket,
      JSON.stringify({
        type: 'unknown',
      })
    );

    assert.deepEqual(response, {
      type: 'error',
      message: 'Invalid message subscription request.',
    });
  } finally {
    await closeWebSocket(socket);
  }
});

test('messages WebSocket should clean up subscriptions when disconnected', async () => {
  const socket = await connectWebSocket('/ws/messages');

  await sendAndReceive(
    socket,
    JSON.stringify({
      type: 'subscribe',
      beaconAlias: TEST_BEACON_ALIAS,
    })
  );

  const subscription = subscriptionMocks.messages.at(-1);

  assert.equal(
    mockMessageSubscribers.get(TEST_BEACON_ALIAS).size,
    1
  );

  await closeWebSocket(socket);

  await waitForCondition(
    () =>
      subscription.unsubscribed &&
      !mockMessageSubscribers.has(TEST_BEACON_ALIAS)
  );

  assert.equal(subscription.unsubscribed, true);
  assert.equal(mockMessageSubscribers.has(TEST_BEACON_ALIAS), false);
});

// =========================================
// TASK RESULT WEBSOCKET TESTS
// =========================================

test('messages WebSocket should reject an invalid task-result subscription alias', async () => {
  const socket = await connectWebSocket('/ws/messages');

  try {
    const response = await sendAndReceive(
      socket,
      JSON.stringify({
        type: 'subscribeTaskResults',
        beaconAlias: '',
      })
    );

    assert.deepEqual(response, {
      type: 'error',
      message: 'A valid Beacon alias is required for task results.',
    });

    assert.equal(subscriptionMocks.tasks.length, 0);
  } finally {
    await closeWebSocket(socket);
  }
});

test('messages WebSocket should subscribe to task results and forward records', async () => {
  const socket = await connectWebSocket('/ws/messages');

  try {
    const response = await sendAndReceive(
      socket,
      JSON.stringify({
        type: 'subscribeTaskResults',
        beaconAlias: TEST_BEACON_ALIAS,
      })
    );

    assert.deepEqual(response, {
      type: 'taskResultsSubscribed',
      beaconAlias: TEST_BEACON_ALIAS,
    });

    const subscription = subscriptionMocks.tasks.at(-1);

    assert.equal(subscription.beaconAlias, TEST_BEACON_ALIAS);
    assert.equal(subscription.unsubscribed, false);

    const pendingMessage = receiveNextMessage(socket);

    const mockResults = [
      {
        uid: 'task-result-123',
        operation_ID: 'operation-123',
        task_type: 'obc_reset',
      },
    ];

    subscription.onData(mockResults);

    const message = await pendingMessage;

    assert.deepEqual(message, {
      type: 'taskResults',
      beaconAlias: TEST_BEACON_ALIAS,
      data: mockResults,
    });
  } finally {
    await closeWebSocket(socket);
  }
});

test('messages WebSocket should unsubscribe from task results', async () => {
  const socket = await connectWebSocket('/ws/messages');

  try {
    await sendAndReceive(
      socket,
      JSON.stringify({
        type: 'subscribeTaskResults',
        beaconAlias: TEST_BEACON_ALIAS,
      })
    );

    const subscription = subscriptionMocks.tasks.at(-1);

    const response = await sendAndReceive(
      socket,
      JSON.stringify({
        type: 'unsubscribeTaskResults',
        beaconAlias: TEST_BEACON_ALIAS,
      })
    );

    assert.deepEqual(response, {
      type: 'taskResultsUnsubscribed',
      beaconAlias: TEST_BEACON_ALIAS,
    });

    assert.equal(subscription.unsubscribed, true);
  } finally {
    await closeWebSocket(socket);
  }
});

test('messages WebSocket should clean up task subscriptions when disconnected', async () => {
  const socket = await connectWebSocket('/ws/messages');

  await sendAndReceive(
    socket,
    JSON.stringify({
      type: 'subscribeTaskResults',
      beaconAlias: TEST_BEACON_ALIAS,
    })
  );

  const subscription = subscriptionMocks.tasks.at(-1);

  await closeWebSocket(socket);

  await waitForCondition(() => subscription.unsubscribed);

  assert.equal(subscription.unsubscribed, true);
});

// =========================================
// WEBSOCKET ERROR HANDLING TESTS
// =========================================

test('telemetry WebSocket should forward subscription errors to the frontend', async (t) => {
  const socket = await connectWebSocket('/ws/telemetry');

  const consoleMock = t.mock.method(console, 'error', () => {});

  try {
    await sendAndReceive(
      socket,
      JSON.stringify({
        type: 'subscribe',
        beaconUid: TEST_BEACON_UID,
      })
    );

    const subscription = subscriptionMocks.telemetry.at(-1);

    const pendingMessage = receiveNextMessage(socket);

    subscription.onError(new Error('ANT61 connection failed'));

    const response = await pendingMessage;

    assert.deepEqual(response, {
      type: 'error',
      message: 'Telemetry subscription failed.',
    });

    assert.equal(consoleMock.mock.callCount(), 1);
  } finally {
    await closeWebSocket(socket);
  }
});

test('messages WebSocket should forward message subscription errors to the frontend', async (t) => {
  const socket = await connectWebSocket('/ws/messages');

  const consoleMock = t.mock.method(console, 'error', () => {});

  try {
    await sendAndReceive(
      socket,
      JSON.stringify({
        type: 'subscribe',
        beaconAlias: TEST_BEACON_ALIAS,
      })
    );

    const subscription = subscriptionMocks.messages.at(-1);

    const pendingMessage = receiveNextMessage(socket);

    subscription.onError(new Error('ANT61 connection failed'));

    const response = await pendingMessage;

    assert.deepEqual(response, {
      type: 'error',
      beaconAlias: TEST_BEACON_ALIAS,
      message: 'Message subscription failed.',
    });

    assert.equal(consoleMock.mock.callCount(), 1);
  } finally {
    await closeWebSocket(socket);
  }
});

test('messages WebSocket should forward task-result subscription errors to the frontend', async (t) => {
  const socket = await connectWebSocket('/ws/messages');

  const consoleMock = t.mock.method(console, 'error', () => {});

  try {
    await sendAndReceive(
      socket,
      JSON.stringify({
        type: 'subscribeTaskResults',
        beaconAlias: TEST_BEACON_ALIAS,
      })
    );

    const subscription = subscriptionMocks.tasks.at(-1);

    const pendingMessage = receiveNextMessage(socket);

    subscription.onError(new Error('ANT61 task connection failed'));

    const response = await pendingMessage;

    assert.deepEqual(response, {
      type: 'error',
      beaconAlias: TEST_BEACON_ALIAS,
      subscription: 'taskResults',
      message: 'Task-result subscription failed.',
    });

    assert.equal(consoleMock.mock.callCount(), 1);
  } finally {
    await closeWebSocket(socket);
  }
});
