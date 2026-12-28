
/**
 * Handles real-time task result subscriptions for Beacons.
 */

const { subscriptionClient } = require('./graphqlSubscriptionService');

// Subscribe to live task results for a specific Beacon
function subscribeToTaskResults(beaconAlias, onData, onError) {
  if (typeof beaconAlias !== 'string' || !beaconAlias.trim()) {
    throw new Error('A valid Beacon alias is required.');
  }

  if (typeof onData !== 'function' || typeof onError !== 'function') {
    throw new Error('Valid subscription callbacks are required.');
  }

  const query = `
    subscription WatchTaskResults($beaconAlias: String!) {
      task_result(
        limit: 5
        order_by: { created_at: desc }
        where: {
          task_result_beacon: {
            alias: { _eq: $beaconAlias }
          }
        }
      ) {
        uid
        created_at
        operation_ID
        payload_length
        payload_crc
        payload
        error_description
        task_type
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

        const taskResults = result.data?.task_result;

        if (Array.isArray(taskResults) && taskResults.length > 0) {
          onData(taskResults);
        }
      },

      error: (error) => {
        console.error('Task result subscription error:', error);
        onError(error instanceof Error ? error : new Error(String(error)));
      },

      complete: () => {
        console.log('Task result subscription completed.');
      },
    }
  );

  return unsubscribe;
}

module.exports = { subscribeToTaskResults };
