import { mount } from 'cypress/react';

import MessageOperationPanel from '../../../components/MessageOperationPanel';
import { SubmittedTasksProvider } from '../../../Context/SubmittedTasksContext';

import type {
  Beacon,
  Message,
  MessageEvent,
} from '../../../api/telemetry';

// =========================================
// TEST FIXTURES
// =========================================

const BEACON_UID = 'beacon-001';
const BEACON_ALIAS = 'TEST-BEACON';

const MESSAGE_UID_DOWNSTREAM = 'message-downstream-001';
const MESSAGE_UID_UPSTREAM = 'message-upstream-001';

const beaconFixture: Beacon = {
  uid: BEACON_UID,
  alias: BEACON_ALIAS,
  status: 'activated',
  team_uid: 'team-001',
  satellite_uid: 'satellite-001',
  location: null,
  beacon_type: 'M',
  hardware_id: 'HW-001',
  imei: '123456789012345',
  last_seen_at: new Date().toISOString(),
  send_mode: 'IRIDIUM',
};

function createMessage(
  overrides: Partial<Message> = {},
): Message {
  const now = new Date().toISOString();

  return {
    uid: MESSAGE_UID_DOWNSTREAM,
    created_at: now,
    updated_at: now,
    beacon_uid: BEACON_UID,
    custom_id: '1001',
    direction: 'downstream',
    payload_crc: 'CRC123',
    payload_length: 12,
    payload_string: 'Test message',
    payload_bytes: null,
    whole_crc_validated: true,
    duplicate_amount: 0,
    killed: false,
    current_node: 'mission_control',
    mission_control_progress: 100,
    ant61_cloud_progress: 100,
    relay_ground_station_progress: 100,
    relay_constellation_progress: 100,
    beacon_node_progress: 100,
    obc_progress: 100,
    ...overrides,
  };
}

const downstreamMessage = createMessage();

const upstreamMessage = createMessage({
  uid: MESSAGE_UID_UPSTREAM,
  custom_id: '2001',
  direction: 'upstream',
  payload_string: 'Outgoing test message',
  current_node: 'obc',
});

const messageFixtures: Message[] = [
  downstreamMessage,
  upstreamMessage,
];

const eventFixture: MessageEvent = {
  message_uuid: MESSAGE_UID_DOWNSTREAM,
  happened_at: new Date().toISOString(),
  event_type: 'message_delivered',
  description: 'Message successfully delivered to Mission Control.',
  error_code: null,
  icd_payload: null,
  iridium_message_uuid: 'iridium-001',
  type_id: 1,
};

const eventFixtures: MessageEvent[] = [eventFixture];

// =========================================
// MOCK WEBSOCKET
// =========================================

class MockWebSocket {
  static instances: MockWebSocket[] = [];

  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  readyState = MockWebSocket.CONNECTING;

  listeners: Record<string, ((event: any) => void)[]> = {};

  sentMessages: string[] = [];

  url: string;

  onopen: ((event: any) => void) | null = null;
  onmessage: ((event: any) => void) | null = null;
  onerror: ((event: any) => void) | null = null;
  onclose: ((event: any) => void) | null = null;

  constructor(url: string | URL) {
    this.url = String(url);
    MockWebSocket.instances.push(this);
  }

  addEventListener(
    event: string,
    callback: (event: any) => void,
  ) {
    this.listeners[event] ||= [];
    this.listeners[event].push(callback);
  }

  removeEventListener(
    event: string,
    callback: (event: any) => void,
  ) {
    this.listeners[event] = (
      this.listeners[event] || []
    ).filter((listener) => listener !== callback);
  }

  send(message: string) {
    if (this.readyState !== MockWebSocket.OPEN) {
      throw new Error('WebSocket is not open.');
    }

    this.sentMessages.push(message);
  }

  close() {
    this.readyState = MockWebSocket.CLOSED;
    this.emit('close', {});
  }

  emit(event: string, data?: any) {
    if (event === 'open') {
      this.readyState = MockWebSocket.OPEN;
    }

    if (event === 'close') {
      this.readyState = MockWebSocket.CLOSED;
    }

    this.listeners[event]?.forEach((callback) => {
      callback(data);
    });

    const propertyHandler = (this as any)[`on${event}`];

    if (typeof propertyHandler === 'function') {
      propertyHandler(data);
    }
  }

  emitTaskResults(data: unknown[]) {
    this.emit('message', {
      data: JSON.stringify({
        type: 'taskResults',
        beaconAlias: BEACON_ALIAS,
        data,
      }),
    });
  }
}

// =========================================
// MOUNT HELPER
// =========================================

