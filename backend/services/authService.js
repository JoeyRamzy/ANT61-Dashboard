
const AUTH_URL = 'https://auth-demo.beacon.ant61.com/v1/auth/jwt';

// Obtain a JWT using the ANT61 API key
async function getANT61Token() {
  const apiKey = process.env.ANT61_API_KEY;

  if (!apiKey) {
    throw new Error('ANT61_API_KEY is missing from the root .env file.');
  }

  const response = await fetch(AUTH_URL, {
    method: 'GET',
    headers: {
      'x-api-key': apiKey,
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Authentication failed: HTTP ${response.status}`);
  }

  const data = await response.json();

  if (!data.token) {
    throw new Error('ANT61 did not return a JWT.');
  }

  return data.token;
}

module.exports = { getANT61Token };
