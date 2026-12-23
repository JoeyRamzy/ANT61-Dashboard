
const express = require('express');
const cors = require('cors');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { WebSocketServer, WebSocket } = require('ws');

const {
  subscribeToTelemetry,
} = require('./services/telemetrySubscriptionService');

const {
  subscribeToMessages,
} = require('./services/messageSubscriptionService');

const {
  subscribeToTaskResults,
} = require('./services/taskSubscriptionService');

// Load .env from the main project folder
require('dotenv').config({
  path: path.resolve(__dirname, '../.env'),
});

const app = express();
const PORT = process.env.PORT || 3001;

// =========================================
// HTTP SERVER
// =========================================

const server = http.createServer(app);

// Create WebSocket servers without directly attaching them to HTTP
const telemetryWss = new WebSocketServer({
  noServer: true,
});

const messagesWss = new WebSocketServer({
  noServer: true,
});

// =========================================
// MOCK MESSAGE SUBSCRIBER REGISTRY
// =========================================

// Tracks frontend connections subscribed to each Beacon.
// Used to deliver mock OBC messages during development.

const mockMessageSubscribers = new Map();

function addMockMessageSubscriber(beaconAlias, socket) {
  if (!mockMessageSubscribers.has(beaconAlias)) {
    mockMessageSubscribers.set(beaconAlias, new Set());
  }

  mockMessageSubscribers.get(beaconAlias).add(socket);
}

function removeMockMessageSubscriber(beaconAlias, socket) {
  const subscribers = mockMessageSubscribers.get(beaconAlias);

  if (!subscribers) return;

  subscribers.delete(socket);

  if (subscribers.size === 0) {
    mockMessageSubscribers.delete(beaconAlias);
  }
}

// =========================================
// WEBSOCKET CONNECTION ROUTING
// =========================================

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

    } else if (pathname === '/ws/messages') {
      messagesWss.handleUpgrade(request, socket, head, (ws) => {
        messagesWss.emit('connection', ws, request);
      });

    } else {
      socket.destroy();
    }

  } catch (error) {
    console.error('WebSocket upgrade error:', error);
    socket.destroy();
  }
});

// =========================================
// MIDDLEWARE
// =========================================

app.use(cors({
  origin: 'http://localhost:5173',
}));

app.use(express.json());

// =========================================
// API ROUTES
// =========================================

app.use('/api/beacons', require('./routes/beaconRoutes'));
app.use('/api/satellites', require('./routes/satelliteRoutes'));
app.use('/api/telemetry', require('./routes/telemetryRoutes'));
app.use('/api/messages', require('./routes/messageRoutes'));
app.use('/api/message-status', require('./routes/messageStatusRoutes'));

app.use('/api/tasks', require('./routes/taskRoutes'));

// =========================================
// MOCK OBC MESSAGE (DEVELOPMENT ONLY)
// =========================================

app.post('/api/test/mock-obc-message', (req, res) => {
  const { beaconAlias, beaconUid } = req.body;

  if (
    typeof beaconAlias !== 'string' ||
    !beaconAlias.trim() ||
    typeof beaconUid !== 'string' ||
    !beaconUid.trim()
  ) {
    return res.status(400).json({
      success: false,
      message: 'A Beacon alias and Beacon UID are required.',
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
    const response = JSON.stringify({
      type: 'messages',
      beaconAlias: alias,
      data: [mockMessage],
    });

    subscribers.forEach((socket) => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(response);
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

// =========================================
// HEALTH CHECK
// =========================================

app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    message: 'ANT61 backend is running!',
  });
});

// =========================================
// HANDLE UNKNOWN ROUTES
// =========================================

app.use((req, res) => {
  res.status(404).json({
    message: 'API endpoint not found.',
    path: req.originalUrl,
  });
});

// =========================================
// TELEMETRY WEBSOCKET
// =========================================

telemetryWss.on('connection', (socket) => {
  console.log('Frontend connected to telemetry WebSocket.');

  let unsubscribe = null;

  socket.on('message', (message) => {
    try {
      const request = JSON.parse(message.toString());

      if (request.type !== 'subscribe' || !request.beaconUid) {
        socket.send(JSON.stringify({
          type: 'error',
          message: 'Invalid subscription request.',
        }));

        return;
      }

      // Stop any existing subscription on this connection
      if (unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }

      console.log(
        `Starting telemetry subscription for Beacon: ${request.beaconUid}`
      );

      unsubscribe = subscribeToTelemetry(
        request.beaconUid,

        (records) => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({
              type: 'telemetry',
              beaconUid: request.beaconUid,
              data: records,
            }));
          }
        },

        (error) => {
          console.error('Telemetry subscription error:', error);

          if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({
              type: 'error',
              message: error.message || 'Telemetry subscription failed.',
            }));
          }
        }
      );

      socket.send(JSON.stringify({
        type: 'subscribed',
        beaconUid: request.beaconUid,
      }));

    } catch (error) {
      console.error('Invalid WebSocket message:', error);

      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
          type: 'error',
          message: 'Invalid WebSocket message.',
        }));
      }
    }
  });

  // Clean up the ANT61 subscription when frontend disconnects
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

// =========================================
// MESSAGE WEBSOCKET
// Supports multiple Beacon subscriptions
// and task-result subscriptions on one connection.
// =========================================

