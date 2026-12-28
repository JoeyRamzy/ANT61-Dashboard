
/*
 * Defines API routes for Message operations.
 */

const express = require('express');
const router = express.Router();

const messageController = require('../controllers/messageController');

// Retrieve Messages belonging to a specific Beacon
router.get('/beacon/:beaconUid', messageController.getMessages);

// Send a new upstream Message
router.post('/', messageController.sendMessage);

// Retrieve errors associated with a specific Message
router.get('/:messageUid/errors', messageController.getMessageErrors);

module.exports = router;
