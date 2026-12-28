
/*
 * Handles HTTP requests and responses for Message Status operations.
 */

const messageStatusService = require('../services/messageStatusService');

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Retrieve the status history for a specific Message
async function getMessageStatusHistory(req, res) {
  try {
    const { messageUid } = req.params;

    if (!UUID_REGEX.test(messageUid || '')) {
      return res.status(400).json({
        message: 'A valid Message UID is required.',
      });
    }

    const history =
      await messageStatusService.getMessageStatusHistory(messageUid);

    return res.status(200).json({
      success: true,
      data: history,
    });
  } catch (error) {
    console.error('Error retrieving Message Status history:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve Message Status history.',
    });
  }
}

// Acknowledge receipt of a Message
async function acknowledgeMessage(req, res) {
  try {
    const { messageUid } = req.params;

    if (!UUID_REGEX.test(messageUid || '')) {
      return res.status(400).json({
        message: 'A valid Message UID is required.',
      });
    }

    const acknowledgement =
      await messageStatusService.acknowledgeMessage(messageUid);

    return res.status(201).json({
      success: true,
      message: 'Message receipt successfully acknowledged.',
      data: acknowledgement,
    });
  } catch (error) {
    console.error('Error acknowledging Message:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to acknowledge Message receipt.',
    });
  }
}

module.exports = {
  getMessageStatusHistory,
  acknowledgeMessage,
};
