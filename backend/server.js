
/**
 * Configures the Express API, WebSocket connections and ANT61 subscriptions.
 */

require('dotenv').config({
  path: require('path').resolve(__dirname, '../.env'),
});

const express = require('express');
const cors = require('cors');
const http = require('http');
const crypto = require('crypto');
const { WebSocketServer, WebSocket } = require('ws');

const { subscribeToTelemetry } = require('./services/telemetrySubscriptionService');
const { subscribeToMessages } = require('./services/messageSubscriptionService');
const { subscribeToTaskResults } = require('./services/taskSubscriptionService');

const beaconRoutes = require('./routes/beaconRoutes');
const satelliteRoutes = require('./routes/satelliteRoutes');
const telemetryRoutes = require('./routes/telemetryRoutes');
const messageRoutes = require('./routes/messageRoutes');
const messageStatusRoutes = require('./routes/messageStatusRoutes');
const taskRoutes = require('./routes/taskRoutes');

const app = express();
const PORT = process.env.PORT || 3001;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

const server = http.createServer(app);

// Create WebSocket servers without directly attaching them to HTTP
const telemetryWss = new WebSocketServer({
  noServer: true,
});

const messagesWss = new WebSocketServer({
  noServer: true,
});

// Tracks frontend connections subscribed to each Beacon.
// Used to deliver mock OBC messages during development.

const mockMessageSubscribers = new Map();

// Validate Beacon UUIDs before starting telemetry subscriptions
function isValidUuid(value) {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

// Validate Beacon aliases before starting subscriptions
function isValidBeaconAlias(value) {
  return typeof value === 'string' && Boolean(value.trim());
}

// Send a JSON message to an open WebSocket connection
function sendSocketMessage(socket, data) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(data));
  }
}

// Register a frontend connection for mock messages
function addMockMessageSubscriber(beaconAlias, socket) {
  if (!mockMessageSubscribers.has(beaconAlias)) {
    mockMessageSubscribers.set(beaconAlias, new Set());
  }

  mockMessageSubscribers.get(beaconAlias).add(socket);
}

// Remove a frontend connection from the mock subscriber registry
function removeMockMessageSubscriber(beaconAlias, socket) {
  const subscribers = mockMessageSubscribers.get(beaconAlias);

  if (!subscribers) return;

  subscribers.delete(socket);

  if (subscribers.size === 0) {
    mockMessageSubscribers.delete(beaconAlias);
  }
}

// Route incoming WebSocket connections
server.on('upgrade', (request, socket, head) => {
  try {
    const pathname = new URL(
      request.url,
      'http://localhost'
    ).pathname;

    if (pathname === '/ws/telemetry') {
      telemetryWss.handleUpgrade(request, socket, head, (ws) => {
        telemetryWss.emit('connection', ws, request);
      });

      return;
    }

    if (pathname === '/ws/messages') {
      messagesWss.handleUpgrade(request, socket, head, (ws) => {
        messagesWss.emit('connection', ws, request);
      });

      return;
    }

    socket.destroy();
  } catch (error) {
    console.error('WebSocket upgrade error:', error);
    socket.destroy();
  }
});

// Configure middleware
app.use(cors({
  origin: FRONTEND_URL,
}));

app.use(express.json());

// Register API routes
app.use('/api/beacons', beaconRoutes);
app.use('/api/satellites', satelliteRoutes);
app.use('/api/telemetry', telemetryRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/message-status', messageStatusRoutes);
app.use('/api/tasks', taskRoutes);

// Generate a mock downstream message for development and testing
app.post('/api/test/mock-obc-message', (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(404).json({
      success: false,
      message: 'API endpoint not found.',
    });
  }

  const { beaconAlias, beaconUid } = req.body || {};

  if (
    !isValidBeaconAlias(beaconAlias) ||
    !isValidUuid(beaconUid)
  ) {
    return res.status(400).json({
      success: false,
      message: 'A valid Beacon alias and Beacon UUID are required.',
    });
  }

  const alias = beaconAlias.trim();
  const uid = beaconUid.trim();

  const messageUid = crypto.randomUUID();
  const now = new Date().toISOString();

  const payload =
    'MOCK OBC MESSAGE: System check completed successfully.';

  const mockMessage = {
    uid: messageUid,
    created_at: now,
    updated_at: now,
    beacon_uid: uid,

    custom_id: `MOCK-${Date.now()}`,

    direction: 'downstream',

    payload_crc: null,
    payload_length: Buffer.byteLength(payload, 'utf8'),
    payload_string: payload,
    payload_bytes: null,

    whole_crc_validated: true,

    duplicate_amount: 0,
    killed: false,

    current_node: 'mission_control',

    mission_control_progress: 100,
    ant61_cloud_progress: 100,
    relay_ground_station_progress: 100,
    relay_constellation_progress: 100,
    beacon_node_progress: 100,
    obc_progress: 100,
  };

  const subscribers = mockMessageSubscribers.get(alias);

  let deliveredTo = 0;

  if (subscribers) {
    const response = {
      type: 'messages',
      beaconAlias: alias,
      data: [mockMessage],
    };

    subscribers.forEach((socket) => {
      if (socket.readyState === WebSocket.OPEN) {
        sendSocketMessage(socket, response);
        deliveredTo++;
      }
    });
  }

  console.log('Mock OBC message generated:', {
    messageUid,
    beaconAlias: alias,
    beaconUid: uid,
    deliveredTo,
  });

  return res.json({
    success: true,
    message: 'Mock OBC message generated.',
    data: mockMessage,
    deliveredTo,
  });
});

