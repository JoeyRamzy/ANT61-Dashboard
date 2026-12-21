
const { getANT61Token } = require('../services/authService');
const { sendGraphQLRequest } = require('../services/graphqlService');

// Retrieve all Satellites
async function getAllSatellites(req, res) {
  try {
    const jwt = await getANT61Token();

    const query = `
      query GetSatellites {
        satellite {
          uid
          name
          status
          team_uid
          launch_date
          launch_location
          launch_permit_date
          orbit_p_altitude
          orbit_p_anode
          orbit_p_apogee
          orbit_p_inclination
          orbit_p_missionDuration
          orbit_p_perigee
          satcat_id
        }
      }
    `;

    const data = await sendGraphQLRequest(jwt, query);

    const satellites = data.satellite || [];

    console.log(`Retrieved ${satellites.length} Satellites.`);

    res.json(satellites);
  } catch (error) {
    console.error('Satellite retrieval error:', error.message);

    res.status(500).json({
      message: 'Unable to retrieve Satellites.',
      error: error.message,
    });
  }
}

// Retrieve one Satellite using its UID
async function getSatelliteByUid(req, res) {
  try {
    const { satelliteUid } = req.params;

    const jwt = await getANT61Token();

    const query = `
      query GetSatelliteByUid($satelliteUid: uuid!) {
        satellite(
          where: {
            uid: {
              _eq: $satelliteUid
            }
          }
        ) {
          uid
          name
          status
          team_uid
          launch_date
          launch_location
          launch_permit_date
          orbit_p_altitude
          orbit_p_anode
          orbit_p_apogee
          orbit_p_inclination
          orbit_p_missionDuration
          orbit_p_perigee
          satcat_id
        }
      }
    `;

    const data = await sendGraphQLRequest(jwt, query, {
      satelliteUid,
    });

    const satellites = data.satellite || [];

    if (satellites.length === 0) {
      return res.status(404).json({
        message: 'No Satellite was found with the provided UID.',
        satelliteUid,
      });
    }

    res.json(satellites[0]);
  } catch (error) {
    console.error('Satellite lookup error:', error.message);

    res.status(500).json({
      message: 'Unable to retrieve Satellite.',
      error: error.message,
    });
  }
}

module.exports = {
  getAllSatellites,
  getSatelliteByUid,
};
