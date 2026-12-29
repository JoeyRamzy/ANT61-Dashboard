
/*
 * ============================================================
 * DASHBOARD CYPRESS TESTS
 * ============================================================
 *
 * Verifies the Dashboard page using Cypress Component Testing.
 *
 * Tests:
 * - Initial rendering
 * - Beacon loading
 * - Beacon selection
 * - Panel visibility
 * - Beacon filtering
 * - Clearing Beacon selection
 * - WebSocket connections
 * - API error handling
 *
 * ============================================================
 */

import { mount } from 'cypress/react';

import Dashboard from '../../../pages/Dashboard';

import {
  DashboardSettingsProvider,
} from '../../../Context/DashboardSettingsContext';

import {
  SubmittedTasksProvider,
} from '../../../Context/SubmittedTasksContext';

import type { Beacon } from '../../../api/telemetry';

// ============================================================
// FIXTURES
// ============================================================

const teamOne = '11111111-1111-1111-1111-111111111111';
const teamTwo = '22222222-2222-2222-2222-222222222222';

const satelliteOne = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const satelliteTwo = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

const beaconOne: Beacon = {
  uid: '985141ba-f0f6-44bd-81ff-31a91fdf1925',
  alias: 'Beacon Alpha',
  status: 'activated',
  team_uid: teamOne,
  satellite_uid: satelliteOne,
  location: null,
};

const beaconTwo: Beacon = {
  uid: '25d452c2-c52a-49f5-bfc0-5c0000000002',
  alias: 'Beacon Beta',
  status: 'activated',
  team_uid: teamOne,
  satellite_uid: satelliteTwo,
  location: null,
};

const beaconThree: Beacon = {
  uid: '35d452c2-c52a-49f5-bfc0-5c0000000003',
  alias: 'Beacon Gamma',
  status: 'deactivated',
  team_uid: teamTwo,
  satellite_uid: null,
  location: null,
};

const beacons: Beacon[] = [
  beaconOne,
  beaconTwo,
  beaconThree,
];

// ============================================================
// MOCK WEBSOCKET
// ============================================================

class MockWebSocket {
  static instances: MockWebSocket[] = [];

  static CLOSED = 3;

  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;

  readyState = MockWebSocket.CONNECTING;

  url: string;

  sentMessages: string[] = [];

  private listeners: Record<
    string,
    Array<(event: any) => void>
  > = {};

  constructor(url: string) {
    this.url = url;

    MockWebSocket.instances.push(this);
  }

  addEventListener(
    type: string,
    callback: (event: any) => void,
  ) {
    this.listeners[type] ??= [];

    this.listeners[type].push(callback);
  }

  removeEventListener(
    type: string,
    callback: (event: any) => void,
  ) {
    this.listeners[type] = (
      this.listeners[type] ?? []
    ).filter((listener) => listener !== callback);
  }

  send(message: string) {
    this.sentMessages.push(message);
  }

  close() {
    this.readyState = MockWebSocket.CLOSED;

    this.emit('close');
  }

  open() {
    if (this.readyState !== MockWebSocket.CONNECTING) {
      return;
    }

    this.readyState = MockWebSocket.OPEN;

    this.emit('open');
  }

  emit(type: string, data?: unknown) {
    const event = {
      data:
        typeof data === 'string'
          ? data
          : JSON.stringify(data),
    };

    this.listeners[type]?.forEach((callback) => {
      callback(event);
    });
  }
}

// ============================================================
// HELPERS
// ============================================================

/**
 * Installs the mock WebSocket on the Cypress application window.
 */
function installMockWebSocket(targetWindow: Window) {
  Object.defineProperty(targetWindow, 'WebSocket', {
    configurable: true,
    writable: true,
    value: MockWebSocket,
  });
}

/**
 * Intercepts Dashboard API requests.
 *
 * Beacon locations:
 * GET /api/telemetry/locations
 *
 * Message history:
 * GET /api/messages/beacon/:beaconUid
 */
function interceptDashboardApi() {
  cy.intercept(
    'GET',
    'http://localhost:3001/api/telemetry/locations',
    {
      statusCode: 200,
      body: beacons,
    },
  ).as('getBeaconLocations');

  cy.intercept(
    'GET',
    'http://localhost:3001/api/messages/beacon/*',
    {
      statusCode: 200,
      body: {
        success: true,
        data: [],
      },
    },
  ).as('getMessagesByBeacon');
}

/**
 * Mounts Dashboard with its required context providers.
 */
function mountDashboard() {
  interceptDashboardApi();

  cy.window().then((window) => {
    window.localStorage.clear();

    MockWebSocket.instances = [];

    installMockWebSocket(window);
  });

  mount(
    <DashboardSettingsProvider>
      <SubmittedTasksProvider>
        <Dashboard />
      </SubmittedTasksProvider>
    </DashboardSettingsProvider>,
  );

  cy.wait('@getBeaconLocations');
}

// ============================================================
// DASHBOARD TESTS
// ============================================================

