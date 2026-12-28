
/*
 * Handles Message operations through the ANT61 GraphQL API.
 */

const { sendGraphQLRequest } = require('./graphqlService');
const { getANT61Token } = require('./authService');

// Retrieve Messages belonging to a specific Beacon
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

// Send a new upstream Message to a Beacon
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

  const message = data.insert_message?.returning?.[0];

  if (!message?.uid) {
    throw new Error('ANT61 did not return a Message UID.');
  }

  return message;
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
  getMessageErrors,
};
