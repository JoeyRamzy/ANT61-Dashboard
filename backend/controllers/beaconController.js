
/*
 * Handles HTTP requests and responses for Beacons.
 */

const beaconService = require('../services/beaconService');

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Retrieve all Beacons
async function getAllBeacons(req, res) {
  try {
    const beacons = await beaconService.getBeacons();

    return res.status(200).json(beacons);
  } catch (error) {
    console.error('Error retrieving Beacons:', error);

    return res.status(500).json({
      message: 'Unable to retrieve Beacons.',
    });
  }
}

// Retrieve one Beacon using its UID
async function getBeaconByUid(req, res) {
  try {
    const { beaconUid } = req.params;

    if (!UUID_REGEX.test(beaconUid || '')) {
      return res.status(400).json({
        message: 'A valid Beacon UID is required.',
      });
    }

    const beacon = await beaconService.getBeaconByUid(beaconUid);

    if (!beacon) {
      return res.status(404).json({
        message: 'No Beacon was found with the provided UID.',
        beaconUid,
      });
    }

    return res.status(200).json(beacon);
  } catch (error) {
    console.error('Error retrieving Beacon:', error);

    return res.status(500).json({
      message: 'Unable to retrieve Beacon.',
    });
  }
}

module.exports = {
  getAllBeacons,
  getBeaconByUid,
};
