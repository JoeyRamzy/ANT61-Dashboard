
/**
 * Defines API routes for Beacon task operations.
 */

const express = require('express');
const router = express.Router();

const taskController = require('../controllers/taskController');

// POST an OBC Reset task
router.post('/obc-reset', taskController.resetOBC);

module.exports = router;
