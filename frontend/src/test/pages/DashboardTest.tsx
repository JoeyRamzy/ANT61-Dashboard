/*
 * ANT61 Mission Control — Dashboard Vitest Tests
 *
 * Verifies Dashboard data loading, Beacon selection, live telemetry,
 * message handling, notification tracking, and error handling.
 */

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Dashboard from '../../pages/Dashboard';
import { DashboardSettingsProvider } from '../../Context/DashboardSettingsContext';

import {
  getBeaconLocations,
  getMessagesByBeacon,
} from '../../api/telemetry';

import type {
  Beacon,
  BeaconTelemetry,
  Message,
} from '../../api/telemetry';

// =========================================
// API MOCKS
// =========================================

vi.mock('../../api/telemetry', () => ({
  getBeaconLocations: vi.fn(),
  getMessagesByBeacon: vi.fn(),
}));

// =========================================
// COMPONENT MOCKS
// =========================================

vi.mock('../../components/WorldMap', () => ({
  default: ({
    beacons = [],
    selectedBeaconUid,
    onSelectBeacon,
  }: any) => (
    <div data-testid="world-map">
      <span data-testid="map-beacon-count">
        {beacons.length}
      </span>

      <span data-testid="map-selected-beacon">
        {selectedBeaconUid ?? 'none'}
      </span>

      {beacons.map((beacon: Beacon) => (
        <button
          key={beacon.uid}
          type="button"
          data-testid={`map-select-${beacon.uid}`}
          onClick={() => onSelectBeacon(beacon.uid)}
        >
          {beacon.alias}
        </button>
      ))}
    </div>
  ),
}));

vi.mock('../../components/BeaconPanel', () => ({
  default: ({
    beacons = [],
    filteredBeacons = [],
    selectedBeaconUid,
    teamFilter,
    satelliteFilter,
    onTeamFilterChange,
    onSatelliteFilterChange,
    onSelectBeacon,
    onClearSelection,
    onHideOtherBeaconsChange,
    hideOtherBeacons,
    unseenCountsByBeacon = {},
    onMarkAllSeen,
    loading,
    error,
  }: any) => (
    <section data-testid="beacon-panel">
      <span data-testid="beacon-count">
        {beacons.length}
      </span>

      <span data-testid="filtered-beacon-count">
        {filteredBeacons.length}
      </span>

      <span data-testid="selected-beacon">
        {selectedBeaconUid ?? 'none'}
      </span>

      <span data-testid="team-filter">
        {teamFilter}
      </span>

      <span data-testid="satellite-filter">
        {satelliteFilter}
      </span>

      <span data-testid="hide-other-beacons-value">
        {String(hideOtherBeacons)}
      </span>

      <span data-testid="loading">
        {String(loading)}
      </span>

      {error && (
        <p data-testid="dashboard-error">
          {error}
        </p>
      )}

      {beacons.map((beacon: Beacon) => (
        <div key={beacon.uid}>
          <button
            type="button"
            data-testid={`select-${beacon.uid}`}
            onClick={() => onSelectBeacon(beacon.uid)}
          >
            {beacon.alias}
          </button>

          <span data-testid={`unseen-${beacon.uid}`}>
            {unseenCountsByBeacon[beacon.uid] ?? 0}
          </span>
        </div>
      ))}

      <button
        type="button"
        data-testid="clear-selection"
        onClick={onClearSelection}
      >
        Clear selection
      </button>

      <button
        type="button"
        data-testid="filter-team"
        onClick={() => onTeamFilterChange(teamTwo)}
      >
        Filter Team
      </button>

      <button
        type="button"
        data-testid="filter-satellite"
        onClick={() => onSatelliteFilterChange(satelliteTwo)}
      >
        Filter Satellite
      </button>

      <button
        type="button"
        data-testid="toggle-hide-other-beacons"
        onClick={() => onHideOtherBeaconsChange(!hideOtherBeacons)}
      >
        Toggle map filtering
      </button>

      <button
        type="button"
        data-testid="mark-all-seen"
        onClick={onMarkAllSeen}
      >
        Mark all seen
      </button>
    </section>
  ),
}));

