
const messageStatusService = require('../services/messageStatusService');

// GET the status history for a specific Message
async function getMessageStatusHistory(req, res) {
  try {
    const { messageUid } = req.params;

    if (!messageUid) {
      return res.status(400).json({
        message: 'Message UID is required.',
      });
    }

    const history =
      await messageStatusService.getMessageStatusHistory(messageUid);

    return res.status(200).json({
      success: true,
      data: history,
    });
  } catch (error) {
    console.error('Error retrieving message status history:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve message status history.',
      error: error.message,
    });
  }
}

// POST an acknowledgement confirming receipt of a Message
async function acknowledgeMessage(req, res) {
  try {
    const { messageUid } = req.params;

    if (!messageUid) {
      return res.status(400).json({
        message: 'Message UID is required.',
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
    console.error('Error acknowledging message:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to acknowledge message receipt.',
      error: error.message,
    });
  }
}

module.exports = {
  getMessageStatusHistory,
  acknowledgeMessage,
};
