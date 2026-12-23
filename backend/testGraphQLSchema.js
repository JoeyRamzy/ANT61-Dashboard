
require('dotenv').config({
  path: require('path').resolve(__dirname, '../.env'),
});

const { getANT61Token } = require('./services/authService');

const GRAPHQL_URL =
  'https://api-demo.beacon.ant61.com/v1/graphql';

async function inspectSchema() {
  try {
    const token = await getANT61Token();

    const query = `
      query InspectMessageSchema {
        messageEvent: __type(name: "message_event") {
          fields {
            name
            type {
              kind
              name
              ofType {
                kind
                name
              }
            }
          }
        }

        message: __type(name: "message") {
          fields {
            name
            type {
              kind
              name
              ofType {
                kind
                name
              }
            }
          }
        }

        mutationRoot: __type(name: "mutation_root") {
          fields {
            name
          }
        }
      }
    `;

    const response = await fetch(GRAPHQL_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query }),
    });

    const result = await response.json();

    if (!response.ok || result.errors) {
      console.error(
        'Schema inspection failed:',
        result.errors || result
      );
      return;
    }

    console.log('\n--- MESSAGE_EVENT FIELDS ---');

    console.log(
      JSON.stringify(
        result.data.messageEvent?.fields,
        null,
        2
      )
    );

    console.log('\n--- MESSAGE FIELDS ---');

    console.log(
      JSON.stringify(
        result.data.message?.fields,
        null,
        2
      )
    );

    console.log('\n--- MESSAGE-RELATED MUTATIONS ---');

    const mutations = result.data.mutationRoot?.fields || [];

    mutations
      .filter((field) =>
        /message|status|event/i.test(field.name)
      )
      .forEach((field) => {
        console.log(field.name);
      });

  } catch (error) {
    console.error(
      'Error inspecting schema:',
      error.message
    );
  }
}

inspectSchema();