vi.mock('../../components/TelemetryPanel', () => ({
  default: ({
    beacon,
    telemetry,
  }: {
    beacon: Beacon;
    telemetry: BeaconTelemetry | null;
  }) => (
    <section data-testid="telemetry-panel">
      <span data-testid="telemetry-beacon">
        {beacon.alias}
      </span>

      <span data-testid="telemetry-temperature">
        {telemetry?.temperature ?? 'No telemetry'}
      </span>

      <span data-testid="telemetry-latitude">
        {telemetry?.location_latitude ?? 'No location'}
      </span>
    </section>
  ),
}));

vi.mock('../../components/MessageOperationPanel', () => ({
  default: ({
    beacon,
    cachedMessages = [],
    notificationEnabled,
    onNotificationEnabledChange,
    unseenMessageIds = [],
    onMessageSeen,
  }: any) => (
    <section data-testid="message-operation-panel">
      <span data-testid="message-panel-beacon">
        {beacon.alias}
      </span>

      <span data-testid="cached-message-count">
        {cachedMessages.length}
      </span>

      <span data-testid="notification-enabled">
        {String(notificationEnabled)}
      </span>

      <span data-testid="unseen-message-count">
        {unseenMessageIds.length}
      </span>

      {cachedMessages.map((message: Message) => (
        <div key={message.uid}>
          <span>{message.uid}</span>

          <button
            type="button"
            data-testid={`mark-seen-${message.uid}`}
            onClick={() => onMessageSeen(beacon.uid, message.uid)}
          >
            Mark message seen
          </button>
        </div>
      ))}

      <button
        type="button"
        data-testid="toggle-notifications"
        onClick={() =>
          onNotificationEnabledChange(!notificationEnabled)
        }
      >
        Toggle notifications
      </button>
    </section>
  ),
}));

vi.mock('../../components/NotificationContainer', () => ({
  default: ({
    notifications = [],
    onDismiss,
    onClearAll,
    onOpen,
  }: any) => (
    <section data-testid="notification-container">
      <span data-testid="notification-count">
        {notifications.length}
      </span>

      {notifications.map((notification: any) => (
        <div key={notification.messageUid}>
          <span>{notification.beaconAlias}</span>
          <span>{notification.messageUid}</span>

          <button
            type="button"
            data-testid={`dismiss-${notification.messageUid}`}
            onClick={() => onDismiss(notification.messageUid)}
          >
            Dismiss
          </button>

          <button
            type="button"
            data-testid={`open-${notification.messageUid}`}
            onClick={() => onOpen(notification)}
          >
            Open notification
          </button>
        </div>
      ))}

      <button
        type="button"
        data-testid="clear-notifications"
        onClick={onClearAll}
      >
        Clear notifications
      </button>
    </section>
  ),
}));

// =========================================
// FIXTURES
// =========================================

const teamOne = 'team-one';
const teamTwo = 'team-two';

const satelliteOne = 'satellite-one';
const satelliteTwo = 'satellite-two';

const beaconOne = {
  uid: '985141ba-f0f6-44bd-81ff-31a91fdf1925',
  alias: 'Beacon Alpha',
  status: 'activated',
  team_uid: teamOne,
  satellite_uid: satelliteOne,
} as Beacon;

const beaconTwo = {
  uid: '25d452c2-c52a-49f5-bfc0-5c0000000002',
  alias: 'Beacon Beta',
  status: 'activated',
  team_uid: teamOne,
  satellite_uid: satelliteTwo,
} as Beacon;

const beaconThree = {
  uid: '35d452c2-c52a-49f5-bfc0-5c0000000003',
  alias: 'Beacon Gamma',
  status: 'deactivated',
  team_uid: teamTwo,
  satellite_uid: null,
} as Beacon;

const beacons = [
  beaconOne,
  beaconTwo,
  beaconThree,
];

const telemetryOne = {
  uid: 'telemetry-one',
  beacon_uid: beaconOne.uid,
  created_at: '2026-12-30T10:00:00.000Z',
  temperature: 24.5,
  battery_remaining: 85,
  signal_quality: 8,
  location_latitude: -33.8688,
  location_longitude: 151.2093,
  location_altitude: 100,
  location_timestamp: '2026-12-30T10:00:00.000Z',
} as BeaconTelemetry;

const olderTelemetry = {
  ...telemetryOne,
  uid: 'telemetry-old',
  created_at: '2026-12-30T09:00:00.000Z',
  temperature: 10,
  location_latitude: -30,
} as BeaconTelemetry;