messagesWss.on('connection', (socket) => {
  console.log('Frontend connected to messages WebSocket.');

  // Store message subscriptions using Beacon alias as the key.
  const subscriptions = new Map();

  // Store task-result subscriptions using Beacon alias as the key.
  const taskSubscriptions = new Map();

  socket.on('message', (message) => {
    try {
      const request = JSON.parse(message.toString());

      // -------------------------------------
      // SUBSCRIBE TO A BEACON'S MESSAGES
      // -------------------------------------

      if (request.type === 'subscribe') {
        if (
          typeof request.beaconAlias !== 'string' ||
          !request.beaconAlias.trim()
        ) {
          socket.send(JSON.stringify({
            type: 'error',
            message: 'A valid Beacon alias is required.',
          }));

          return;
        }

        const beaconAlias = request.beaconAlias.trim();

        // Replace only the existing subscription for this Beacon.
        if (subscriptions.has(beaconAlias)) {
          subscriptions.get(beaconAlias)();
          subscriptions.delete(beaconAlias);

          removeMockMessageSubscriber(beaconAlias, socket);
        }

        // Register this frontend connection for mock messages.
        addMockMessageSubscriber(beaconAlias, socket);

        console.log(
          `Starting message subscription for Beacon: ${beaconAlias}`
        );

        const unsubscribe = subscribeToMessages(
          beaconAlias,

          (records) => {
            if (socket.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({
                type: 'messages',
                beaconAlias,
                data: records,
              }));
            }
          },

          (error) => {
            console.error(
              `Message subscription error for Beacon ${beaconAlias}:`,
              error
            );

            if (socket.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({
                type: 'error',
                beaconAlias,
                message: error.message || 'Message subscription failed.',
              }));
            }
          }
        );

        subscriptions.set(beaconAlias, unsubscribe);

        socket.send(JSON.stringify({
          type: 'subscribed',
          beaconAlias,
        }));

        return;
      }

      // -------------------------------------
      // UNSUBSCRIBE FROM A BEACON'S MESSAGES
      // -------------------------------------

      if (request.type === 'unsubscribe') {
        const beaconAlias = request.beaconAlias;

        if (subscriptions.has(beaconAlias)) {
          subscriptions.get(beaconAlias)();
          subscriptions.delete(beaconAlias);

          removeMockMessageSubscriber(beaconAlias, socket);

          console.log(
            `Stopped message subscription for Beacon: ${beaconAlias}`
          );
        }

        socket.send(JSON.stringify({
          type: 'unsubscribed',
          beaconAlias,
        }));

        return;
      }

      // -------------------------------------
      // SUBSCRIBE TO TASK RESULTS
      // -------------------------------------

      if (request.type === 'subscribeTaskResults') {
        if (
          typeof request.beaconAlias !== 'string' ||
          !request.beaconAlias.trim()
        ) {
          socket.send(JSON.stringify({
            type: 'error',
            message: 'A valid Beacon alias is required for task results.',
          }));

          return;
        }

        const beaconAlias = request.beaconAlias.trim();

        // Replace an existing task subscription for this Beacon.
        if (taskSubscriptions.has(beaconAlias)) {
          taskSubscriptions.get(beaconAlias)();
          taskSubscriptions.delete(beaconAlias);
        }

        console.log(
          `Starting task-result subscription for Beacon: ${beaconAlias}`
        );

        const unsubscribe = subscribeToTaskResults(
          beaconAlias,

          (records) => {
            if (socket.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({
                type: 'taskResults',
                beaconAlias,
                data: records,
              }));
            }
          },

          (error) => {
            console.error(
              `Task-result subscription error for Beacon ${beaconAlias}:`,
              error
            );

            if (socket.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({
                type: 'error',
                beaconAlias,
                subscription: 'taskResults',
                message: error.message || 'Task-result subscription failed.',
              }));
            }
          }
        );

        taskSubscriptions.set(beaconAlias, unsubscribe);

        socket.send(JSON.stringify({
          type: 'taskResultsSubscribed',
          beaconAlias,
        }));

        return;
      }

      // -------------------------------------
      // UNSUBSCRIBE FROM TASK RESULTS
      // -------------------------------------

      if (request.type === 'unsubscribeTaskResults') {
        const beaconAlias = request.beaconAlias;

        if (taskSubscriptions.has(beaconAlias)) {
          taskSubscriptions.get(beaconAlias)();
          taskSubscriptions.delete(beaconAlias);

          console.log(
            `Stopped task-result subscription for Beacon: ${beaconAlias}`
          );
        }

        socket.send(JSON.stringify({
          type: 'taskResultsUnsubscribed',
          beaconAlias,
        }));

        return;
      }

      // -------------------------------------
      // INVALID REQUEST
      // -------------------------------------

      socket.send(JSON.stringify({
        type: 'error',
        message: 'Invalid message subscription request.',
      }));

    } catch (error) {
      console.error('Invalid WebSocket message:', error);

      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
          type: 'error',
          message: 'Invalid WebSocket message.',
        }));
      }
    }
  });

  // -------------------------------------
  // CLEAN UP ALL SUBSCRIPTIONS
  // -------------------------------------

  socket.on('close', () => {
    // Clean up message subscriptions and mock registrations.
    subscriptions.forEach((unsubscribe, beaconAlias) => {
      removeMockMessageSubscriber(beaconAlias, socket);
      unsubscribe();
    });

    subscriptions.clear();

    // Clean up task-result subscriptions.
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

// =========================================
// START SERVER
// =========================================

server.listen(PORT, () => {
  console.log(`Backend running at http://localhost:${PORT}`);
  console.log(`Telemetry WebSocket: ws://localhost:${PORT}/ws/telemetry`);
  console.log(`Messages WebSocket: ws://localhost:${PORT}/ws/messages`);
});
