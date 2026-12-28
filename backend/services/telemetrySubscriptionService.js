
/**
 * Handles real-time telemetry subscriptions for Beacons.
 */

const { subscriptionClient } = require('./graphqlSubscriptionService');

// Subscribe to live telemetry for a selected Beacon
function subscribeToTelemetry(beaconUid, onData, onError) {
  if (
    typeof beaconUid !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(beaconUid)
  ) {
    throw new Error('A valid Beacon UUID is required.');
  }

  if (typeof onData !== 'function' || typeof onError !== 'function') {
    throw new Error('Valid subscription callbacks are required.');
  }

  const query = `
    subscription WatchTelemetry($beaconUid: uuid!) {
      beacon_telemetry_message(
        limit: 5
        order_by: { created_at: desc }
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

  const unsubscribe = subscriptionClient.subscribe(
    {
      query,
      variables: { beaconUid },
    },
    {
      next: (result) => {
        if (result.errors?.length) {
          onError(
            new Error(
              result.errors.map((error) => error.message).join(', ')
            )
          );
          return;
        }

        const records = result.data?.beacon_telemetry_message;

        if (Array.isArray(records) && records.length > 0) {
          onData(records);
        }
      },

      error: (error) => {
        console.error('Telemetry subscription error:', error);
        onError(error instanceof Error ? error : new Error(String(error)));
      },

      complete: () => {
        console.log('Telemetry subscription completed.');
      },
    }
  );

  return unsubscribe;
}

module.exports = { subscribeToTelemetry };
