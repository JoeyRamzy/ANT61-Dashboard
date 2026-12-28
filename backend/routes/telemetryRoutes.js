
/*
 * Defines API routes for Beacon Telemetry operations.
 */

const express = require('express');
const router = express.Router();

const telemetryController = require('../controllers/telemetryController');

// Retrieve latest locations for all Beacons
router.get('/locations', telemetryController.getAllBeaconLocations);

// Retrieve telemetry history for one Beacon
router.get('/:beaconUid/history', telemetryController.getBeaconTelemetryHistory);

// Retrieve latest telemetry for one Beacon
router.get('/:beaconUid', telemetryController.getLatestBeaconTelemetry);

module.exports = router;
