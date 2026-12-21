
const express = require('express');
const router = express.Router();

const telemetryController = require('../controllers/telemetryController');

// Latest location for all Beacons
router.get('/locations', telemetryController.getAllBeaconLocations);

// Telemetry history for one Beacon
router.get('/:beaconUid/history', telemetryController.getBeaconTelemetryHistory);

// Latest telemetry for one Beacon
router.get('/:beaconUid', telemetryController.getLatestBeaconTelemetry);

module.exports = router;
