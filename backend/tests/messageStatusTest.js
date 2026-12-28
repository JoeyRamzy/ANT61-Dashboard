
/*
 * Tests for Message Status operations.
 *
 * Covers:
 * - Message Status Service
 * - Message Status Controller
 * - Message Status Routes
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');

const graphqlService = require('../services/graphqlService');
const authService = require('../services/authService');
const messageStatusService = require('../services/messageStatusService');
const messageStatusController = require('../controllers/messageStatusController');
const messageStatusRoutes = require('../routes/messageStatusRoutes');

const VALID_MESSAGE_UID = '123e4567-e89b-12d3-a456-426614174000';

const sampleHistory = [
  {
    message_uuid: VALID_MESSAGE_UID,
    happened_at: '2026-12-28T10:00:00.000Z',
    event_type: 'created',
    description: 'Message created',
    error_code: null,
    icd_payload: null,
    iridium_message_uuid: null,
    type_id: 1,
  },
  {
    message_uuid: VALID_MESSAGE_UID,
    happened_at: '2026-12-28T10:05:00.000Z',
    event_type: 'delivered',
    description: 'Message delivered',
    error_code: null,
    icd_payload: null,
    iridium_message_uuid: null,
    type_id: 2,
  },
];

const sampleAcknowledgement = {
  uid: '223e4567-e89b-12d3-a456-426614174000',
};

// =========================================
// SERVICE TESTS
// =========================================

function loadMessageStatusService(t, graphqlResponse) {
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

  const servicePath = require.resolve('../services/messageStatusService');

  delete require.cache[servicePath];

  const service = require('../services/messageStatusService');

  t.after(() => {
    delete require.cache[servicePath];
  });

  return service;
}

// -----------------------------------------
// Get Message Status History
// -----------------------------------------

test('Message Status Service - retrieves message event history', async (t) => {
  let receivedArgs;

  const service = loadMessageStatusService(t, (...args) => {
    receivedArgs = args;

    return {
      message_event: sampleHistory,
    };
  });

  const result = await service.getMessageStatusHistory(VALID_MESSAGE_UID);

  assert.deepEqual(result, sampleHistory);

  assert.equal(receivedArgs[0], 'test-jwt-token');

  const query = receivedArgs[1];

  assert.match(query, /query GetMessageEventHistory/);
  assert.match(query, /message_event/);
  assert.match(query, /message_uuid: \{ _eq: \$messageUid \}/);
  assert.match(query, /order_by/);
  assert.match(query, /happened_at: asc/);

  assert.match(query, /message_uuid/);
  assert.match(query, /happened_at/);
  assert.match(query, /event_type/);
  assert.match(query, /description/);
  assert.match(query, /error_code/);
  assert.match(query, /icd_payload/);
  assert.match(query, /iridium_message_uuid/);
  assert.match(query, /type_id/);

  assert.deepEqual(receivedArgs[2], {
    messageUid: VALID_MESSAGE_UID,
  });
});

test('Message Status Service - returns an empty array when no event history exists', async (t) => {
  const service = loadMessageStatusService(t, {
    message_event: null,
  });

  const result = await service.getMessageStatusHistory(VALID_MESSAGE_UID);

  assert.deepEqual(result, []);
});

test('Message Status Service - returns an empty array when message_event is missing', async (t) => {
  const service = loadMessageStatusService(t, {});

  const result = await service.getMessageStatusHistory(VALID_MESSAGE_UID);

  assert.deepEqual(result, []);
});

test('Message Status Service - propagates authentication errors when retrieving history', async (t) => {
  t.mock.method(authService, 'getANT61Token', async () => {
    throw new Error('Authentication failed');
  });

  const servicePath = require.resolve('../services/messageStatusService');

  delete require.cache[servicePath];

  const service = require('../services/messageStatusService');

  t.after(() => {
    delete require.cache[servicePath];
  });

  await assert.rejects(
    service.getMessageStatusHistory(VALID_MESSAGE_UID),
    /Authentication failed/
  );
});

test('Message Status Service - propagates GraphQL errors when retrieving history', async (t) => {
  const service = loadMessageStatusService(
    t,
    new Error('GraphQL request failed')
  );

  await assert.rejects(
    service.getMessageStatusHistory(VALID_MESSAGE_UID),
    /GraphQL request failed/
  );
});

// -----------------------------------------
// Acknowledge Message
// -----------------------------------------

test('Message Status Service - acknowledges a message successfully', async (t) => {
  let receivedArgs;

  const service = loadMessageStatusService(t, (...args) => {
    receivedArgs = args;

    return {
      insert_message_status_one: sampleAcknowledgement,
    };
  });

  const result = await service.acknowledgeMessage(VALID_MESSAGE_UID);

  assert.deepEqual(result, sampleAcknowledgement);

  assert.equal(receivedArgs[0], 'test-jwt-token');

  const query = receivedArgs[1];

  assert.match(query, /mutation AcknowledgeMessage/);
  assert.match(query, /insert_message_status_one/);
  assert.match(query, /message_uid: \$messageUid/);
  assert.match(query, /current_node: mission_control/);
  assert.match(query, /uid/);

  assert.deepEqual(receivedArgs[2], {
    messageUid: VALID_MESSAGE_UID,
  });
});

test('Message Status Service - throws an error when acknowledgement UID is missing', async (t) => {
  const service = loadMessageStatusService(t, {
    insert_message_status_one: null,
  });

  await assert.rejects(
    service.acknowledgeMessage(VALID_MESSAGE_UID),
    {
      message: 'ANT61 did not return an acknowledgement UID.',
    }
  );
});

test('Message Status Service - throws an error when acknowledgement response has no UID', async (t) => {
  const service = loadMessageStatusService(t, {
    insert_message_status_one: {},
  });

  await assert.rejects(
    service.acknowledgeMessage(VALID_MESSAGE_UID),
    {
      message: 'ANT61 did not return an acknowledgement UID.',
    }
  );
});

test('Message Status Service - propagates GraphQL errors when acknowledging a message', async (t) => {
  const service = loadMessageStatusService(
    t,
    new Error('Acknowledgement request failed')
  );

  await assert.rejects(
    service.acknowledgeMessage(VALID_MESSAGE_UID),
    /Acknowledgement request failed/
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
// Get Message Status History
// -----------------------------------------

test('Message Status Controller - retrieves history successfully', async (t) => {
  t.mock.method(
    messageStatusService,
    'getMessageStatusHistory',
    async () => sampleHistory
  );

  const req = {
    params: {
      messageUid: VALID_MESSAGE_UID,
    },
  };

  const res = createMockResponse();

  await messageStatusController.getMessageStatusHistory(req, res);

  assert.equal(res.statusCode, 200);

  assert.deepEqual(res.body, {
    success: true,
    data: sampleHistory,
  });
});

test('Message Status Controller - rejects an invalid Message UID when retrieving history', async (t) => {
  const serviceMock = t.mock.method(
    messageStatusService,
    'getMessageStatusHistory',
    async () => sampleHistory
  );

  const req = {
    params: {
      messageUid: 'invalid-uid',
    },
  };

  const res = createMockResponse();

  await messageStatusController.getMessageStatusHistory(req, res);

  assert.equal(res.statusCode, 400);

  assert.deepEqual(res.body, {
    message: 'A valid Message UID is required.',
  });

  assert.equal(serviceMock.mock.callCount(), 0);
});

test('Message Status Controller - rejects a missing Message UID when retrieving history', async (t) => {
  const serviceMock = t.mock.method(
    messageStatusService,
    'getMessageStatusHistory',
    async () => sampleHistory
  );

  const req = {
    params: {},
  };

  const res = createMockResponse();

  await messageStatusController.getMessageStatusHistory(req, res);

  assert.equal(res.statusCode, 400);

  assert.deepEqual(res.body, {
    message: 'A valid Message UID is required.',
  });

  assert.equal(serviceMock.mock.callCount(), 0);
});

test('Message Status Controller - handles service errors when retrieving history', async (t) => {
  t.mock.method(console, 'error', () => {});

  t.mock.method(
    messageStatusService,
    'getMessageStatusHistory',
    async () => {
      throw new Error('Database error');
    }
  );

  const req = {
    params: {
      messageUid: VALID_MESSAGE_UID,
    },
  };

  const res = createMockResponse();

  await messageStatusController.getMessageStatusHistory(req, res);

  assert.equal(res.statusCode, 500);

  assert.deepEqual(res.body, {
    success: false,
    message: 'Failed to retrieve Message Status history.',
  });
});

// -----------------------------------------
// Acknowledge Message
// -----------------------------------------

test('Message Status Controller - acknowledges a message successfully', async (t) => {
  let receivedUid;

  t.mock.method(
    messageStatusService,
    'acknowledgeMessage',
    async (messageUid) => {
      receivedUid = messageUid;

      return sampleAcknowledgement;
    }
  );

  const req = {
    params: {
      messageUid: VALID_MESSAGE_UID,
    },
  };

  const res = createMockResponse();

  await messageStatusController.acknowledgeMessage(req, res);

  assert.equal(receivedUid, VALID_MESSAGE_UID);
  assert.equal(res.statusCode, 201);

  assert.deepEqual(res.body, {
    success: true,
    message: 'Message receipt successfully acknowledged.',
    data: sampleAcknowledgement,
  });
});

test('Message Status Controller - rejects an invalid Message UID when acknowledging', async (t) => {
  const serviceMock = t.mock.method(
    messageStatusService,
    'acknowledgeMessage',
    async () => sampleAcknowledgement
  );

  const req = {
    params: {
      messageUid: 'not-a-valid-uuid',
    },
  };

  const res = createMockResponse();

  await messageStatusController.acknowledgeMessage(req, res);

  assert.equal(res.statusCode, 400);

  assert.deepEqual(res.body, {
    message: 'A valid Message UID is required.',
  });

  assert.equal(serviceMock.mock.callCount(), 0);
});

test('Message Status Controller - rejects a missing Message UID when acknowledging', async (t) => {
  const serviceMock = t.mock.method(
    messageStatusService,
    'acknowledgeMessage',
    async () => sampleAcknowledgement
  );

  const req = {
    params: {},
  };

  const res = createMockResponse();

  await messageStatusController.acknowledgeMessage(req, res);

  assert.equal(res.statusCode, 400);

  assert.deepEqual(res.body, {
    message: 'A valid Message UID is required.',
  });

  assert.equal(serviceMock.mock.callCount(), 0);
});

test('Message Status Controller - handles service errors when acknowledging', async (t) => {
  t.mock.method(console, 'error', () => {});

  t.mock.method(
    messageStatusService,
    'acknowledgeMessage',
    async () => {
      throw new Error('Acknowledgement failed');
    }
  );

  const req = {
    params: {
      messageUid: VALID_MESSAGE_UID,
    },
  };

  const res = createMockResponse();

  await messageStatusController.acknowledgeMessage(req, res);

  assert.equal(res.statusCode, 500);

  assert.deepEqual(res.body, {
    success: false,
    message: 'Failed to acknowledge Message receipt.',
  });
});

// =========================================
// ROUTE TESTS
// =========================================

function getRegisteredRoutes() {
  return messageStatusRoutes.stack
    .filter((layer) => layer.route)
    .map((layer) => ({
      path: layer.route.path,
      methods: layer.route.methods,
    }));
}

test('Message Status Routes - registers GET /:messageUid', () => {
  const routes = getRegisteredRoutes();

  assert.ok(
    routes.some(
      (route) =>
        route.path === '/:messageUid' &&
        route.methods.get === true
    )
  );
});

test('Message Status Routes - registers POST /:messageUid/acknowledge', () => {
  const routes = getRegisteredRoutes();

  assert.ok(
    routes.some(
      (route) =>
        route.path === '/:messageUid/acknowledge' &&
        route.methods.post === true
    )
  );
});