// Check whether the backend is running
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    message: 'ANT61 backend is running!',
  });
});

// Handle unknown API routes
app.use((req, res) => {
  res.status(404).json({
    message: 'API endpoint not found.',
    path: req.originalUrl,
  });
});

// Handle telemetry WebSocket connections
telemetryWss.on('connection', (socket) => {
  console.log('Frontend connected to telemetry WebSocket.');

  let unsubscribe = null;

  socket.on('message', (message) => {
    let request;

    try {
      request = JSON.parse(message.toString());
    } catch (error) {
      sendSocketMessage(socket, {
        type: 'error',
        message: 'Invalid WebSocket message.',
      });

      return;
    }

    if (
      !request ||
      request.type !== 'subscribe' ||
      !isValidUuid(request.beaconUid)
    ) {
      sendSocketMessage(socket, {
        type: 'error',
        message: 'A valid telemetry subscription request is required.',
      });

      return;
    }

    const beaconUid = request.beaconUid;

    // Stop any existing subscription on this connection
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }

    try {
      console.log(
        `Starting telemetry subscription for Beacon: ${beaconUid}`
      );

      unsubscribe = subscribeToTelemetry(
        beaconUid,

        (records) => {
          sendSocketMessage(socket, {
            type: 'telemetry',
            beaconUid,
            data: records,
          });
        },

        (error) => {
          console.error('Telemetry subscription error:', error);

          sendSocketMessage(socket, {
            type: 'error',
            message: 'Telemetry subscription failed.',
          });
        }
      );

      sendSocketMessage(socket, {
        type: 'subscribed',
        beaconUid,
      });
    } catch (error) {
      console.error('Unable to start telemetry subscription:', error);

      sendSocketMessage(socket, {
        type: 'error',
        message: 'Unable to start telemetry subscription.',
      });
    }
  });

  // Clean up the ANT61 subscription when the frontend disconnects
  socket.on('close', () => {
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }

    console.log('Frontend disconnected from telemetry WebSocket.');
  });

  socket.on('error', (error) => {
    console.error('Frontend telemetry WebSocket error:', error);
  });
});

