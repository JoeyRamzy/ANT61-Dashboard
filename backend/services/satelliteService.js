
/*
 * Handles Satellite operations through the ANT61 GraphQL API.
 */

const { sendGraphQLRequest } = require('./graphqlService');
const { getANT61Token } = require('./authService');

// Retrieve all Satellites
async function getSatellites() {
  const query = `
    query GetSatellites {
      satellite {
        uid
        created_at
        updated_at
        name
        launch_date
        launch_location
        launch_permit_date
        satcat_id
        status
        team_uid
        orbit_p_altitude
        orbit_p_anode
        orbit_p_apogee
        orbit_p_inclination
        orbit_p_missionDuration
        orbit_p_perigee
      }
    }
  `;

  const data = await sendGraphQLRequest(
    await getANT61Token(),
    query
  );

  return data.satellite || [];
}

// Retrieve a specific Satellite by its UID
async function getSatelliteByUid(satelliteUid) {
  const query = `
    query GetSatelliteByUid($satelliteUid: uuid!) {
      satellite(
        where: {
          uid: { _eq: $satelliteUid }
        }
      ) {
        uid
        created_at
        updated_at
        name
        launch_date
        launch_location
        launch_permit_date
        satcat_id
        status
        team_uid
        orbit_p_altitude
        orbit_p_anode
        orbit_p_apogee
        orbit_p_inclination
        orbit_p_missionDuration
        orbit_p_perigee
      }
    }
  `;

  const data = await sendGraphQLRequest(
    await getANT61Token(),
    query,
    { satelliteUid }
  );

  return data.satellite?.[0] || null;
}

module.exports = {
  getSatellites,
  getSatelliteByUid,
};
