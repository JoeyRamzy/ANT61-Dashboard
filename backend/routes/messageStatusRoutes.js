
const express = require('express');
const router = express.Router();

const messageStatusController = require('../controllers/messageStatusController');

// GET status history for a specific Message
router.get('/:messageUid', messageStatusController.getMessageStatusHistory);

// POST acknowledgement of Message receipt
router.post('/:messageUid/acknowledge', messageStatusController.acknowledgeMessage);

module.exports = router;
