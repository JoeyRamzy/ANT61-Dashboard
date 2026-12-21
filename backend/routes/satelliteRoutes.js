
const express = require('express');
const router = express.Router();

const {
  getAllSatellites,
  getSatelliteByUid,
} = require('../controllers/satelliteController');

// GET /api/satellites
router.get('/', getAllSatellites);

// GET /api/satellites/:satelliteUid
router.get('/:satelliteUid', getSatelliteByUid);

module.exports = router;
