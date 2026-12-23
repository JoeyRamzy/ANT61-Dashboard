
const WebSocket = require('ws');

const BEACON_ALIAS = 'BeaconSat';

const socket = new WebSocket('ws://localhost:3001/ws/messages');

console.log('Connecting to local messages WebSocket...');

socket.on('open', () => {
  console.log('Connected to backend messages WebSocket.');

  socket.send(JSON.stringify({
    type: 'subscribe',
    beaconAlias: BEACON_ALIAS,
  }));

  console.log(`Subscription request sent for ${BEACON_ALIAS}.`);
});

socket.on('message', (message) => {
  const response = JSON.parse(message.toString());

  if (response.type === 'subscribed') {
    console.log('Successfully subscribed to:', response.beaconAlias);
  }

  if (response.type === 'messages') {
    console.log('\nNew messages received!');
    console.log(JSON.stringify(response.data, null, 2));
  }

  if (response.type === 'error') {
    console.error('WebSocket error:', response.message);
  }
});

socket.on('error', (error) => {
  console.error('Connection error:', error.message);
});

socket.on('close', () => {
  console.log('Messages WebSocket connection closed.');
});
