
const express = require('express');
const cors = require('cors');
const path = require('path');

// Load .env from the main project folder
require('dotenv').config({
  path: path.resolve(__dirname, '../.env'),
});

const app = express();
const PORT = process.env.PORT || 3001;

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

// Start server
app.listen(PORT, () => {
  console.log(`Backend running at http://localhost:${PORT}`);
});