interface MountOptions {
  beacon?: Beacon;
  cachedMessages?: Message[];
  notificationEnabled?: boolean;
  unseenMessageIds?: string[];
  openMessageRequest?: {
    messageUid: string;
    requestId: number;
  } | null;

  confirmResponse?: boolean;
  promptResponse?: string | null;
}

function mountMessageOperationPanel(
  options: MountOptions = {},
) {
  const onNotificationEnabledChange = cy.stub().as(
    'onNotificationEnabledChange',
  );

  const onMessageSeen = cy.stub().as('onMessageSeen');

  const beacon = options.beacon ?? beaconFixture;
  const cachedMessages = options.cachedMessages ?? [];

  const notificationEnabled =
    options.notificationEnabled ?? true;

  const unseenMessageIds = options.unseenMessageIds ?? [];

  const openMessageRequest =
    options.openMessageRequest ?? null;

  const confirmResponse = options.confirmResponse ?? true;

  const promptResponse =
    options.promptResponse === undefined
      ? 'RESET'
      : options.promptResponse;

  MockWebSocket.instances = [];

  return cy.window().then((win) => {
    const OriginalWebSocket = win.WebSocket;

    // =========================================
    // NATIVE BROWSER DIALOG STUBS
    // =========================================

    cy.stub(win, 'confirm').returns(confirmResponse);
    cy.stub(win, 'prompt').returns(promptResponse);

    // =========================================
    // MOUNT ROOT STYLING
    // =========================================

    const mountRoot = win.document.querySelector(
      '[data-cy-root]',
    ) as HTMLElement | null;

    if (mountRoot) {
      Object.assign(mountRoot.style, {
        width: '100%',
        height: '1000px',
        minHeight: '1000px',
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box',
        overflow: 'visible',
      });
    }

    // =========================================
    // MOCK WEBSOCKET CONSTRUCTOR
    // =========================================

    const MockWebSocketConstructor = class extends MockWebSocket {
      constructor(url: string | URL) {
        super(url);
      }
    };

    Object.defineProperties(MockWebSocketConstructor, {
      CONNECTING: { value: MockWebSocket.CONNECTING },
      OPEN: { value: MockWebSocket.OPEN },
      CLOSING: { value: MockWebSocket.CLOSING },
      CLOSED: { value: MockWebSocket.CLOSED },
    });

    Object.defineProperty(win, 'WebSocket', {
      configurable: true,
      writable: true,
      value: MockWebSocketConstructor,
    });

    // =========================================
    // MOUNT COMPONENT
    // =========================================

    return mount(
      <div
        style={{
          width: '100%',
          height: '100%',
          minHeight: '1000px',
          flex: '1 1 auto',
          display: 'flex',
          flexDirection: 'column',
          boxSizing: 'border-box',
        }}
      >
        <SubmittedTasksProvider>
          <MessageOperationPanel
            beacon={beacon}
            cachedMessages={cachedMessages}
            notificationEnabled={notificationEnabled}
            onNotificationEnabledChange={
              onNotificationEnabledChange
            }
            openMessageRequest={openMessageRequest}
            unseenMessageIds={unseenMessageIds}
            onMessageSeen={onMessageSeen}
          />
        </SubmittedTasksProvider>
      </div>,
    ).then(() => {
      const panel = win.document.querySelector(
        '.message-operation-panel',
      ) as HTMLElement | null;

      if (panel) {
        Object.assign(panel.style, {
          height: '100%',
          minHeight: '1000px',
          flex: '1 1 auto',
          width: '100%',
          boxSizing: 'border-box',
        });
      }

      return {
        onNotificationEnabledChange,
        onMessageSeen,
        websocketStub: OriginalWebSocket,
      };
    });
  });
}

// =========================================
// API HELPERS
// =========================================

function interceptMessages(
  messages: Message[] = messageFixtures,
) {
  cy.intercept(
    {
      method: 'GET',
      pathname: `/api/messages/beacon/${BEACON_UID}`,
    },
    {
      statusCode: 200,
      body: {
        success: true,
        data: messages,
      },
    },
  ).as('getMessages');
}

function interceptMessageEvents(
  events: MessageEvent[] = eventFixtures,
) {
  cy.intercept(
    {
      method: 'GET',
      pathname: `/api/message-status/${MESSAGE_UID_DOWNSTREAM}`,
    },
    {
      statusCode: 200,
      body: {
        success: true,
        data: events,
      },
    },
  ).as('getMessageEvents');
}

// =========================================
// COMMON TEST SETUP
// =========================================

