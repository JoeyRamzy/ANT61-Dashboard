
/**
 * Handles task-related API requests for Beacons.
 */

const { sendOBCReset } = require('../services/messageService');

// POST a new OBC Reset task
async function resetOBC(req, res) {
  try {
    const { beaconUid } = req.body || {};

    if (
      typeof beaconUid !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(beaconUid)
    ) {
      return res.status(400).json({
        success: false,
        message: 'A valid Beacon UUID is required.',
      });
    }

    const result = await sendOBCReset(beaconUid);

    return res.status(201).json({
      success: true,
      message: 'OBC Reset task successfully submitted.',
      data: result,
    });
  } catch (error) {
    console.error('Error submitting OBC Reset:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to submit OBC Reset task.',
    });
  }
}

module.exports = { resetOBC };
