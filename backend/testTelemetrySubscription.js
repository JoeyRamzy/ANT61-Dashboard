
require('dotenv').config({
  path: require('path').resolve(__dirname, '../.env'),
});

const {
  subscribeToTelemetry,
} = require('./services/telemetrySubscriptionService');

const BEACON_UID = '985141ba-f0f6-44bd-81ff-31a91fdf1925';

console.log('Starting telemetry subscription test...');
console.log('Beacon UID:', BEACON_UID);

const unsubscribe = subscribeToTelemetry(
  BEACON_UID,

  (records) => {
    console.log('\nNew telemetry received!');

    console.log(
      JSON.stringify(records[0], null, 2)
    );
  },

  (error) => {
    console.error('\nSubscription error:', error);
  }
);

// Keep the test running for 60 seconds
setTimeout(() => {
  console.log('\nStopping telemetry subscription test...');
  unsubscribe();
  process.exit(0);
}, 60000);
