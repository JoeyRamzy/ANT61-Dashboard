
const { getANT61Token } = require('../services/authService');
const { sendGraphQLRequest } = require('../services/graphqlService');

// Retrieve telemetry records for one Beacon
async function getBeaconTelemetryRecords(jwt, beaconUid, limit = 1) {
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

// Retrieve latest telemetry for one Beacon
async function getLatestBeaconTelemetry(req, res) {
  try {
    const { beaconUid } = req.params;
    const jwt = await getANT61Token();

    const records = await getBeaconTelemetryRecords(
      jwt,
      beaconUid,
      1
    );

    if (records.length === 0) {
      return res.status(404).json({
        message: 'No telemetry data was found for this Beacon.',
        beaconUid,
      });
    }

    res.json(records[0]);
  } catch (error) {
    console.error('Latest telemetry error:', error.message);

    res.status(500).json({
      message: 'Unable to retrieve Beacon telemetry.',
      error: error.message,
    });
  }
}

// Retrieve telemetry history for one Beacon
async function getBeaconTelemetryHistory(req, res) {
  try {
    const { beaconUid } = req.params;

    const requestedLimit = Number.parseInt(req.query.limit, 10);
    const limit = Number.isInteger(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), 100)
      : 20;

    const jwt = await getANT61Token();

    const records = await getBeaconTelemetryRecords(
      jwt,
      beaconUid,
      limit
    );

    res.json(records);
  } catch (error) {
    console.error('Telemetry history error:', error.message);

    res.status(500).json({
      message: 'Unable to retrieve telemetry history.',
      error: error.message,
    });
  }
}

// Retrieve latest valid location for one Beacon
async function getLatestBeaconLocation(jwt, beaconUid) {
  const records = await getBeaconTelemetryRecords(
    jwt,
    beaconUid,
    10
  );

  return records.find(
    (record) =>
      typeof record.location_latitude === 'number' &&
      typeof record.location_longitude === 'number'
  ) || null;
}

// Retrieve latest locations for all Beacons
async function getAllBeaconLocations(req, res) {
  try {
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

    res.json(results);
  } catch (error) {
    console.error('Beacon locations error:', error.message);

    res.status(500).json({
      message: 'Unable to retrieve Beacon locations.',
      error: error.message,
    });
  }
}

module.exports = {
  getLatestBeaconTelemetry,
  getBeaconTelemetryHistory,
  getAllBeaconLocations,
};
