
/*
 * Handles Beacon operations through the ANT61 GraphQL API.
 */

const { sendGraphQLRequest } = require('./graphqlService');
const { getANT61Token } = require('./authService');

// Retrieve all Beacons
async function getBeacons() {
  const query = `
    query GetBeacons {
      beacon {
        uid
        created_at
        updated_at
        alias
        beacon_type
        hardware_id
        imei
        last_seen_at
        satellite_uid
        send_mode
        status
        team_uid
      }
    }
  `;

  const data = await sendGraphQLRequest(
    await getANT61Token(),
    query
  );

  return data.beacon || [];
}

// Retrieve a specific Beacon by its UID
async function getBeaconByUid(beaconUid) {
  const query = `
    query GetBeaconByUid($beaconUid: uuid!) {
      beacon(
        where: {
          uid: { _eq: $beaconUid }
        }
      ) {
        uid
        created_at
        updated_at
        alias
        beacon_type
        hardware_id
        imei
        last_seen_at
        satellite_uid
        send_mode
        status
        team_uid
      }
    }
  `;

  const data = await sendGraphQLRequest(
    await getANT61Token(),
    query,
    { beaconUid }
  );

  return data.beacon?.[0] || null;
}

module.exports = {
  getBeacons,
  getBeaconByUid,
};
