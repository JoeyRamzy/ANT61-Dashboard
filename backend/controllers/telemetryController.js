
/*
 * Handles HTTP requests and responses for Beacon Telemetry operations.
 */

const telemetryService = require('../services/telemetryService');

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Retrieve the latest telemetry record for one Beacon
async function getLatestBeaconTelemetry(req, res) {
  try {
    const { beaconUid } = req.params;

    if (!UUID_REGEX.test(beaconUid || '')) {
      return res.status(400).json({
        message: 'A valid Beacon UID is required.',
      });
    }

    const records = await telemetryService.getTelemetryByBeacon(
      beaconUid,
      1
    );

    if (records.length === 0) {
      return res.status(404).json({
        message: 'No telemetry data was found for this Beacon.',
        beaconUid,
      });
    }

    return res.status(200).json(records[0]);
  } catch (error) {
    console.error('Error retrieving latest Beacon telemetry:', error);

    return res.status(500).json({
      message: 'Unable to retrieve Beacon telemetry.',
    });
  }
}

// Retrieve telemetry history for one Beacon
async function getBeaconTelemetryHistory(req, res) {
  try {
    const { beaconUid } = req.params;

    if (!UUID_REGEX.test(beaconUid || '')) {
      return res.status(400).json({
        message: 'A valid Beacon UID is required.',
      });
    }

    const requestedLimit = Number(req.query.limit);

    const limit = req.query.limit === undefined
      ? 20
      : Number.isInteger(requestedLimit)
        ? Math.min(Math.max(requestedLimit, 1), 100)
        : 20;

    const records = await telemetryService.getTelemetryByBeacon(
      beaconUid,
      limit
    );

    return res.status(200).json(records);
  } catch (error) {
    console.error('Error retrieving Beacon telemetry history:', error);

    return res.status(500).json({
      message: 'Unable to retrieve telemetry history.',
    });
  }
}

// Retrieve the latest locations for all Beacons
async function getAllBeaconLocations(req, res) {
  try {
    const locations = await telemetryService.getAllBeaconLocations();

    return res.status(200).json(locations);
  } catch (error) {
    console.error('Error retrieving Beacon locations:', error);

    return res.status(500).json({
      message: 'Unable to retrieve Beacon locations.',
    });
  }
}

module.exports = {
  getLatestBeaconTelemetry,
  getBeaconTelemetryHistory,
  getAllBeaconLocations,
};
