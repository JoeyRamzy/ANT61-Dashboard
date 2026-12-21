
const GRAPHQL_URL = 'https://api-demo.beacon.ant61.com/v1/graphql';

// Send a request to the ANT61 GraphQL API
async function sendGraphQLRequest(jwt, query, variables = {}) {
  const response = await fetch(GRAPHQL_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${jwt}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, variables }),
  });

  const data = await response.json();

  if (!response.ok || data.errors) {
    throw new Error(
      `GraphQL request failed: ${JSON.stringify(data.errors || data)}`
    );
  }

  return data.data;
}

module.exports = { sendGraphQLRequest };
