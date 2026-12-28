
/*
 * Defines API routes for Beacon operations.
 */

const express = require('express');
const router = express.Router();

const {
  getAllBeacons,
  getBeaconByUid,
} = require('../controllers/beaconController');

// Retrieve all Beacons
router.get('/', getAllBeacons);

// Retrieve a specific Beacon
router.get('/:beaconUid', getBeaconByUid);

module.exports = router;
