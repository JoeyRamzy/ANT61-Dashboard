
/**
 * Handles real-time downstream message subscriptions for Beacons.
 */

const { subscriptionClient } = require('./graphqlSubscriptionService');

// Subscribe to live downstream messages for a specific Beacon
function subscribeToMessages(beaconAlias, onData, onError) {
  if (typeof beaconAlias !== 'string' || !beaconAlias.trim()) {
    throw new Error('A valid Beacon alias is required.');
  }

  if (typeof onData !== 'function' || typeof onError !== 'function') {
    throw new Error('Valid subscription callbacks are required.');
  }

  const query = `
    subscription WatchNewMessages($beaconAlias: String!) {
      message(
        limit: 5
        order_by: { created_at: desc }
        where: {
          direction: { _eq: downstream }
          beacon: {
            alias: { _eq: $beaconAlias }
          }
        }
      ) {
        uid
        created_at
        updated_at
        beacon_uid
        custom_id
        direction
        payload_crc
        payload_length
        whole_crc_validated
        payload_string
        duplicate_amount
        killed
        current_node
        mission_control_progress
        ant61_cloud_progress
        relay_ground_station_progress
        relay_constellation_progress
        beacon_node_progress
        obc_progress
      }
    }
  `;

  const unsubscribe = subscriptionClient.subscribe(
    {
      query,
      variables: { beaconAlias: beaconAlias.trim() },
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

        const messages = result.data?.message;

        if (Array.isArray(messages) && messages.length > 0) {
          onData(messages);
        }
      },

      error: (error) => {
        console.error('Message subscription error:', error);
        onError(error instanceof Error ? error : new Error(String(error)));
      },

      complete: () => {
        console.log('Message subscription completed.');
      },
    }
  );

  return unsubscribe;
}

module.exports = { subscribeToMessages };
