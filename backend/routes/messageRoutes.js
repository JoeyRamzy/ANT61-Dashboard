
const express = require('express');
const router = express.Router();

const messageController = require('../controllers/messageController');

// GET all messages belonging to a specific Beacon
router.get('/beacon/:beaconUid', messageController.getMessages);

// POST a new upstream message
router.post('/', messageController.sendMessage);

// GET errors associated with a specific Message
router.get('/:messageUid/errors', messageController.getMessageErrors);

module.exports = router;
