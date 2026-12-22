
const WebSocket = require('ws');

const BEACON_UID = '985141ba-f0f6-44bd-81ff-31a91fdf1925';

const socket = new WebSocket(
  'ws://localhost:3001/ws/telemetry'
);

console.log('Connecting to local telemetry WebSocket...');

socket.on('open', () => {
  console.log('Connected to backend WebSocket.');

  socket.send(JSON.stringify({
    type: 'subscribe',
    beaconUid: BEACON_UID,
  }));

  console.log('Subscription request sent.');
});

socket.on('message', (message) => {
  try {
    const response = JSON.parse(message.toString());

    if (response.type === 'subscribed') {
      console.log('Successfully subscribed to Beacon:', response.beaconUid);
    }

    if (response.type === 'telemetry') {
      console.log('\nNew telemetry received!');

      console.log(
        JSON.stringify(response.data[0], null, 2)
      );

      console.log('\nLatest map coordinates:');
      console.log('Latitude:', response.data[0].location_latitude);
      console.log('Longitude:', response.data[0].location_longitude);
    }

    if (response.type === 'error') {
      console.error('Server error:', response.message);
    }
  } catch (error) {
    console.error('Could not process message:', error);
  }
});

socket.on('error', (error) => {
  console.error('WebSocket connection error:', error.message);
});

socket.on('close', () => {
  console.log('WebSocket connection closed.');
});

// Stop the test after 60 seconds
setTimeout(() => {
  console.log('\nStopping WebSocket test...');
  socket.close();
}, 60000);
