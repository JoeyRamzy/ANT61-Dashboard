
const { subscriptionClient } = require('./graphqlSubscriptionService');

// Subscribe to live task results for a specific Beacon
function subscribeToTaskResults(beaconAlias, onData, onError) {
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
      variables: { beaconAlias },
    },
    {
      next: (result) => {
        if (result.errors) {
          onError(
            new Error(
              result.errors.map((error) => error.message).join(', ')
            )
          );
          return;
        }

        const taskResults = result.data?.task_result;

        if (taskResults && taskResults.length > 0) {
          onData(taskResults);
        }
      },

      error: (error) => {
        console.error('Task result subscription error:', error);
        onError(error);
      },

      complete: () => {
        console.log('Task result subscription completed.');
      },
    }
  );

  return unsubscribe;
}

module.exports = { subscribeToTaskResults };