const newerTelemetry = {
  ...telemetryOne,
  uid: 'telemetry-new',
  created_at: '2026-12-30T11:00:00.000Z',
  temperature: 29.5,
  location_latitude: -34.5,
} as BeaconTelemetry;

const historicalMessage = {
  uid: 'historical-message',
  beacon_uid: beaconOne.uid,
  created_at: '2026-12-30T09:00:00.000Z',
  direction: 'downstream',
  payload_length: 12,
  payload_crc: '12345678',
  payload_string: 'Historical message',
} as Message;

const liveMessage = {
  uid: 'live-message',
  beacon_uid: beaconOne.uid,
  created_at: '2026-12-30T11:00:00.000Z',
  direction: 'downstream',
  payload_length: 12,
  payload_crc: '87654321',
  payload_string: 'Live message',
} as Message;

const upstreamMessage = {
  uid: 'upstream-message',
  beacon_uid: beaconOne.uid,
  created_at: '2026-12-30T11:30:00.000Z',
  direction: 'upstream',
  payload_length: 12,
  payload_crc: '11111111',
  payload_string: 'Outgoing message',
} as Message;

// =========================================
// MOCK WEBSOCKET
// =========================================

type MockSocketEvent = {
  data?: string;
};

type MockSocketListener = (event: MockSocketEvent) => void;

class MockWebSocket {
  static instances: MockWebSocket[] = [];

  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  readyState = MockWebSocket.CONNECTING;

  url: string;

  sentMessages: string[] = [];

  opened = false;

  onopen: ((event: MockSocketEvent) => void) | null = null;
  onmessage: ((event: MockSocketEvent) => void) | null = null;
  onerror: ((event: MockSocketEvent) => void) | null = null;
  onclose: ((event: MockSocketEvent) => void) | null = null;

  private listeners: Record<string, MockSocketListener[]> = {};

  constructor(url: string | URL) {
    this.url = String(url);
    MockWebSocket.instances.push(this);
  }

  addEventListener(
    type: string,
    callback: MockSocketListener,
  ) {
    this.listeners[type] ??= [];
    this.listeners[type].push(callback);
  }

  removeEventListener(
    type: string,
    callback: MockSocketListener,
  ) {
    this.listeners[type] = (this.listeners[type] ?? []).filter(
      (listener) => listener !== callback,
    );
  }

  send(message: string) {
    this.sentMessages.push(message);
  }

  close() {
    this.readyState = MockWebSocket.CLOSED;
    this.emit('close');
  }

  emit(type: string, data?: unknown) {
    if (type === 'open') {
      this.opened = true;
      this.readyState = MockWebSocket.OPEN;
    }

    if (type === 'close') {
      this.readyState = MockWebSocket.CLOSED;
    }

    const event: MockSocketEvent = {
      data:
        data === undefined
          ? undefined
          : typeof data === 'string'
            ? data
            : JSON.stringify(data),
    };

    const propertyHandler =
      type === 'open'
        ? this.onopen
        : type === 'message'
          ? this.onmessage
          : type === 'error'
            ? this.onerror
            : type === 'close'
              ? this.onclose
              : null;

    propertyHandler?.(event);

    this.listeners[type]?.forEach((callback) => {
      callback(event);
    });
  }
}

// =========================================
// HELPERS
// =========================================

const mockedGetBeaconLocations = vi.mocked(getBeaconLocations);
const mockedGetMessagesByBeacon = vi.mocked(getMessagesByBeacon);

function renderDashboard() {
  return render(
    <DashboardSettingsProvider>
      <Dashboard />
    </DashboardSettingsProvider>,
  );
}

function getTelemetrySockets() {
  return MockWebSocket.instances.filter((socket) =>
    socket.url.includes('/ws/telemetry'),
  );
}

/**
 * Opens telemetry sockets so their subscription handlers can run.
 * Then finds the socket associated with the requested Beacon.
 */
function getTelemetrySocket(beaconUid: string) {
  const telemetrySockets = getTelemetrySockets();

  act(() => {
    telemetrySockets.forEach((socket) => {
      if (!socket.opened) {
        socket.emit('open');
      }
    });
  });

  const matchingSocket = telemetrySockets.find((socket) =>
    socket.sentMessages.some((message) =>
      message.includes(beaconUid),
    ),
  );

  if (matchingSocket) {
    return matchingSocket;
  }

  // Dashboard creates one telemetry socket per Beacon in Beacon order.
  // This fallback is useful if the subscription payload format changes.
  const beaconIndex = beacons.findIndex(
    (beacon) => beacon.uid === beaconUid,
  );

  return beaconIndex >= 0
    ? telemetrySockets[beaconIndex]
    : undefined;
}

