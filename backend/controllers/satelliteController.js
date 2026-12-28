
/*
 * Handles HTTP requests and responses for Satellites.
 */

const satelliteService = require('../services/satelliteService');

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Retrieve all Satellites
async function getAllSatellites(req, res) {
  try {
    const satellites = await satelliteService.getSatellites();

    return res.status(200).json(satellites);
  } catch (error) {
    console.error('Error retrieving Satellites:', error);

    return res.status(500).json({
      message: 'Unable to retrieve Satellites.',
    });
  }
}

// Retrieve one Satellite using its UID
async function getSatelliteByUid(req, res) {
  try {
    const { satelliteUid } = req.params;

    if (!UUID_REGEX.test(satelliteUid || '')) {
      return res.status(400).json({
        message: 'A valid Satellite UID is required.',
      });
    }

    const satellite = await satelliteService.getSatelliteByUid(satelliteUid);

    if (!satellite) {
      return res.status(404).json({
        message: 'No Satellite was found with the provided UID.',
        satelliteUid,
      });
    }

    return res.status(200).json(satellite);
  } catch (error) {
    console.error('Error retrieving Satellite:', error);

    return res.status(500).json({
      message: 'Unable to retrieve Satellite.',
    });
  }
}

module.exports = {
  getAllSatellites,
  getSatelliteByUid,
};
