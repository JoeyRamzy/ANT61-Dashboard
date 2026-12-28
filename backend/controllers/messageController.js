
/*
 * Handles HTTP requests and responses for Messages.
 */

const messageService = require('../services/messageService');

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const BIGINT_MAX = 9223372036854775807n;

// Retrieve Messages belonging to a specific Beacon
async function getMessages(req, res) {
  try {
    const { beaconUid } = req.params;

    if (!UUID_REGEX.test(beaconUid || '')) {
      return res.status(400).json({
        message: 'A valid Beacon UID is required.',
      });
    }

    const messages = await messageService.getMessagesByBeacon(beaconUid);

    return res.status(200).json({
      success: true,
      data: messages,
    });
  } catch (error) {
    console.error('Error retrieving Messages:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve Messages.',
    });
  }
}

// Send a new upstream Message
async function sendMessage(req, res) {
  try {
    const { beaconUid, payloadString, customId } = req.body;

    if (!UUID_REGEX.test(beaconUid || '')) {
      return res.status(400).json({
        message: 'A valid Beacon UID is required.',
      });
    }

    if (
      typeof payloadString !== 'string' ||
      payloadString.trim().length === 0
    ) {
      return res.status(400).json({
        message: 'A non-empty payload string is required.',
      });
    }

    if (customId !== undefined && customId !== null) {
      if (!/^\d+$/.test(String(customId))) {
        return res.status(400).json({
          message: 'Custom ID must be a non-negative integer.',
        });
      }

      if (BigInt(customId) > BIGINT_MAX) {
        return res.status(400).json({
          message: 'Custom ID exceeds the maximum supported value.',
        });
      }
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
    console.error('Error sending Message:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to send Message.',
    });
  }
}

// Retrieve errors associated with a specific Message
async function getMessageErrors(req, res) {
  try {
    const { messageUid } = req.params;

    if (!UUID_REGEX.test(messageUid || '')) {
      return res.status(400).json({
        message: 'A valid Message UID is required.',
      });
    }

    const errors = await messageService.getMessageErrors(messageUid);

    return res.status(200).json({
      success: true,
      data: errors,
    });
  } catch (error) {
    console.error('Error retrieving Message errors:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve Message errors.',
    });
  }
}

module.exports = {
  getMessages,
  sendMessage,
  getMessageErrors,
};
