const { sendGraphQLRequest } = require('./graphqlService');
const { getANT61Token } = require('./authService');

// Retrieve recent telemetry records for a specific Beacon
async function getTelemetryByBeacon(beaconUid) {
  const query = `
    query GetTelemetryByBeacon($beaconUid: uuid!) {
      beacon_telemetry_message(
        limit: 5
        order_by: {
          created_at: desc
        }
        where: {
          beacon_uid: { _eq: $beaconUid }
        }
      ) {
        uid
        beacon_uid
        created_at
        updated_at
        battery_remaining
        battery_charging
        temperature
        signal_quality
        latency
        crc_verified
        location_latitude
        location_longitude
        location_altitude
        orientation_x
        orientation_y
        imu_acc_x
        imu_acc_y
        imu_acc_z
        imu_rot_x
        imu_rot_y
        imu_rot_z
        firmware_version
      }
    }
  `;

  const data = await sendGraphQLRequest(
    await getANT61Token(),
    query,
    { beaconUid }
  );

  return data.beacon_telemetry_message || [];
}

module.exports = { getTelemetryByBeacon };