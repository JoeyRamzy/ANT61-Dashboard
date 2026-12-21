
const express = require('express');
const router = express.Router();

const {
  getAllBeacons,
  getBeaconByUid,
} = require('../controllers/beaconController');

// GET /api/beacons
router.get('/', getAllBeacons);

// GET /api/beacons/:beaconUid
router.get('/:beaconUid', getBeaconByUid);

module.exports = router;
