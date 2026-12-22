
const { createClient } = require('graphql-ws');
const WebSocket = require('ws');

const { getANT61Token } = require('./authService');

const WS_URL = 'wss://api-demo.beacon.ant61.com/v1/graphql';

const subscriptionClient = createClient({
  url: WS_URL,

  webSocketImpl: WebSocket,

  connectionParams: async () => {
    const token = await getANT61Token();

    return {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    };
  },

  on: {
    connected: () => {
      console.log('Connected to ANT61 GraphQL WebSocket.');
    },

    closed: (event) => {
      console.log(
        'ANT61 WebSocket connection closed:',
        event.code
      );
    },
  },
});

module.exports = { subscriptionClient };
