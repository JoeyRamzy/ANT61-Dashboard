
const { getANT61Token } = require('../services/authService');
const { sendGraphQLRequest } = require('../services/graphqlService');

// Retrieve all Beacons
async function getAllBeacons(req, res) {
  try {
    const jwt = await getANT61Token();

    const query = `
      query GetBeacons {
        beacon {
          uid
          alias
          status
          beacon_type
          hardware_id
          imei
          last_seen_at
          satellite_uid
          team_uid
          send_mode
          created_at
          updated_at
        }
      }
    `;

    const data = await sendGraphQLRequest(jwt, query);

    res.json(data.beacon || []);
  } catch (error) {
    console.error('Beacon retrieval error:', error.message);

    res.status(500).json({
      message: 'Unable to retrieve Beacons.',
      error: error.message,
    });
  }
}

// Retrieve one Beacon using its UID
async function getBeaconByUid(req, res) {
  try {
    const { beaconUid } = req.params;

    const jwt = await getANT61Token();

    const query = `
      query GetBeaconByUid($beaconUid: uuid!) {
        beacon(
          where: {
            uid: {
              _eq: $beaconUid
            }
          }
        ) {
          uid
          alias
          status
          beacon_type
          hardware_id
          imei
          last_seen_at
          satellite_uid
          team_uid
          send_mode
          created_at
          updated_at
        }
      }
    `;

    const data = await sendGraphQLRequest(jwt, query, {
      beaconUid,
    });

    const beacons = data.beacon || [];

    if (beacons.length === 0) {
      return res.status(404).json({
        message: 'No Beacon was found with the provided UID.',
        beaconUid,
      });
    }

    res.json(beacons[0]);
  } catch (error) {
    console.error('Beacon lookup error:', error.message);

    res.status(500).json({
      message: 'Unable to retrieve Beacon.',
      error: error.message,
    });
  }
}

module.exports = {
  getAllBeacons,
  getBeaconByUid,
};
