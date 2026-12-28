
/*
 * Defines API routes for Satellite operations.
 */

const express = require('express');
const router = express.Router();

const {
  getAllSatellites,
  getSatelliteByUid,
} = require('../controllers/satelliteController');

// Retrieve all Satellites
router.get('/', getAllSatellites);

// Retrieve a specific Satellite
router.get('/:satelliteUid', getSatelliteByUid);

module.exports = router;
