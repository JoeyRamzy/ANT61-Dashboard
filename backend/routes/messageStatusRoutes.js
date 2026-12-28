
/*
 * Defines API routes for Message Status operations.
 */

const express = require('express');
const router = express.Router();

const messageStatusController = require('../controllers/messageStatusController');

// Retrieve status history for a specific Message
router.get('/:messageUid', messageStatusController.getMessageStatusHistory);

// Acknowledge receipt of a Message
router.post('/:messageUid/acknowledge', messageStatusController.acknowledgeMessage);

module.exports = router;
