
/*
 * Handles Beacon Telemetry operations through the ANT61 GraphQL API.
 */

const { sendGraphQLRequest } = require('./graphqlService');
const { getANT61Token } = require('./authService');

// Retrieve telemetry records for a specific Beacon
async function getTelemetryRecords(jwt, beaconUid, limit) {
  const query = `
    query GetBeaconTelemetry($beaconUid: uuid!, $limit: Int!) {
      beacon_telemetry_message(
        limit: $limit
        order_by: { created_at: desc }
        where: { beacon_uid: { _eq: $beaconUid } }
      ) {
        uid
        created_at
        updated_at
        beacon_uid
        battery_charging
        battery_remaining
        firmware_version
        imu_acc_precision
        imu_acc_x
        imu_acc_y
        imu_acc_z
        imu_rot_precision
        imu_rot_x
        imu_rot_y
        imu_rot_z
        latency
        location_altitude
        location_latitude
        location_longitude
        location_precision
        location_timestamp
        orientation_precision
        orientation_x
        orientation_y
        signal_quality
        temperature
        crc_verified
      }
    }
  `;

  const data = await sendGraphQLRequest(jwt, query, {
    beaconUid,
    limit,
  });

  return data.beacon_telemetry_message || [];
}

// Retrieve telemetry records for a specific Beacon
async function getTelemetryByBeacon(beaconUid, limit = 5) {
  const jwt = await getANT61Token();

  return getTelemetryRecords(jwt, beaconUid, limit);
}

// Retrieve the latest valid location for a specific Beacon
async function getLatestBeaconLocation(jwt, beaconUid) {
  const records = await getTelemetryRecords(jwt, beaconUid, 10);

  return records.find(
    (record) =>
      typeof record.location_latitude === 'number' &&
      typeof record.location_longitude === 'number'
  ) || null;
}

// Retrieve the latest locations for all Beacons
async function getAllBeaconLocations() {
  const jwt = await getANT61Token();

  const query = `
    query GetBeaconsForLocations {
      beacon {
        uid
        alias
        status
        team_uid
        satellite_uid
      }
    }
  `;

  const data = await sendGraphQLRequest(jwt, query);
  const beacons = data.beacon || [];

  const results = await Promise.all(
    beacons.map(async (beacon) => {
      const location = await getLatestBeaconLocation(
        jwt,
        beacon.uid
      );

      return {
        uid: beacon.uid,
        alias: beacon.alias,
        status: beacon.status,
        team_uid: beacon.team_uid,
        satellite_uid: beacon.satellite_uid,
        location,
      };
    })
  );

  return results;
}

module.exports = {
  getTelemetryByBeacon,
  getAllBeaconLocations,
};
