
/*
 * Tests for Task functionality.
 *
 * Covers:
 * - Task service GraphQL requests
 * - OBC Reset task creation
 * - Task controller validation and responses
 * - Task routes
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');

// =========================================
// SERVICE TESTS
// =========================================

test('sendOBCReset should successfully submit an OBC Reset task', async (t) => {
  const graphqlService = require('../services/graphqlService');
  const authService = require('../services/authService');

  const mockTaskUid = 'task-123';

  const tokenMock = t.mock.method(
    authService,
    'getANT61Token',
    async () => 'test-jwt-token'
  );

  const graphqlMock = t.mock.method(
    graphqlService,
    'sendGraphQLRequest',
    async () => ({
      insert_task_message: {
        returning: [
          {
            uid: mockTaskUid,
          },
        ],
      },
    })
  );

  delete require.cache[require.resolve('../services/taskService')];

  const { sendOBCReset } = require('../services/taskService');

  const result = await sendOBCReset(
    '123e4567-e89b-12d3-a456-426614174000'
  );

  assert.equal(result.taskUid, mockTaskUid);
  assert.equal(typeof result.operationId, 'string');
  assert.match(result.operationId, /^\d+$/);

  assert.equal(tokenMock.mock.callCount(), 1);
  assert.equal(graphqlMock.mock.callCount(), 1);

  const graphqlCall = graphqlMock.mock.calls[0].arguments;

  assert.equal(graphqlCall[0], 'test-jwt-token');

  assert.match(graphqlCall[1], /mutation SendOBCReset/);
  assert.match(graphqlCall[1], /insert_task_message/);
  assert.match(graphqlCall[1], /beacon_uid: \$beaconUid/);
  assert.match(graphqlCall[1], /operation_id: \$operationId/);
  assert.match(graphqlCall[1], /task_type: 11/);
  assert.match(graphqlCall[1], /returning\s*\{\s*uid\s*\}/);

  assert.equal(
    graphqlCall[2].beaconUid,
    '123e4567-e89b-12d3-a456-426614174000'
  );

  assert.equal(typeof graphqlCall[2].operationId, 'number');
  assert.ok(Number.isInteger(graphqlCall[2].operationId));
  assert.ok(graphqlCall[2].operationId > 0);
});

test('sendOBCReset should generate a new operation ID for each task', async (t) => {
  const graphqlService = require('../services/graphqlService');
  const authService = require('../services/authService');

  const operationIds = [];

  t.mock.method(
    authService,
    'getANT61Token',
    async () => 'test-jwt-token'
  );

  t.mock.method(
    graphqlService,
    'sendGraphQLRequest',
    async (token, query, variables) => {
      operationIds.push(variables.operationId);

      return {
        insert_task_message: {
          returning: [
            {
              uid: `task-${operationIds.length}`,
            },
          ],
        },
      };
    }
  );

  delete require.cache[require.resolve('../services/taskService')];

  const { sendOBCReset } = require('../services/taskService');

  await sendOBCReset('123e4567-e89b-12d3-a456-426614174000');
  await sendOBCReset('123e4567-e89b-12d3-a456-426614174000');

  assert.equal(operationIds.length, 2);

  assert.ok(Number.isInteger(operationIds[0]));
  assert.ok(Number.isInteger(operationIds[1]));

  assert.notEqual(operationIds[0], operationIds[1]);
});

test('sendOBCReset should throw an error when ANT61 does not return a Task UID', async (t) => {
  const graphqlService = require('../services/graphqlService');
  const authService = require('../services/authService');

  t.mock.method(
    authService,
    'getANT61Token',
    async () => 'test-jwt-token'
  );

  t.mock.method(
    graphqlService,
    'sendGraphQLRequest',
    async () => ({
      insert_task_message: {
        returning: [],
      },
    })
  );

  delete require.cache[require.resolve('../services/taskService')];

  const { sendOBCReset } = require('../services/taskService');

  await assert.rejects(
    () => sendOBCReset('123e4567-e89b-12d3-a456-426614174000'),
    {
      message: 'ANT61 did not return a Task UID.',
    }
  );
});

test('sendOBCReset should propagate GraphQL errors', async (t) => {
  const graphqlService = require('../services/graphqlService');
  const authService = require('../services/authService');

  t.mock.method(
    authService,
    'getANT61Token',
    async () => 'test-jwt-token'
  );

  t.mock.method(
    graphqlService,
    'sendGraphQLRequest',
    async () => {
      throw new Error('GraphQL request failed');
    }
  );

  delete require.cache[require.resolve('../services/taskService')];

  const { sendOBCReset } = require('../services/taskService');

  await assert.rejects(
    () => sendOBCReset('123e4567-e89b-12d3-a456-426614174000'),
    {
      message: 'GraphQL request failed',
    }
  );
});

test('sendOBCReset should propagate authentication errors', async (t) => {
  const authService = require('../services/authService');

  t.mock.method(
    authService,
    'getANT61Token',
    async () => {
      throw new Error('Authentication failed');
    }
  );

  delete require.cache[require.resolve('../services/taskService')];

  const { sendOBCReset } = require('../services/taskService');

  await assert.rejects(
    () => sendOBCReset('123e4567-e89b-12d3-a456-426614174000'),
    {
      message: 'Authentication failed',
    }
  );
});

// =========================================
// CONTROLLER TESTS
// =========================================

// Create a mock Express response object
function createMockResponse() {
  const res = {};

  res.statusCode = null;
  res.responseBody = null;

  res.status = function (code) {
    res.statusCode = code;
    return res;
  };

  res.json = function (body) {
    res.responseBody = body;
    return res;
  };

  return res;
}

// Load the controller after mocking its service dependency
function loadTaskController(t, mockImplementation) {
  const taskService = require('../services/taskService');

  const serviceMock = t.mock.method(
    taskService,
    'sendOBCReset',
    mockImplementation
  );

  delete require.cache[require.resolve('../controllers/taskController')];

  const controller = require('../controllers/taskController');

  return { controller, serviceMock };
}

test('resetOBC should successfully submit an OBC Reset task', async (t) => {
  const mockTask = {
    taskUid: 'task-123',
    operationId: '123456789',
  };

  const { controller, serviceMock } = loadTaskController(
    t,
    async () => mockTask
  );

  const req = {
    body: {
      beaconUid: '123e4567-e89b-12d3-a456-426614174000',
    },
  };

  const res = createMockResponse();

  await controller.resetOBC(req, res);

  assert.equal(res.statusCode, 201);

  assert.deepEqual(res.responseBody, {
    success: true,
    message: 'OBC Reset task successfully submitted.',
    data: mockTask,
  });

  assert.equal(serviceMock.mock.callCount(), 1);

  assert.equal(
    serviceMock.mock.calls[0].arguments[0],
    '123e4567-e89b-12d3-a456-426614174000'
  );
});

test('resetOBC should reject a missing Beacon UUID', async (t) => {
  const { controller, serviceMock } = loadTaskController(
    t,
    async () => ({ taskUid: 'task-123' })
  );

  const req = {
    body: {},
  };

  const res = createMockResponse();

  await controller.resetOBC(req, res);

  assert.equal(res.statusCode, 400);

  assert.deepEqual(res.responseBody, {
    success: false,
    message: 'A valid Beacon UUID is required.',
  });

  assert.equal(serviceMock.mock.callCount(), 0);
});

test('resetOBC should reject an empty Beacon UUID', async (t) => {
  const { controller, serviceMock } = loadTaskController(
    t,
    async () => ({ taskUid: 'task-123' })
  );

  const req = {
    body: {
      beaconUid: '',
    },
  };

  const res = createMockResponse();

  await controller.resetOBC(req, res);

  assert.equal(res.statusCode, 400);
  assert.equal(serviceMock.mock.callCount(), 0);
});

test('resetOBC should reject a non-string Beacon UUID', async (t) => {
  const { controller, serviceMock } = loadTaskController(
    t,
    async () => ({ taskUid: 'task-123' })
  );

  const req = {
    body: {
      beaconUid: 12345,
    },
  };

  const res = createMockResponse();

  await controller.resetOBC(req, res);

  assert.equal(res.statusCode, 400);
  assert.equal(serviceMock.mock.callCount(), 0);
});

test('resetOBC should reject an incorrectly formatted Beacon UUID', async (t) => {
  const { controller, serviceMock } = loadTaskController(
    t,
    async () => ({ taskUid: 'task-123' })
  );

  const req = {
    body: {
      beaconUid: 'not-a-valid-uuid',
    },
  };

  const res = createMockResponse();

  await controller.resetOBC(req, res);

  assert.equal(res.statusCode, 400);
  assert.equal(serviceMock.mock.callCount(), 0);
});

test('resetOBC should reject a UUID with an incorrect length', async (t) => {
  const { controller, serviceMock } = loadTaskController(
    t,
    async () => ({ taskUid: 'task-123' })
  );

  const req = {
    body: {
      beaconUid: '123e4567-e89b-12d3-a456-42661417400',
    },
  };

  const res = createMockResponse();

  await controller.resetOBC(req, res);

  assert.equal(res.statusCode, 400);
  assert.equal(serviceMock.mock.callCount(), 0);
});

test('resetOBC should return a 500 response when the task service fails', async (t) => {
  const { controller } = loadTaskController(
    t,
    async () => {
      throw new Error('ANT61 request failed');
    }
  );

  const consoleMock = t.mock.method(console, 'error', () => {});

  const req = {
    body: {
      beaconUid: '123e4567-e89b-12d3-a456-426614174000',
    },
  };

  const res = createMockResponse();

  await controller.resetOBC(req, res);

  assert.equal(res.statusCode, 500);

  assert.deepEqual(res.responseBody, {
    success: false,
    message: 'Failed to submit OBC Reset task.',
  });

  assert.equal(consoleMock.mock.callCount(), 1);
});

test('resetOBC should handle a missing request body', async (t) => {
  const { controller, serviceMock } = loadTaskController(
    t,
    async () => ({ taskUid: 'task-123' })
  );

  const req = {};

  const res = createMockResponse();

  await controller.resetOBC(req, res);

  assert.equal(res.statusCode, 400);

  assert.deepEqual(res.responseBody, {
    success: false,
    message: 'A valid Beacon UUID is required.',
  });

  assert.equal(serviceMock.mock.callCount(), 0);
});

// =========================================
// ROUTE TESTS
// =========================================

test('taskRoutes should register POST /obc-reset', () => {
  delete require.cache[require.resolve('../controllers/taskController')];
  delete require.cache[require.resolve('../routes/taskRoutes')];

  const router = require('../routes/taskRoutes');

  const route = router.stack.find(
    (layer) => layer.route && layer.route.path === '/obc-reset'
  );

  assert.ok(route, 'POST /obc-reset route should exist');

  assert.equal(route.route.methods.post, true);
  assert.equal(typeof route.route.stack[0].handle, 'function');
});
