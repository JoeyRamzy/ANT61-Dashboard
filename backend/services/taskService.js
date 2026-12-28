
/*
 * Handles Task operations through the ANT61 GraphQL API.
 */

const { sendGraphQLRequest } = require('./graphqlService');
const { getANT61Token } = require('./authService');
const { randomInt } = require('node:crypto');

async function sendOBCReset(beaconUid) {
  const operationId = randomInt(1, 2147483647);

  const query = `
    mutation SendOBCReset(
      $beaconUid: uuid!
      $operationId: Int!
    ) {
      insert_task_message(
        objects: [
          {
            beacon_uid: $beaconUid
            operation_id: $operationId
            task_type: 11
          }
        ]
      ) {
        returning {
          uid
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

  const task = data.insert_task_message?.returning?.[0];

  if (!task?.uid) {
    throw new Error('ANT61 did not return a Task UID.');
  }

  return {
    taskUid: task.uid,
    operationId: String(operationId),
  };
}

module.exports = {
  sendOBCReset,
};