function getMessageSocket() {
  return MockWebSocket.instances.find((socket) =>
    socket.url.includes('/ws/messages'),
  );
}

async function waitForDashboardToLoad() {
  await waitFor(() => {
    expect(screen.getByTestId('beacon-count')).toHaveTextContent('3');
  });

  await waitFor(() => {
    expect(mockedGetMessagesByBeacon).toHaveBeenCalledTimes(3);
  });
}

function emitSocketMessage(
  socket: MockWebSocket,
  payload: unknown,
) {
  act(() => {
    socket.emit('message', payload);
  });
}

function emitLiveMessage(message: Message) {
  const socket = getMessageSocket();

  if (!socket) {
    throw new Error('Message WebSocket was not created.');
  }

  emitSocketMessage(socket, {
    type: 'messages',
    beaconAlias: beaconOne.alias,
    data: [message],
  });
}

/**
 * Checks whether a nested persisted value contains a message UID.
 * Supports either array-based or Beacon-keyed object-based state.
 */
function containsMessageId(
  value: unknown,
  messageUid: string,
): boolean {
  if (value === messageUid) {
    return true;
  }

  if (Array.isArray(value)) {
    return value.some((item) =>
      containsMessageId(item, messageUid),
    );
  }

  if (value && typeof value === 'object') {
    return Object.values(value).some((item) =>
      containsMessageId(item, messageUid),
    );
  }

  return false;
}

function getSavedNotificationState() {
  return JSON.parse(
    localStorage.getItem('ant61-notification-state-v1') || '{}',
  );
}

// =========================================
// TESTS
// =========================================

