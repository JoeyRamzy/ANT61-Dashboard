
require("dotenv").config();

const AUTH_URL = "https://auth-demo.beacon.ant61.com/v1/auth/jwt";
const GRAPHQL_URL = "https://api-demo.beacon.ant61.com/v1/graphql";

async function testAPI() {
  try {
    // 1. Generate JWT using API key
    console.log("Testing ANT61 authentication...");

    const authResponse = await fetch(AUTH_URL, {
      method: "GET",
      headers: {
        "x-api-key": process.env.ANT61_API_KEY,
        Accept: "application/json",
      },
    });

    if (!authResponse.ok) {
      throw new Error(`Authentication failed: HTTP ${authResponse.status}`);
    }

    const authData = await authResponse.json();
    const jwt = authData.token;

    if (!jwt) {
      throw new Error("No JWT returned.");
    }

    console.log("SUCCESS: API key accepted.");
    console.log("JWT expiry:", authData.expiresAt);

    // 2. Test GraphQL connection
    console.log("\nTesting GraphQL connection...");

    const graphqlResponse = await fetch(GRAPHQL_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jwt}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: "{ __typename }",
      }),
    });

    const graphqlData = await graphqlResponse.json();

    if (!graphqlResponse.ok || graphqlData.errors) {
      throw new Error(
        `GraphQL failed: ${JSON.stringify(graphqlData.errors || graphqlData)}`
      );
    }

    console.log("SUCCESS: GraphQL request accepted.");
    console.log("Response:", JSON.stringify(graphqlData, null, 2));

  } catch (error) {
    console.error("\nTEST FAILED:", error.message);
  }
}

testAPI();
