
const express = require('express');
const cors = require('cors');
const path = require('path');
const http = require('http');
const { WebSocketServer, WebSocket } = require('ws');

const {
  subscribeToTelemetry,
} = require('./services/telemetrySubscriptionService');

// Load .env from the main project folder
require('dotenv').config({
  path: path.resolve(__dirname, '../.env'),
});

const app = express();
const PORT = process.env.PORT || 3001;

// Create HTTP server
const server = http.createServer(app);

// Create WebSocket server for the React frontend
const telemetryWss = new WebSocketServer({
  server,
  path: '/ws/telemetry',
});

// Middleware
app.use(cors({
  origin: 'http://localhost:5173',
}));

app.use(express.json());

// API routes
app.use('/api/beacons', require('./routes/beaconRoutes'));
app.use('/api/satellites', require('./routes/satelliteRoutes'));
app.use('/api/telemetry', require('./routes/telemetryRoutes'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    message: 'ANT61 backend is running!',
  });
});

// Handle unknown routes
app.use((req, res) => {
  res.status(404).json({
    message: 'API endpoint not found.',
    path: req.originalUrl,
  });
});

// Handle frontend WebSocket connections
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
    console.error('Frontend WebSocket error:', error);
  });
});

// Start server
server.listen(PORT, () => {
  console.log(`Backend running at http://localhost:${PORT}`);
  console.log(`Telemetry WebSocket running at ws://localhost:${PORT}/ws/telemetry`);
});
