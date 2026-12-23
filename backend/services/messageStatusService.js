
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

module.exports = {
  getMessageStatusHistory,
};