describe('MessageOperationPanel', () => {
  beforeEach(() => {
    cy.viewport(1440, 1000);
    interceptMessages();
  });

  // =========================================
  // INITIAL RENDERING
  // =========================================

  describe('Initial rendering', () => {
    it('renders the Message Operations panel', () => {
      mountMessageOperationPanel();

      cy.contains('h2', 'MESSAGE OPERATIONS')
        .should('be.visible');

      cy.contains(`Active Beacon: ${BEACON_ALIAS}`)
        .should('be.visible');

      cy.contains('h3', 'DOWNSTREAM')
        .should('be.visible');

      cy.contains('h3', 'UPSTREAM')
        .should('be.visible');
    });

    it('displays the selected Beacon alias', () => {
      mountMessageOperationPanel();

      cy.contains(`Active Beacon: ${BEACON_ALIAS}`)
        .should('be.visible');
    });

    it('displays an unnamed Beacon when no alias is available', () => {
      mountMessageOperationPanel({
        beacon: {
          ...beaconFixture,
          alias: null,
        },
      });

      cy.contains('Active Beacon: Unnamed Beacon')
        .should('be.visible');
    });

    it('loads incoming and outgoing messages', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.contains('Test message').should('be.visible');

      cy.get('.message-operation-panel__downstream')
        .contains('Incoming Messages')
        .should('contain.text', '1');

      cy.get('.message-operation-panel__downstream')
        .contains('Message History')
        .should('contain.text', '2');
    });

    it('starts with the incoming messages tab selected', () => {
      mountMessageOperationPanel();

      cy.get('.message-operation-panel__downstream')
        .contains('button', 'Incoming Messages')
        .should('have.class', 'active');
    });

    it('starts with the upstream messages tab selected', () => {
      mountMessageOperationPanel();

      cy.get('.message-operation-panel__upstream')
        .contains('button', 'Send Messages')
        .should('have.class', 'active');
    });

    it('displays the resize separator with its initial value', () => {
      mountMessageOperationPanel();

      cy.get('[role="separator"]')
        .should('be.visible')
        .and('have.attr', 'aria-valuenow', '38')
        .and('have.attr', 'aria-valuemin', '20')
        .and('have.attr', 'aria-valuemax', '65');
    });
  });

  // =========================================
  // MESSAGE LOADING
  // =========================================

  describe('Message loading', () => {
    it('displays a loading state while messages are being retrieved', () => {
      cy.intercept(
        {
          method: 'GET',
          pathname: `/api/messages/beacon/${BEACON_UID}`,
        },
        {
          delay: 500,
          statusCode: 200,
          body: {
            success: true,
            data: messageFixtures,
          },
        },
      ).as('delayedMessages');

      mountMessageOperationPanel();

      cy.contains('Loading messages...')
        .should('be.visible');

      cy.wait('@delayedMessages')
        .its('response.statusCode')
        .should('equal', 200);

      cy.contains('Loading messages...')
        .should('not.exist');
    });

    it('displays an error when the message request fails', () => {
      cy.intercept(
        {
          method: 'GET',
          pathname: `/api/messages/beacon/${BEACON_UID}`,
        },
        {
          statusCode: 500,
          body: {
            message: 'Unable to retrieve messages.',
          },
        },
      ).as('failedMessages');

      mountMessageOperationPanel();

      cy.wait('@failedMessages');

      cy.contains('Unable to retrieve messages.')
        .should('be.visible');
    });

    it('displays an empty state when no messages exist', () => {
      interceptMessages([]);

      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.contains('No incoming messages available.')
        .should('be.visible');
    });

    it('merges cached messages with messages retrieved from the API', () => {
      const cachedMessage = createMessage({
        uid: 'cached-message-001',
        custom_id: '3001',
        payload_string: 'Cached message',
      });

      interceptMessages([downstreamMessage]);

      mountMessageOperationPanel({
        cachedMessages: [cachedMessage],
      });

      cy.wait('@getMessages');

      cy.contains('Cached message').should('be.visible');
      cy.contains('Test message').should('be.visible');
    });
  });

  // =========================================
  // INCOMING MESSAGES
  // =========================================

  describe('Incoming messages', () => {
    it('displays incoming downstream messages', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.contains('Test message').should('be.visible');
      cy.contains('DOWNSTREAM').should('be.visible');
    });

    it('expands an incoming message to display its information', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.contains('button', 'Test message').click();

      cy.contains('MESSAGE INFORMATION').should('be.visible');
      cy.contains('Custom ID').should('be.visible');
      cy.contains('Payload length').should('be.visible');
      cy.contains('Current reported node').should('be.visible');
      cy.contains('MESSAGE PAYLOAD').should('be.visible');
    });

    it('displays delivery progress for all network stages', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.contains('button', 'Test message').click();

      cy.contains('DELIVERY PROGRESS BY NETWORK STAGE')
        .should('be.visible');

      cy.contains('Mission Control').should('be.visible');
      cy.contains('ANT61 Cloud').should('be.visible');
      cy.contains('Relay Ground Station').should('be.visible');
      cy.contains('Relay Constellation').should('be.visible');
      cy.contains('Onboard Computer').should('be.visible');
    });

    it('marks an incoming message as seen when expanded', () => {
      mountMessageOperationPanel({
        unseenMessageIds: [MESSAGE_UID_DOWNSTREAM],
      });

      cy.wait('@getMessages');

      cy.contains('button', 'Test message').click();

      cy.get('@onMessageSeen').should(
        'have.been.calledWith',
        BEACON_UID,
        MESSAGE_UID_DOWNSTREAM,
      );
    });

    it('collapses an expanded incoming message when selected again', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.contains('button', 'Test message').click();

      cy.contains('MESSAGE INFORMATION').should('be.visible');

      cy.contains('button', 'Test message').click();

      cy.contains('MESSAGE INFORMATION').should('not.exist');
    });

    it('displays the binary payload fallback when no readable payload exists', () => {
      const binaryMessage = createMessage({
        payload_string: null,
        payload_bytes: null,
      });

      interceptMessages([binaryMessage]);

      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.contains('Binary payload').should('be.visible');
    });
  });

  // =========================================
  // UNSEEN MESSAGE NOTIFICATIONS
  // =========================================

  describe('Unseen message notifications', () => {
    const notificationCheckbox =
      'input[aria-label="Toggle notifications for this Beacon"]';

    const showAllMessagesCheckbox =
      'input[aria-label="Show all incoming messages"]';

    it('displays notification controls when unseen incoming messages exist', () => {
      mountMessageOperationPanel({
        unseenMessageIds: [MESSAGE_UID_DOWNSTREAM],
      });

      cy.wait('@getMessages');

      cy.contains('NOTIFICATIONS').should('be.visible');

      cy.get(notificationCheckbox)
        .should('exist')
        .and('be.checked');
    });

    it('does not display notification controls when there are no unseen messages', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.contains('NOTIFICATIONS').should('not.exist');
    });

    it('reflects the current notification preference', () => {
      mountMessageOperationPanel({
        unseenMessageIds: [MESSAGE_UID_DOWNSTREAM],
        notificationEnabled: false,
      });

      cy.wait('@getMessages');

      cy.get(notificationCheckbox)
        .should('exist')
        .and('not.be.checked');
    });

    it('notifies the parent when notification preference changes', () => {
      mountMessageOperationPanel({
        unseenMessageIds: [MESSAGE_UID_DOWNSTREAM],
        notificationEnabled: true,
      });

      cy.wait('@getMessages');

      cy.get(notificationCheckbox)
        .should('exist')
        .and('be.checked')
        .uncheck({ force: true });

      cy.get('@onNotificationEnabledChange')
        .should('have.been.calledWith', false);
    });

    it('marks all unseen incoming messages as seen', () => {
      const secondUnseenMessage = createMessage({
        uid: 'message-downstream-002',
        custom_id: '1002',
        payload_string: 'Second incoming message',
      });

      interceptMessages([
        downstreamMessage,
        secondUnseenMessage,
        upstreamMessage,
      ]);

      mountMessageOperationPanel({
        unseenMessageIds: [
          MESSAGE_UID_DOWNSTREAM,
          'message-downstream-002',
        ],
      });

      cy.wait('@getMessages');

      cy.contains('button', 'MARK ALL SEEN').click();

      cy.get('@onMessageSeen')
        .should('have.been.calledTwice');

      cy.get('@onMessageSeen')
        .should(
          'have.been.calledWith',
          BEACON_UID,
          MESSAGE_UID_DOWNSTREAM,
        );

      cy.get('@onMessageSeen')
        .should(
          'have.been.calledWith',
          BEACON_UID,
          'message-downstream-002',
        );
    });

    it('can display only unseen incoming messages', () => {
      mountMessageOperationPanel({
        unseenMessageIds: [MESSAGE_UID_DOWNSTREAM],
      });

      cy.wait('@getMessages');

      cy.get(showAllMessagesCheckbox)
        .uncheck({ force: true });

      cy.contains('Test message').should('be.visible');
      cy.contains('UNSEEN').should('be.visible');
    });

    it('displays all incoming messages when SEE ALL is enabled', () => {
      const secondMessage = createMessage({
        uid: 'message-downstream-002',
        custom_id: '1002',
        payload_string: 'Second incoming message',
      });

      interceptMessages([
        downstreamMessage,
        secondMessage,
        upstreamMessage,
      ]);

      mountMessageOperationPanel({
        unseenMessageIds: [MESSAGE_UID_DOWNSTREAM],
      });

      cy.wait('@getMessages');

      cy.get(showAllMessagesCheckbox)
        .uncheck({ force: true });

      cy.contains('Second incoming message').should('not.exist');

      cy.get(showAllMessagesCheckbox)
        .check({ force: true });

      cy.contains('Second incoming message').should('be.visible');
    });
  });

  // =========================================
  // MESSAGE HISTORY
  // =========================================

  describe('Message history', () => {
    beforeEach(() => {
      interceptMessageEvents();
    });

    it('opens Message History', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.get('.message-operation-panel__downstream')
        .contains('button', 'Message History')
        .click();

      cy.get(
        '[role="group"][aria-label="Filter message history by direction"]',
      ).should('be.visible');

      cy.contains('button', 'Both').should('be.visible');
      cy.contains('button', 'Downstream').should('be.visible');
      cy.contains('button', 'Upstream').should('be.visible');
    });

    it('displays both upstream and downstream messages by default', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.get('.message-operation-panel__downstream')
        .contains('button', 'Message History')
        .click();

      cy.contains('Test message').should('be.visible');
      cy.contains('Outgoing test message').should('be.visible');
    });

    it('filters history to downstream messages', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.get('.message-operation-panel__downstream')
        .contains('button', 'Message History')
        .click();

      cy.contains('button', 'Downstream').click();

      cy.contains('Test message').should('be.visible');
      cy.contains('Outgoing test message').should('not.exist');
    });

    it('filters history to upstream messages', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.get('.message-operation-panel__downstream')
        .contains('button', 'Message History')
        .click();

      cy.contains('button', 'Upstream').click();

      cy.contains('Outgoing test message').should('be.visible');
      cy.contains('Test message').should('not.exist');
    });

    it('loads event history when a history message is expanded', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.get('.message-operation-panel__downstream')
        .contains('button', 'Message History')
        .click();

      cy.contains('button', 'Test message').click();

      cy.wait('@getMessageEvents').then((interception) => {
        expect(interception.request.url)
          .to.include(MESSAGE_UID_DOWNSTREAM);

        expect(interception.response?.statusCode).to.equal(200);

        expect(interception.response?.body.data)
          .to.have.length(1);

        expect(interception.response?.body.data[0].event_type)
          .to.equal('message_delivered');
      });

      cy.get('.message-operation-panel__timeline')
        .should('be.visible');

      cy.get('.message-operation-panel__event')
        .should('have.length', 1);

      cy.get('.message-operation-panel__event')
        .should('contain.text', 'MESSAGE DELIVERED')
        .and(
          'contain.text',
          'Message successfully delivered to Mission Control.',
        );
    });

    it('displays event metadata', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.get('.message-operation-panel__downstream')
        .contains('button', 'Message History')
        .click();

      cy.contains('button', 'Test message').click();

      cy.wait('@getMessageEvents');

      cy.contains('Event type ID: 1').should('be.visible');
      cy.contains('Iridium message UID').should('be.visible');
      cy.contains('iridium-001').should('be.visible');
    });

    it('displays an empty state when a message has no events', () => {
      interceptMessageEvents([]);

      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.get('.message-operation-panel__downstream')
        .contains('button', 'Message History')
        .click();

      cy.contains('button', 'Test message').click();

      cy.wait('@getMessageEvents');

      cy.contains('No events recorded for this message.')
        .should('be.visible');
    });

    it('displays an error when event history cannot be retrieved', () => {
      cy.intercept(
        'GET',
        `**/api/message-status/${MESSAGE_UID_DOWNSTREAM}`,
        {
          statusCode: 500,
          body: {
            message: 'Unable to retrieve event history.',
          },
        },
      ).as('failedEvents');

      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.get('.message-operation-panel__downstream')
        .contains('button', 'Message History')
        .click();

      cy.contains('button', 'Test message').click();

      cy.wait('@failedEvents');

      cy.contains('Unable to retrieve event history.')
        .should('be.visible');
    });
  });

  // =========================================
  // DATE GROUPS
  // =========================================

  describe('Date grouping', () => {
    it('displays date groups expanded initially', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.get(
        '.message-operation-panel__date-group-toggle',
      )
        .first()
        .should('have.attr', 'aria-expanded', 'true');

      cy.contains('Test message').should('be.visible');
    });

    it('collapses a date group when its heading is clicked', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.get(
        '.message-operation-panel__date-group-toggle',
      )
        .first()
        .click();

      cy.get(
        '.message-operation-panel__date-group-toggle',
      )
        .first()
        .should('have.attr', 'aria-expanded', 'false');

      cy.contains('Test message').should('not.exist');
    });

    it('expands a previously collapsed date group', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.get(
        '.message-operation-panel__date-group-toggle',
      )
        .first()
        .click();

      cy.contains('Test message').should('not.exist');

      cy.get(
        '.message-operation-panel__date-group-toggle',
      )
        .first()
        .click();

      cy.contains('Test message').should('be.visible');
    });
  });

  // =========================================
  // UPSTREAM MESSAGE COMPOSER
  // =========================================

  describe('Upstream message composer', () => {
    it('displays the message composer', () => {
      mountMessageOperationPanel();

      cy.get('#upstream-message').should('be.visible');
      cy.get('#upstream-custom-id').should('be.visible');

      cy.contains('button', 'SEND MESSAGE')
        .should('be.visible');
    });

    it('keeps the send button disabled when the payload is empty', () => {
      mountMessageOperationPanel();

      cy.contains('button', 'SEND MESSAGE')
        .should('be.disabled');
    });

    it('enables the send button when a payload is entered', () => {
      mountMessageOperationPanel();

      cy.get('#upstream-message')
        .type('Hello Beacon');

      cy.contains('button', 'SEND MESSAGE')
        .should('be.enabled');
    });

    it('submits an upstream message successfully', () => {
      cy.intercept(
        'POST',
        '**/api/messages',
        {
          statusCode: 200,
          body: {
            success: true,
            data: {
              uid: 'new-message-001',
            },
          },
        },
      ).as('sendMessage');

      mountMessageOperationPanel();

      cy.get('#upstream-message')
        .type('Hello Beacon');

      cy.contains('button', 'SEND MESSAGE').click();

      cy.wait('@sendMessage').then((interception) => {
        expect(interception.request.body).to.deep.equal({
          beaconUid: BEACON_UID,
          payloadString: 'Hello Beacon',
        });
      });

      cy.contains('Message successfully submitted.')
        .should('be.visible');

      cy.get('#upstream-message').should('have.value', '');
      cy.get('#upstream-custom-id').should('have.value', '');
    });

    it('submits a message with a custom ID', () => {
      cy.intercept(
        'POST',
        '**/api/messages',
        {
          statusCode: 200,
          body: {
            success: true,
            data: {
              uid: 'new-message-002',
            },
          },
        },
      ).as('sendMessage');

      mountMessageOperationPanel();

      cy.get('#upstream-message')
        .type('Command payload');

      cy.get('#upstream-custom-id')
        .type('12345');

      cy.contains('button', 'SEND MESSAGE').click();

      cy.wait('@sendMessage').then((interception) => {
        expect(interception.request.body).to.deep.equal({
          beaconUid: BEACON_UID,
          payloadString: 'Command payload',
          customId: '12345',
        });
      });

      cy.contains('Message successfully submitted.')
        .should('be.visible');
    });

    it('rejects a custom ID containing non-numeric characters', () => {
      mountMessageOperationPanel();

      cy.get('#upstream-message')
        .type('Test payload');

      cy.get('#upstream-custom-id')
        .type('ABC123');

      cy.contains('button', 'SEND MESSAGE').click();

      cy.contains('Custom ID must contain digits only.')
        .should('be.visible');
    });

    it('displays an error when sending a message fails', () => {
      cy.intercept(
        'POST',
        '**/api/messages',
        {
          statusCode: 500,
          body: {
            message: 'Unable to submit message.',
          },
        },
      ).as('failedSendMessage');

      mountMessageOperationPanel();

      cy.get('#upstream-message')
        .type('Test payload');

      cy.contains('button', 'SEND MESSAGE').click();

      cy.wait('@failedSendMessage');

      cy.contains('Unable to submit message.')
        .should('be.visible');
    });

    it('displays the number of outgoing messages', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.get('.message-operation-panel__upstream')
        .contains('OUTGOING MESSAGES')
        .should('be.visible');

      cy.get('.message-operation-panel__upstream')
        .contains('strong', '1')
        .should('be.visible');
    });
  });

  // =========================================
  // UPSTREAM TASK OPERATIONS
  // =========================================

  describe('OBC Reset task', () => {
    it('opens the Tasks tab', () => {
      mountMessageOperationPanel();

      cy.get('.message-operation-panel__upstream')
        .contains('button', 'Tasks')
        .click();

      cy.contains('OBC Reset').should('be.visible');
      cy.contains('SUBMIT OBC RESET').should('be.visible');
    });

    it('displays the selected Beacon information', () => {
      mountMessageOperationPanel();

      cy.get('.message-operation-panel__upstream')
        .contains('button', 'Tasks')
        .click();

      cy.contains('TARGET BEACON').should('be.visible');
      cy.contains(BEACON_ALIAS).should('be.visible');
      cy.contains('TASK TYPE').should('be.visible');
      cy.contains('11 — OBC Reset').should('be.visible');
    });

    it('does not submit the task when the first confirmation is rejected', () => {
      cy.intercept(
        'POST',
        '**/api/tasks/obc-reset',
      ).as('resetRequest');

      mountMessageOperationPanel({
        confirmResponse: false,
      });

      cy.get('.message-operation-panel__upstream')
        .contains('button', 'Tasks')
        .click();

      cy.contains('button', 'SUBMIT OBC RESET').click();

      cy.get('@resetRequest.all')
        .should('have.length', 0);
    });

    it('cancels the operation when the safeguard phrase is incorrect', () => {
      cy.intercept(
        'POST',
        '**/api/tasks/obc-reset',
      ).as('resetRequest');

      mountMessageOperationPanel({
        promptResponse: 'WRONG',
      });

      cy.get('.message-operation-panel__upstream')
        .contains('button', 'Tasks')
        .click();

      cy.contains('button', 'SUBMIT OBC RESET').click();

      cy.contains(
        'Reset cancelled. The confirmation phrase did not match.',
      ).should('be.visible');

      cy.get('@resetRequest.all')
        .should('have.length', 0);
    });

    it('submits an OBC Reset after both confirmation steps', () => {
      cy.intercept(
        'POST',
        '**/api/tasks/obc-reset',
        {
          statusCode: 200,
          body: {
            success: true,
            data: {
              taskUid: 'task-001',
              operationId: 'operation-001',
            },
          },
        },
      ).as('submitReset');

      mountMessageOperationPanel();

      cy.get('.message-operation-panel__upstream')
        .contains('button', 'Tasks')
        .click();

      cy.contains('button', 'SUBMIT OBC RESET').click();

      cy.wait('@submitReset').then((interception) => {
        expect(interception.request.body).to.deep.equal({
          beaconUid: BEACON_UID,
        });
      });

      cy.contains(
        'OBC Reset task successfully submitted.',
      ).should('be.visible');

      cy.contains('task-001').should('be.visible');
      cy.contains('operation-001').should('be.visible');
    });

    it('displays an error when OBC Reset submission fails', () => {
      cy.intercept(
        'POST',
        '**/api/tasks/obc-reset',
        {
          statusCode: 500,
          body: {
            message: 'Unable to submit reset task.',
          },
        },
      ).as('failedReset');

      mountMessageOperationPanel();

      cy.get('.message-operation-panel__upstream')
        .contains('button', 'Tasks')
        .click();

      cy.contains('button', 'SUBMIT OBC RESET').click();

      cy.wait('@failedReset');

      cy.contains('Unable to submit reset task.')
        .should('be.visible');
    });

    it('disables OBC Reset when the Beacon is not activated', () => {
      mountMessageOperationPanel({
        beacon: {
          ...beaconFixture,
          status: 'deactivated',
        },
      });

      cy.get('.message-operation-panel__upstream')
        .contains('button', 'Tasks')
        .click();

      cy.contains('button', 'SUBMIT OBC RESET')
        .should('be.disabled');

      cy.contains(
        'This Beacon is not activated. Task submission is disabled.',
      ).should('be.visible');
    });
  });

  // =========================================
  // TASK RESULTS
  // =========================================

  describe('Task Results', () => {
    it('displays the empty task activity state', () => {
      mountMessageOperationPanel();

      cy.get('.message-operation-panel__downstream')
        .contains('button', 'Task Results')
        .click();

      cy.contains(
        'No task activity available for this Beacon yet.',
      ).should('be.visible');
    });

    it('displays a submitted task as pending', () => {
      cy.intercept(
        'POST',
        '**/api/tasks/obc-reset',
        {
          statusCode: 200,
          body: {
            success: true,
            data: {
              taskUid: 'task-pending-001',
              operationId: 'operation-pending-001',
            },
          },
        },
      ).as('submitPendingReset');

      mountMessageOperationPanel();

      cy.get('.message-operation-panel__upstream')
        .contains('button', 'Tasks')
        .click();

      cy.contains('button', 'SUBMIT OBC RESET').click();

      cy.wait('@submitPendingReset');

      cy.get('.message-operation-panel__downstream')
        .contains('button', 'Task Results')
        .click();

      cy.contains('OBC RESET').should('be.visible');
      cy.contains('PENDING').should('be.visible');

      cy.contains('operation-pending-001')
        .should('be.visible');

      cy.contains('WAITING FOR TASK RESULT')
        .should('be.visible');
    });
  });

  // =========================================
  // WEBSOCKET TASK RESULTS
  // =========================================

  describe('Live task results', () => {
    it('subscribes to task results for the selected Beacon', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.then(() => {
        const socket = MockWebSocket.instances[0];

        expect(socket).to.exist;

        socket.emit('open');

        expect(socket.readyState)
          .to.equal(MockWebSocket.OPEN);

        expect(socket.sentMessages).to.have.length(1);

        expect(JSON.parse(socket.sentMessages[0])).to.deep.equal({
          type: 'subscribeTaskResults',
          beaconAlias: BEACON_ALIAS,
        });
      });

      cy.contains('LIVE').should('be.visible');
    });

    it('displays task results received through the WebSocket', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.then(() => {
        const socket = MockWebSocket.instances[0];

        expect(socket).to.exist;

        socket.emit('open');

        socket.emitTaskResults([
          {
            uid: 'task-result-001',
            created_at: new Date().toISOString(),
            operation_ID: 'operation-001',
            payload_length: 10,
            payload_crc: 'CRC001',
            payload: 'Reset response received',
            error_description: null,
            task_type: 11,
          },
        ]);
      });

      cy.get('.message-operation-panel__downstream')
        .contains('button', 'Task Results')
        .click();

      cy.contains('OBC RESET').should('be.visible');
      cy.contains('RESPONSE RECEIVED').should('be.visible');
      cy.contains('operation-001').should('be.visible');

      cy.contains('Reset response received')
        .should('be.visible');
    });

    it('displays an error reported by a task result', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.then(() => {
        const socket = MockWebSocket.instances[0];

        expect(socket).to.exist;

        socket.emit('open');

        socket.emitTaskResults([
          {
            uid: 'task-result-error-001',
            created_at: new Date().toISOString(),
            operation_ID: 'operation-error-001',
            payload_length: 0,
            payload_crc: 'CRCERROR',
            payload: null,
            error_description: 'OBC reset operation failed.',
            task_type: 11,
          },
        ]);
      });

      cy.get('.message-operation-panel__downstream')
        .contains('button', 'Task Results')
        .click();

      cy.contains('ERROR REPORTED').should('be.visible');

      cy.contains('OBC reset operation failed.')
        .should('be.visible');
    });

    it('does not display task results intended for another Beacon', () => {
      mountMessageOperationPanel();

      cy.wait('@getMessages');

      cy.then(() => {
        const socket = MockWebSocket.instances[0];

        expect(socket).to.exist;

        socket.emit('open');

        socket.emit('message', {
          data: JSON.stringify({
            type: 'taskResults',
            beaconAlias: 'ANOTHER-BEACON',
            data: [
              {
                uid: 'other-task-result',
                created_at: new Date().toISOString(),
                operation_ID: 'other-operation',
                payload_length: 10,
                payload_crc: 'CRC001',
                payload: 'Other Beacon result',
                error_description: null,
                task_type: 11,
              },
            ],
          }),
        });
      });

      cy.get('.message-operation-panel__downstream')
        .contains('button', 'Task Results')
        .click();

      cy.contains(
        'No task activity available for this Beacon yet.',
      ).should('be.visible');
    });

    it('displays OFFLINE when the Beacon has no alias', () => {
      mountMessageOperationPanel({
        beacon: {
          ...beaconFixture,
          alias: null,
        },
      });

      cy.contains('OFFLINE').should('be.visible');
    });
  });

  // =========================================
  // RESIZE CONTROLS
  // =========================================

  describe('Panel resizing', () => {
    it('increases the upstream panel size using ArrowUp', () => {
      mountMessageOperationPanel();

      const separator = cy.get('[role="separator"]');

      separator.focus();

      separator.trigger('keydown', {
        key: 'ArrowUp',
      });

      separator.should(
        'have.attr',
        'aria-valuenow',
        '40',
      );
    });

    it('decreases the upstream panel size using ArrowDown', () => {
      mountMessageOperationPanel();

      const separator = cy.get('[role="separator"]');

      separator.focus();

      separator.trigger('keydown', {
        key: 'ArrowDown',
      });

      separator.should(
        'have.attr',
        'aria-valuenow',
        '36',
      );
    });

    it('does not increase beyond the maximum upstream size', () => {
      mountMessageOperationPanel();

      const separator = cy.get('[role="separator"]');

      separator.focus();

      for (let i = 0; i < 20; i += 1) {
        separator.trigger('keydown', {
          key: 'ArrowUp',
        });
      }

      separator.should(
        'have.attr',
        'aria-valuenow',
        '65',
      );
    });

    it('does not decrease below the minimum upstream size', () => {
      mountMessageOperationPanel();

      const separator = cy.get('[role="separator"]');

      separator.focus();

      for (let i = 0; i < 20; i += 1) {
        separator.trigger('keydown', {
          key: 'ArrowDown',
        });
      }

      separator.should(
        'have.attr',
        'aria-valuenow',
        '20',
      );
    });
  });
});