describe('Dashboard - Vitest Tests', () => {
  beforeEach(() => {
    localStorage.clear();

    MockWebSocket.instances = [];

    vi.stubGlobal('WebSocket', MockWebSocket);

    vi.clearAllMocks();

    mockedGetBeaconLocations.mockResolvedValue(beacons);
    mockedGetMessagesByBeacon.mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  // =========================================
  // INITIAL LOADING
  // =========================================

  it('loads and displays the Beacons returned by the API', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    expect(screen.getByTestId('beacon-count')).toHaveTextContent('3');

    // Each Beacon appears once on the map and once in the Beacon panel.
    expect(screen.getAllByText('Beacon Alpha')).toHaveLength(2);
    expect(screen.getAllByText('Beacon Beta')).toHaveLength(2);
    expect(screen.getAllByText('Beacon Gamma')).toHaveLength(2);

    expect(mockedGetBeaconLocations).toHaveBeenCalledOnce();
  });

  it('loads the initial message history for every Beacon', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    expect(mockedGetMessagesByBeacon).toHaveBeenCalledWith(
      beaconOne.uid,
    );

    expect(mockedGetMessagesByBeacon).toHaveBeenCalledWith(
      beaconTwo.uid,
    );

    expect(mockedGetMessagesByBeacon).toHaveBeenCalledWith(
      beaconThree.uid,
    );
  });

  it('shows an error when Beacon locations cannot be loaded', async () => {
    mockedGetBeaconLocations.mockRejectedValue(
      new Error('Unable to connect to the Beacon API.'),
    );

    renderDashboard();

    expect(
      await screen.findByTestId('dashboard-error'),
    ).toHaveTextContent('Unable to connect to the Beacon API.');

    expect(screen.getByTestId('loading')).toHaveTextContent('false');
  });

  // =========================================
  // BEACON SELECTION
  // =========================================

  it('allows the user to select a Beacon from the Beacon panel', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    fireEvent.click(
      screen.getByTestId(`select-${beaconOne.uid}`),
    );

    expect(screen.getByTestId('selected-beacon')).toHaveTextContent(
      beaconOne.uid,
    );

    expect(screen.getByTestId('map-selected-beacon')).toHaveTextContent(
      beaconOne.uid,
    );

    expect(screen.getByTestId('telemetry-panel')).toBeInTheDocument();
    expect(screen.getByTestId('message-operation-panel')).toBeInTheDocument();

    expect(screen.getByTestId('telemetry-beacon')).toHaveTextContent(
      'Beacon Alpha',
    );

    expect(document.querySelector('.dashboard')).toHaveClass(
      'dashboard--selected',
    );
  });

  it('allows the user to select a Beacon from the map', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    fireEvent.click(
      screen.getByTestId(`map-select-${beaconTwo.uid}`),
    );

    expect(screen.getByTestId('selected-beacon')).toHaveTextContent(
      beaconTwo.uid,
    );

    expect(screen.getByTestId('telemetry-beacon')).toHaveTextContent(
      'Beacon Beta',
    );
  });

  it('clears the current Beacon selection', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    fireEvent.click(
      screen.getByTestId(`select-${beaconOne.uid}`),
    );

    fireEvent.click(screen.getByTestId('clear-selection'));

    expect(screen.getByTestId('selected-beacon')).toHaveTextContent(
      'none',
    );

    expect(
      screen.queryByTestId('telemetry-panel'),
    ).not.toBeInTheDocument();

    expect(
      screen.queryByTestId('message-operation-panel'),
    ).not.toBeInTheDocument();

    expect(document.querySelector('.dashboard')).not.toHaveClass(
      'dashboard--selected',
    );
  });

  // =========================================
  // BEACON FILTERING
  // =========================================

  it('passes Team filter changes to the Beacon panel', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    fireEvent.click(screen.getByTestId('filter-team'));

    expect(screen.getByTestId('team-filter')).toHaveTextContent(
      teamTwo,
    );
  });

  it('passes Satellite filter changes to the Beacon panel', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    fireEvent.click(screen.getByTestId('filter-satellite'));

    expect(screen.getByTestId('satellite-filter')).toHaveTextContent(
      satelliteTwo,
    );
  });

  it('can hide other Beacons from the map', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    fireEvent.click(
      screen.getByTestId(`select-${beaconOne.uid}`),
    );

    fireEvent.click(
      screen.getByTestId('toggle-hide-other-beacons'),
    );

    expect(
      screen.getByTestId('hide-other-beacons-value'),
    ).toHaveTextContent('true');

    expect(screen.getByTestId('map-beacon-count')).toHaveTextContent(
      '1',
    );
  });

  // =========================================
  // LIVE TELEMETRY
  // =========================================

  it('creates a telemetry WebSocket for each Beacon', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    const telemetrySockets = getTelemetrySockets();

    expect(telemetrySockets).toHaveLength(3);
  });

  it('updates the selected Beacon with live telemetry', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    fireEvent.click(
      screen.getByTestId(`select-${beaconOne.uid}`),
    );

    const socket = getTelemetrySocket(beaconOne.uid);

    expect(socket).toBeDefined();

    if (!socket) {
      throw new Error('Telemetry WebSocket for Beacon Alpha was not found.');
    }

    emitSocketMessage(socket, {
      type: 'telemetry',
      beaconUid: beaconOne.uid,
      data: [telemetryOne],
    });

    await waitFor(() => {
      expect(
        screen.getByTestId('telemetry-temperature'),
      ).toHaveTextContent('24.5');
    });

    expect(
      screen.getByTestId('telemetry-latitude'),
    ).toHaveTextContent('-33.8688');
  });

  it('does not replace newer telemetry with an older update', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    fireEvent.click(
      screen.getByTestId(`select-${beaconOne.uid}`),
    );

    const socket = getTelemetrySocket(beaconOne.uid);

    expect(socket).toBeDefined();

    if (!socket) {
      throw new Error('Telemetry WebSocket for Beacon Alpha was not found.');
    }

    emitSocketMessage(socket, {
      type: 'telemetry',
      beaconUid: beaconOne.uid,
      data: [newerTelemetry],
    });

    await waitFor(() => {
      expect(
        screen.getByTestId('telemetry-temperature'),
      ).toHaveTextContent('29.5');
    });

    emitSocketMessage(socket, {
      type: 'telemetry',
      beaconUid: beaconOne.uid,
      data: [olderTelemetry],
    });

    expect(
      screen.getByTestId('telemetry-temperature'),
    ).toHaveTextContent('29.5');
  });

  it('ignores telemetry that belongs to a different Beacon', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    fireEvent.click(
      screen.getByTestId(`select-${beaconOne.uid}`),
    );

    const socket = getTelemetrySocket(beaconOne.uid);

    expect(socket).toBeDefined();

    if (!socket) {
      throw new Error('Telemetry WebSocket for Beacon Alpha was not found.');
    }

    emitSocketMessage(socket, {
      type: 'telemetry',
      beaconUid: beaconOne.uid,
      data: [
        {
          ...telemetryOne,
          beacon_uid: beaconTwo.uid,
        },
      ],
    });

    expect(
      screen.getByTestId('telemetry-temperature'),
    ).toHaveTextContent('No telemetry');
  });

  // =========================================
  // MESSAGE HISTORY AND CACHING
  // =========================================

  it('loads historical messages into the selected Beacon panel', async () => {
    mockedGetMessagesByBeacon.mockImplementation(
      async (uid) =>
        uid === beaconOne.uid
          ? [historicalMessage]
          : [],
    );

    renderDashboard();

    await waitForDashboardToLoad();

    fireEvent.click(
      screen.getByTestId(`select-${beaconOne.uid}`),
    );

    expect(
      await screen.findByText('historical-message'),
    ).toBeInTheDocument();

    expect(
      screen.getByTestId('cached-message-count'),
    ).toHaveTextContent('1');
  });

  it('does not create notifications for messages in the initial history', async () => {
    mockedGetMessagesByBeacon.mockImplementation(
      async (uid) =>
        uid === beaconOne.uid
          ? [historicalMessage]
          : [],
    );

    renderDashboard();

    await waitForDashboardToLoad();

    await waitFor(() => {
      expect(
        screen.getByTestId('notification-count'),
      ).toHaveTextContent('0');
    });

    const savedState = getSavedNotificationState();

    expect(
      containsMessageId(
        savedState.knownMessageIds,
        historicalMessage.uid,
      ),
    ).toBe(true);

    expect(
      containsMessageId(
        savedState.unseenMessageIds,
        historicalMessage.uid,
      ),
    ).toBe(false);
  });

  it('merges live messages into the cached message history', async () => {
    mockedGetMessagesByBeacon.mockImplementation(
      async (uid) =>
        uid === beaconOne.uid
          ? [historicalMessage]
          : [],
    );

    renderDashboard();

    await waitForDashboardToLoad();

    fireEvent.click(
      screen.getByTestId(`select-${beaconOne.uid}`),
    );

    await screen.findByText('historical-message');

    emitLiveMessage(upstreamMessage);

    await waitFor(() => {
      expect(
        screen.getByTestId('cached-message-count'),
      ).toHaveTextContent('2');
    });

    expect(
      screen.getByText('upstream-message'),
    ).toBeInTheDocument();
  });

  // =========================================
  // LIVE MESSAGE NOTIFICATIONS
  // =========================================

  it('creates a notification for a new downstream message', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    emitLiveMessage(liveMessage);

    await waitFor(() => {
      expect(
        screen.getByTestId('notification-count'),
      ).toHaveTextContent('1');
    });

    expect(screen.getByText('live-message')).toBeInTheDocument();

    const savedState = getSavedNotificationState();

    expect(
      containsMessageId(
        savedState.unseenMessageIds,
        liveMessage.uid,
      ),
    ).toBe(true);
  });

  it('does not create a notification for an upstream message', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    emitLiveMessage(upstreamMessage);

    expect(
      screen.getByTestId('notification-count'),
    ).toHaveTextContent('0');
  });

  it('does not create duplicate notifications for the same message', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    emitLiveMessage(liveMessage);
    emitLiveMessage(liveMessage);

    await waitFor(() => {
      expect(
        screen.getByTestId('notification-count'),
      ).toHaveTextContent('1');
    });
  });

  it('does not show a floating notification when its Beacon is selected', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    fireEvent.click(
      screen.getByTestId(`select-${beaconOne.uid}`),
    );

    emitLiveMessage(liveMessage);

    await waitFor(() => {
      const savedState = getSavedNotificationState();

      expect(
        containsMessageId(
          savedState.unseenMessageIds,
          liveMessage.uid,
        ),
      ).toBe(true);
    });

    expect(
      screen.getByTestId('notification-count'),
    ).toHaveTextContent('0');
  });

  it('removes a floating notification when dismissed without marking it seen', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    emitLiveMessage(liveMessage);

    await waitFor(() => {
      expect(
        screen.getByTestId('notification-count'),
      ).toHaveTextContent('1');
    });

    fireEvent.click(
      screen.getByTestId(`dismiss-${liveMessage.uid}`),
    );

    expect(
      screen.getByTestId('notification-count'),
    ).toHaveTextContent('0');

    const savedState = getSavedNotificationState();

    expect(
      containsMessageId(
        savedState.unseenMessageIds,
        liveMessage.uid,
      ),
    ).toBe(true);
  });

  it('marks an individual message as seen', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    emitLiveMessage(liveMessage);

    await waitFor(() => {
      expect(
        screen.getByTestId('notification-count'),
      ).toHaveTextContent('1');
    });

    fireEvent.click(
      screen.getByTestId(`select-${beaconOne.uid}`),
    );

    await waitFor(() => {
      expect(
        screen.getByTestId('unseen-message-count'),
      ).toHaveTextContent('1');
    });

    fireEvent.click(
      screen.getByTestId(`mark-seen-${liveMessage.uid}`),
    );

    await waitFor(() => {
      expect(
        screen.getByTestId('unseen-message-count'),
      ).toHaveTextContent('0');
    });

    const savedState = getSavedNotificationState();

    expect(
      containsMessageId(
        savedState.unseenMessageIds,
        liveMessage.uid,
      ),
    ).toBe(false);
  });

  it('marks all unseen messages as seen', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    emitLiveMessage(liveMessage);

    await waitFor(() => {
      expect(
        containsMessageId(
          getSavedNotificationState().unseenMessageIds,
          liveMessage.uid,
        ),
      ).toBe(true);
    });

    fireEvent.click(screen.getByTestId('mark-all-seen'));

    await waitFor(() => {
      const savedState = getSavedNotificationState();

      expect(
        containsMessageId(
          savedState.unseenMessageIds,
          liveMessage.uid,
        ),
      ).toBe(false);
    });

    expect(
      screen.getByTestId('notification-count'),
    ).toHaveTextContent('0');
  });

  // =========================================
  // NOTIFICATION PREFERENCES
  // =========================================

  it('allows notifications to be disabled for the selected Beacon', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    fireEvent.click(
      screen.getByTestId(`select-${beaconOne.uid}`),
    );

    expect(
      screen.getByTestId('notification-enabled'),
    ).toHaveTextContent('true');

    fireEvent.click(
      screen.getByTestId('toggle-notifications'),
    );

    expect(
      screen.getByTestId('notification-enabled'),
    ).toHaveTextContent('false');

    emitLiveMessage(liveMessage);

    await waitFor(() => {
      const savedSettings = JSON.parse(
        localStorage.getItem('ant61-dashboard-settings') || '{}',
      );

      expect(
        savedSettings.notifications.enabledByBeacon[beaconOne.uid],
      ).toBe(false);
    });

    expect(
      screen.getByTestId('notification-count'),
    ).toHaveTextContent('0');
  });

  // =========================================
  // NOTIFICATION OPENING
  // =========================================

  it('selects the relevant Beacon when a notification is opened', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    emitLiveMessage(liveMessage);

    await waitFor(() => {
      expect(
        screen.getByTestId('notification-count'),
      ).toHaveTextContent('1');
    });

    fireEvent.click(
      screen.getByTestId(`open-${liveMessage.uid}`),
    );

    expect(
      screen.getByTestId('selected-beacon'),
    ).toHaveTextContent(beaconOne.uid);

    expect(
      screen.getByTestId('telemetry-beacon'),
    ).toHaveTextContent('Beacon Alpha');

    expect(
      screen.getByTestId('notification-count'),
    ).toHaveTextContent('0');
  });

  // =========================================
  // PANEL RESIZING
  // =========================================

  it('shows the panel resize handles when a Beacon is selected', async () => {
    renderDashboard();

    await waitForDashboardToLoad();

    expect(
      screen.queryByRole('separator', {
        name: 'Resize Beacon and Telemetry panel height',
      }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByTestId(`select-${beaconOne.uid}`),
    );

    expect(
      screen.getByRole('separator', {
        name: 'Resize Beacon and Telemetry panel height',
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole('separator', {
        name: 'Resize Beacon and Telemetry panel widths',
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole('separator', {
        name: 'Resize Message Operation panel',
      }),
    ).toBeInTheDocument();
  });
});