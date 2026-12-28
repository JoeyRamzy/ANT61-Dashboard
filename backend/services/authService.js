
/**
 * Handles authentication with the ANT61 API and retrieves JWT tokens.
 */

const AUTH_URL = 'https://auth-demo.beacon.ant61.com/v1/auth/jwt';

// Obtain a JWT using the ANT61 API key
async function getANT61Token() {
  const apiKey = process.env.ANT61_API_KEY;

  if (!apiKey) {
    throw new Error('ANT61_API_KEY is missing from the root .env file.');
  }

  let response;

  try {
    response = await fetch(AUTH_URL, {
      method: 'GET',
      headers: {
        'x-api-key': apiKey,
        Accept: 'application/json',
      },
    });
  } catch (error) {
    throw new Error('Unable to connect to the ANT61 authentication service.');
  }

  if (!response.ok) {
    throw new Error(`Authentication failed: HTTP ${response.status}`);
  }

  let data;

  try {
    data = await response.json();
  } catch (error) {
    throw new Error('ANT61 returned an invalid authentication response.');
  }

  if (typeof data?.token !== 'string' || !data.token.trim()) {
    throw new Error('ANT61 did not return a valid JWT.');
  }

  return data.token;
}

module.exports = { getANT61Token };
