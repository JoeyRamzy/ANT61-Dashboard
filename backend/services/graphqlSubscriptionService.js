
/**
 * Manages the authenticated WebSocket connection to the ANT61 GraphQL API.
 */

const { createClient } = require('graphql-ws');
const WebSocket = require('ws');

const { getANT61Token } = require('./authService');

const WS_URL = 'wss://api-demo.beacon.ant61.com/v1/graphql';

// Create the shared GraphQL subscription client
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

  retryAttempts: 5,
  shouldRetry: () => true,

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

    error: (error) => {
      console.error('ANT61 WebSocket connection error:', error);
    },
  },
});

// Close the shared subscription client
async function closeSubscriptionClient() {
  await subscriptionClient.dispose();
}

module.exports = {
  subscriptionClient,
  closeSubscriptionClient,
};
