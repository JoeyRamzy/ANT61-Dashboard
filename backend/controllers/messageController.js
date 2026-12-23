
const messageService = require('../services/messageService');

// GET messages belonging to a specific Beacon
async function getMessages(req, res) {
  try {
    const { beaconUid } = req.params;

    if (!beaconUid) {
      return res.status(400).json({
        message: 'Beacon UID is required.',
      });
    }

    const messages = await messageService.getMessagesByBeacon(beaconUid);

    return res.status(200).json({
      success: true,
      data: messages,
    });
  } catch (error) {
    console.error('Error retrieving messages:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve messages.',
      error: error.message,
    });
  }
}

// POST a new upstream message
async function sendMessage(req, res) {
  try {
    const { beaconUid, payloadString, customId } = req.body;

    if (!beaconUid) {
      return res.status(400).json({
        message: 'Beacon UID is required.',
      });
    }

    if (typeof payloadString !== 'string' || payloadString.length === 0) {
      return res.status(400).json({
        message: 'A non-empty payload string is required.',
      });
    }

    if (
      customId !== undefined &&
      !/^\d+$/.test(String(customId))
    ) {
      return res.status(400).json({
        message: 'Custom ID must be a non-negative integer.',
      });
    }

    const message = await messageService.sendMessage({
      beaconUid,
      payloadString,
      customId,
    });

    return res.status(201).json({
      success: true,
      message: 'Message successfully submitted.',
      data: message,
    });
  } catch (error) {
    console.error('Error sending message:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to send message.',
      error: error.message,
    });
  }
}

// GET errors associated with a specific Message
async function getMessageErrors(req, res) {
  try {
    const { messageUid } = req.params;

    if (!messageUid) {
      return res.status(400).json({
        message: 'Message UID is required.',
      });
    }

    const errors = await messageService.getMessageErrors(messageUid);

    return res.status(200).json({
      success: true,
      data: errors,
    });
  } catch (error) {
    console.error('Error retrieving message errors:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve message errors.',
      error: error.message,
    });
  }
}

module.exports = {
  getMessages,
  sendMessage,
  getMessageErrors,
};
