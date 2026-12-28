
/*
 * Handles Task operations through the ANT61 GraphQL API.
 */

const { sendGraphQLRequest } = require('./graphqlService');
const { getANT61Token } = require('./authService');
const { randomUUID } = require('node:crypto');

// Submit a new OBC Reset task to a Beacon
async function sendOBCReset(beaconUid) {
  const operationId = randomUUID();

  const query = `
    mutation SendOBCReset(
      $beaconUid: uuid!
      $operationId: uuid!
    ) {
      insert_task(
        objects: [
          {
            beacon_uid: $beaconUid
            operation_id: $operationId
            task_type: obc_reset
          }
        ]
      ) {
        returning {
          uid
          operation_id
          task_type
        }
      }
    }
  `;

  const data = await sendGraphQLRequest(
    await getANT61Token(),
    query,
    {
      beaconUid,
      operationId,
    }
  );

  const task = data.insert_task?.returning?.[0];

  if (!task?.uid) {
    throw new Error('ANT61 did not return a Task UID.');
  }

  return task;
}

module.exports = {
  sendOBCReset,
};
