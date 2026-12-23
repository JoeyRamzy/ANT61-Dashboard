
const { sendGraphQLRequest } = require('./graphqlService');
const { getANT61Token } = require('./authService');

// Generate monotonically increasing operation IDs.
// These remain within JavaScript's safe integer range.
let lastOperationId = 0;

function generateOperationId() {
  // Use Unix time in seconds instead of milliseconds.
  // This keeps the value within GraphQL's 32-bit Int range.
  const currentSeconds = Math.floor(Date.now() / 1000);

  lastOperationId = Math.max(currentSeconds, lastOperationId + 1);

  if (lastOperationId > 2147483647) {
    throw new Error('Operation ID exceeds the GraphQL Int limit.');
  }

  return lastOperationId;
}

// Retrieve messages belonging to a specific Beacon
async function getMessagesByBeacon(beaconUid) {
  const query = `
    query GetMessagesByBeacon($beaconUid: uuid!) {
      message(
        where: {
          beacon_uid: { _eq: $beaconUid }
        }
        order_by: {
          created_at: desc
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
        payload_bytes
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

  const data = await sendGraphQLRequest(
    await getANT61Token(),
    query,
    { beaconUid }
  );

  return data.message || [];
}

// Send a new upstream message to a Beacon
async function sendMessage({ beaconUid, payloadString, customId }) {
  const query = `
    mutation SendMessageString(
      $beaconUid: uuid!
      $payloadString: String!
      $customId: bigint
    ) {
      insert_message(
        objects: [
          {
            beacon_uid: $beaconUid
            direction: upstream
            custom_id: $customId
            payload_string: $payloadString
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
      payloadString,
      customId: customId ?? null,
    }
  );

  return data.insert_message?.returning?.[0] || null;
}

// Submit an OBC Reset task to a Beacon
async function sendOBCReset(beaconUid) {
  const operationId = generateOperationId();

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
    throw new Error('ANT61 did not return a task UID.');
  }

  return {
    taskUid: task.uid,
    operationId: String(operationId),
  };
}

// Retrieve errors associated with a specific Message
async function getMessageErrors(messageUid) {
  const query = `
    query GetMessageErrors($messageUid: uuid!) {
      message_errors(
        where: {
          message_id: { _eq: $messageUid }
        }
        order_by: {
          created_at: desc
        }
      ) {
        created_at
        message_id
        error
      }
    }
  `;

  const data = await sendGraphQLRequest(
    await getANT61Token(),
    query,
    { messageUid }
  );

  return data.message_errors || [];
}

module.exports = {
  getMessagesByBeacon,
  sendMessage,
  sendOBCReset,
  getMessageErrors,
};
