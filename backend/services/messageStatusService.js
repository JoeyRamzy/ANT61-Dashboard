
/*
 * Handles Message Status operations through the ANT61 GraphQL API.
 */

const { sendGraphQLRequest } = require('./graphqlService');
const { getANT61Token } = require('./authService');

// Retrieve the event history for a specific Message
async function getMessageStatusHistory(messageUid) {
  const query = `
    query GetMessageEventHistory($messageUid: uuid!) {
      message_event(
        where: {
          message_uuid: { _eq: $messageUid }
        }
        order_by: {
          happened_at: asc
        }
      ) {
        message_uuid
        happened_at
        event_type
        description
        error_code
        icd_payload
        iridium_message_uuid
        type_id
      }
    }
  `;

  const data = await sendGraphQLRequest(
    await getANT61Token(),
    query,
    { messageUid }
  );

  return data.message_event || [];
}

// Acknowledge receipt of a Message by Mission Control
async function acknowledgeMessage(messageUid) {
  const query = `
    mutation AcknowledgeMessage($messageUid: uuid!) {
      insert_message_status_one(
        object: {
          message_uid: $messageUid
          current_node: mission_control
        }
      ) {
        uid
      }
    }
  `;

  const data = await sendGraphQLRequest(
    await getANT61Token(),
    query,
    { messageUid }
  );

  const acknowledgement = data.insert_message_status_one;

  if (!acknowledgement?.uid) {
    throw new Error('ANT61 did not return an acknowledgement UID.');
  }

  return acknowledgement;
}

module.exports = {
  getMessageStatusHistory,
  acknowledgeMessage,
};
