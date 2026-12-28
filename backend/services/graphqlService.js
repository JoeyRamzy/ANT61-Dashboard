
/**
 * Handles HTTP requests to the ANT61 GraphQL API.
 */

const GRAPHQL_URL = 'https://api-demo.beacon.ant61.com/v1/graphql';

// Send a request to the ANT61 GraphQL API
async function sendGraphQLRequest(jwt, query, variables = {}) {
  if (typeof jwt !== 'string' || !jwt.trim()) {
    throw new Error('A valid JWT is required for GraphQL requests.');
  }

  if (typeof query !== 'string' || !query.trim()) {
    throw new Error('A valid GraphQL query is required.');
  }

  let response;

  try {
    response = await fetch(GRAPHQL_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${jwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query, variables }),
    });
  } catch (error) {
    throw new Error('Unable to connect to the ANT61 GraphQL service.');
  }

  let data;

  try {
    data = await response.json();
  } catch (error) {
    throw new Error('ANT61 returned an invalid GraphQL response.');
  }

  if (!response.ok || data?.errors?.length) {
    throw new Error(
      `GraphQL request failed: ${
        JSON.stringify(data?.errors || data)
      }`
    );
  }

  if (!data || !Object.prototype.hasOwnProperty.call(data, 'data')) {
    throw new Error('ANT61 returned an invalid GraphQL response structure.');
  }

  return data.data;
}

module.exports = { sendGraphQLRequest };
