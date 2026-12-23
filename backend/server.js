
const express = require('express');
const cors = require('cors');
const path = require('path');
const http = require('http');
const { WebSocketServer, WebSocket } = require('ws');

const {
  subscribeToTelemetry,
} = require('./services/telemetrySubscriptionService');

const {
  subscribeToMessages,
} = require('./services/messageSubscriptionService');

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
// on one frontend WebSocket connection.
// =========================================

messagesWss.on('connection', (socket) => {
  console.log('Frontend connected to messages WebSocket.');

  // Store subscriptions using Beacon alias as the key.
  const subscriptions = new Map();

  socket.on('message', (message) => {
    try {
      const request = JSON.parse(message.toString());

      // -------------------------------------
      // SUBSCRIBE TO A BEACON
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
        }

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
      // UNSUBSCRIBE FROM A BEACON
      // -------------------------------------

      if (request.type === 'unsubscribe') {
        const beaconAlias = request.beaconAlias;

        if (subscriptions.has(beaconAlias)) {
          subscriptions.get(beaconAlias)();
          subscriptions.delete(beaconAlias);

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
    subscriptions.forEach((unsubscribe) => {
      unsubscribe();
    });

    subscriptions.clear();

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