describe('Dashboard - Cypress Component Tests', () => {
  beforeEach(() => {
    cy.clearLocalStorage();

    cy.window().then((window) => {
      window.localStorage.clear();

      MockWebSocket.instances = [];

      installMockWebSocket(window);
    });
  });

  // ==========================================================
  // INITIAL RENDERING
  // ==========================================================

  it('renders the Dashboard page', () => {
    mountDashboard();

    cy.get('.dashboard').should('be.visible');
  });

  it('displays the Beacons returned by the API', () => {
    mountDashboard();

    cy.contains('Beacon Alpha').should('be.visible');
    cy.contains('Beacon Beta').should('be.visible');
    cy.contains('Beacon Gamma').should('be.visible');
  });

  it('displays the Beacon panel', () => {
    mountDashboard();

    cy.contains('BEACON CONTROL').should('be.visible');
  });

  it('displays the World Map section', () => {
    mountDashboard();

    cy.get('.dashboard__map').should('exist');
  });

  it('does not display the notification container when there are no notifications', () => {
    mountDashboard();

    cy.get('.notification-container').should('not.exist');
  });

  // ==========================================================
  // BEACON SELECTION
  // ==========================================================

  it('allows the user to select a Beacon', () => {
    mountDashboard();

    cy.contains('Beacon Alpha')
      .should('be.visible')
      .click();

    cy.get('.dashboard')
      .should('have.class', 'dashboard--selected');
  });

  it('displays the additional panels after selecting a Beacon', () => {
    mountDashboard();

    cy.contains('Beacon Alpha')
      .should('be.visible')
      .click();

    cy.get('.dashboard')
      .should('have.class', 'dashboard--selected');

    cy.get('.telemetry-panel').should('exist');
    cy.get('.message-operation-panel').should('exist');
  });

  it('displays the resize handles after selecting a Beacon', () => {
    mountDashboard();

    cy.contains('Beacon Alpha').click();

    cy.get(
      '[role="separator"][aria-label="Resize Beacon and Telemetry panel height"]',
    ).should('exist');

    cy.get(
      '[role="separator"][aria-label="Resize Beacon and Telemetry panel widths"]',
    ).should('exist');

    cy.get(
      '[role="separator"][aria-label="Resize Message Operation panel"]',
    ).should('exist');
  });

  it('does not display resize handles before selecting a Beacon', () => {
    mountDashboard();

    cy.get('[role="separator"]').should('not.exist');
  });

  // ==========================================================
  // BEACON FILTERING
  // ==========================================================

  it('filters Beacons by Team', () => {
    mountDashboard();

    // Open the Material UI Team dropdown.
    cy.get('.beacon-panel__filters')
      .find('.MuiSelect-select')
      .first()
      .should('be.visible')
      .click();

    // Select Team Two.
    cy.get('li[role="option"]')
      .contains('Team 22222222')
      .click();

    // Only Beacon Gamma belongs to Team Two.
    cy.contains('Beacon Gamma').should('be.visible');

    cy.contains('Beacon Alpha').should('not.exist');
    cy.contains('Beacon Beta').should('not.exist');

    cy.contains('1 of 3 Beacons').should('be.visible');
  });

  // ==========================================================
  // CLEAR BEACON SELECTION
  // ==========================================================

  it('removes the selected panels when the selection is cleared', () => {
    mountDashboard();

    // Select a Beacon.
    cy.contains('Beacon Alpha')
      .should('be.visible')
      .click();

    cy.get('.dashboard')
      .should('have.class', 'dashboard--selected');

    // The actual BeaconPanel button is Back to Map.
    cy.contains('button', 'Back to Map')
      .should('be.visible')
      .click();

    // Dashboard should return to its unselected state.
    cy.get('.dashboard')
      .should('not.have.class', 'dashboard--selected');

    // Selected Beacon panels should disappear.
    cy.get('.telemetry-panel').should('not.exist');
    cy.get('.message-operation-panel').should('not.exist');
  });

  // ==========================================================
  // WEBSOCKET CONNECTIONS
  // ==========================================================

  it('creates telemetry connections for the loaded Beacons', () => {
    mountDashboard();

    // Wait for React effects to establish all connections.
    cy.wrap(null).should(() => {
      const telemetrySockets =
        MockWebSocket.instances.filter((socket) =>
          socket.url.includes('/ws/telemetry'),
        );

      expect(telemetrySockets).to.have.length(3);
    });
  });

  it('creates one shared message connection', () => {
    mountDashboard();

    // Wait for the shared connection to be established.
    cy.wrap(null).should(() => {
      const messageSockets =
        MockWebSocket.instances.filter((socket) =>
          socket.url.includes('/ws/messages'),
        );

      expect(messageSockets).to.have.length(1);
    });
  });

  // ==========================================================
  // API ERROR HANDLING
  // ==========================================================

  it('handles an unsuccessful Beacon API response', () => {
    cy.intercept(
      'GET',
      'http://localhost:3001/api/telemetry/locations',
      {
        statusCode: 500,
        body: {
          message: 'Unable to load Beacon locations.',
        },
      },
    ).as('failedBeaconRequest');

    cy.intercept(
      'GET',
      'http://localhost:3001/api/messages/beacon/*',
      {
        statusCode: 200,
        body: {
          success: true,
          data: [],
        },
      },
    );

    mount(
      <DashboardSettingsProvider>
        <SubmittedTasksProvider>
          <Dashboard />
        </SubmittedTasksProvider>
      </DashboardSettingsProvider>,
    );

    cy.wait('@failedBeaconRequest');

    cy.get('.dashboard').should('be.visible');

    cy.contains('Beacon Alpha').should('not.exist');
  });
});