// Handle message and task-result WebSocket connections
messagesWss.on('connection', (socket) => {
  console.log('Frontend connected to messages WebSocket.');

  // Store message subscriptions using Beacon alias as the key
  const subscriptions = new Map();

  // Store task-result subscriptions using Beacon alias as the key
  const taskSubscriptions = new Map();

  socket.on('message', (message) => {
    let request;

    try {
      request = JSON.parse(message.toString());
    } catch (error) {
      sendSocketMessage(socket, {
        type: 'error',
        message: 'Invalid WebSocket message.',
      });

      return;
    }

    if (!request || typeof request !== 'object' || Array.isArray(request)) {
      sendSocketMessage(socket, {
        type: 'error',
        message: 'Invalid WebSocket request.',
      });

      return;
    }

    // Subscribe to a Beacon's downstream messages
    if (request.type === 'subscribe') {
      if (!isValidBeaconAlias(request.beaconAlias)) {
        sendSocketMessage(socket, {
          type: 'error',
          message: 'A valid Beacon alias is required.',
        });

        return;
      }

      const beaconAlias = request.beaconAlias.trim();

      // Replace only the existing subscription for this Beacon
      if (subscriptions.has(beaconAlias)) {
        subscriptions.get(beaconAlias)();
        subscriptions.delete(beaconAlias);

        removeMockMessageSubscriber(beaconAlias, socket);
      }

      try {
        console.log(
          `Starting message subscription for Beacon: ${beaconAlias}`
        );

        const unsubscribe = subscribeToMessages(
          beaconAlias,

          (records) => {
            sendSocketMessage(socket, {
              type: 'messages',
              beaconAlias,
              data: records,
            });
          },

          (error) => {
            console.error(
              `Message subscription error for Beacon ${beaconAlias}:`,
              error
            );

            sendSocketMessage(socket, {
              type: 'error',
              beaconAlias,
              message: 'Message subscription failed.',
            });
          }
        );

        subscriptions.set(beaconAlias, unsubscribe);

        // Register only after the subscription has been created
        addMockMessageSubscriber(beaconAlias, socket);

        sendSocketMessage(socket, {
          type: 'subscribed',
          beaconAlias,
        });
      } catch (error) {
        console.error(
          `Unable to start message subscription for Beacon ${beaconAlias}:`,
          error
        );

        removeMockMessageSubscriber(beaconAlias, socket);

        sendSocketMessage(socket, {
          type: 'error',
          beaconAlias,
          message: 'Unable to start message subscription.',
        });
      }

      return;
    }

    // Unsubscribe from a Beacon's messages
    if (request.type === 'unsubscribe') {
      if (!isValidBeaconAlias(request.beaconAlias)) {
        sendSocketMessage(socket, {
          type: 'error',
          message: 'A valid Beacon alias is required.',
        });

        return;
      }

      const beaconAlias = request.beaconAlias.trim();

      if (subscriptions.has(beaconAlias)) {
        subscriptions.get(beaconAlias)();
        subscriptions.delete(beaconAlias);

        removeMockMessageSubscriber(beaconAlias, socket);

        console.log(
          `Stopped message subscription for Beacon: ${beaconAlias}`
        );
      }

      sendSocketMessage(socket, {
        type: 'unsubscribed',
        beaconAlias,
      });

      return;
    }

    // Subscribe to task results for a Beacon
    if (request.type === 'subscribeTaskResults') {
      if (!isValidBeaconAlias(request.beaconAlias)) {
        sendSocketMessage(socket, {
          type: 'error',
          message: 'A valid Beacon alias is required for task results.',
        });

        return;
      }

      const beaconAlias = request.beaconAlias.trim();

      // Replace an existing task subscription for this Beacon
      if (taskSubscriptions.has(beaconAlias)) {
        taskSubscriptions.get(beaconAlias)();
        taskSubscriptions.delete(beaconAlias);
      }

      try {
        console.log(
          `Starting task-result subscription for Beacon: ${beaconAlias}`
        );

        const unsubscribe = subscribeToTaskResults(
          beaconAlias,

          (records) => {
            sendSocketMessage(socket, {
              type: 'taskResults',
              beaconAlias,
              data: records,
            });
          },

          (error) => {
            console.error(
              `Task-result subscription error for Beacon ${beaconAlias}:`,
              error
            );

            sendSocketMessage(socket, {
              type: 'error',
              beaconAlias,
              subscription: 'taskResults',
              message: 'Task-result subscription failed.',
            });
          }
        );

        taskSubscriptions.set(beaconAlias, unsubscribe);

        sendSocketMessage(socket, {
          type: 'taskResultsSubscribed',
          beaconAlias,
        });
      } catch (error) {
        console.error(
          `Unable to start task-result subscription for Beacon ${beaconAlias}:`,
          error
        );

        sendSocketMessage(socket, {
          type: 'error',
          beaconAlias,
          subscription: 'taskResults',
          message: 'Unable to start task-result subscription.',
        });
      }

      return;
    }

    // Unsubscribe from task results
    if (request.type === 'unsubscribeTaskResults') {
      if (!isValidBeaconAlias(request.beaconAlias)) {
        sendSocketMessage(socket, {
          type: 'error',
          message: 'A valid Beacon alias is required for task results.',
        });

        return;
      }

      const beaconAlias = request.beaconAlias.trim();

      if (taskSubscriptions.has(beaconAlias)) {
        taskSubscriptions.get(beaconAlias)();
        taskSubscriptions.delete(beaconAlias);

        console.log(
          `Stopped task-result subscription for Beacon: ${beaconAlias}`
        );
      }

      sendSocketMessage(socket, {
        type: 'taskResultsUnsubscribed',
        beaconAlias,
      });

      return;
    }

    // Handle unsupported WebSocket requests
    sendSocketMessage(socket, {
      type: 'error',
      message: 'Invalid message subscription request.',
    });
  });

  // Clean up all subscriptions when the frontend disconnects
  socket.on('close', () => {
    subscriptions.forEach((unsubscribe, beaconAlias) => {
      removeMockMessageSubscriber(beaconAlias, socket);
      unsubscribe();
    });

    subscriptions.clear();

    taskSubscriptions.forEach((unsubscribe) => {
      unsubscribe();
    });

    taskSubscriptions.clear();

    console.log('Frontend disconnected from messages WebSocket.');
  });

  socket.on('error', (error) => {
    console.error('Frontend messages WebSocket error:', error);
  });
});

// Start the backend server
function startServer() {
  return server.listen(PORT, () => {
    console.log(`Backend running at http://localhost:${PORT}`);
    console.log(`Telemetry WebSocket: ws://localhost:${PORT}/ws/telemetry`);
    console.log(`Messages WebSocket: ws://localhost:${PORT}/ws/messages`);
  });
}

// Start automatically only when this file is run directly
if (require.main === module) {
  startServer();
}

module.exports = {
  app,
  server,
  startServer,
  mockMessageSubscribers,
};
