/**
 * MessageOperationPanelTest.tsx
 *
 * Tests message operations, message history, event timelines,
 * notifications, upstream submissions, OBC reset tasks,
 * task results and panel resizing.
 */

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import MessageOperationPanel from '../../components/MessageOperationPanel';

import type {
  Beacon,
  Message,
  MessageEvent,
  TaskResult,
} from '../../api/telemetry';

import {
  getMessagesByBeacon,
  getMessageEventHistory,
  sendMessage,
  sendOBCReset,
} from '../../api/telemetry';

// =========================================
// MOCKS
// =========================================

const mocks = vi.hoisted(() => ({
  getMessagesByBeacon: vi.fn(),
  getMessageEventHistory: vi.fn(),
  sendMessage: vi.fn(),
  sendOBCReset: vi.fn(),

  submittedTasks: [] as Array<{
    taskUid: string;
    operationId: string;
    beaconUid: string;
    taskType: number;
    submittedAt: string;
  }>,

  setSubmittedTasks: vi.fn(),
}));

vi.mock('../../api/telemetry', () => ({
  getMessagesByBeacon: mocks.getMessagesByBeacon,
  getMessageEventHistory: mocks.getMessageEventHistory,
  sendMessage: mocks.sendMessage,
  sendOBCReset: mocks.sendOBCReset,
}));

vi.mock('../../Context/SubmittedTasksContext', () => ({
  useSubmittedTasks: () => ({
    submittedTasks: mocks.submittedTasks,
    setSubmittedTasks: mocks.setSubmittedTasks,
  }),
}));

// =========================================
// WEBSOCKET MOCK
// =========================================

type MockListener = {
  callback: (event: any) => void;
  once: boolean;
};

class MockWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  readyState = MockWebSocket.CONNECTING;

  sentMessages: string[] = [];

  url: string;

  listeners = new Map<string, MockListener[]>();

  constructor(url: string) {
    this.url = url;
  }

  addEventListener(
    type: string,
    callback: (event: any) => void,
    options?: boolean | AddEventListenerOptions,
  ) {
    const existing = this.listeners.get(type) || [];

    const once =
      typeof options === 'object' &&
      options !== null &&
      Boolean(options.once);

    this.listeners.set(type, [
      ...existing,
      { callback, once },
    ]);
  }

  removeEventListener(
    type: string,
    callback: (event: any) => void,
  ) {
    const existing = this.listeners.get(type) || [];

    this.listeners.set(
      type,
      existing.filter(
        (listener) => listener.callback !== callback,
      ),
    );
  }

  send(message: string) {
    if (this.readyState !== MockWebSocket.OPEN) {
      throw new Error('WebSocket is not open.');
    }

    this.sentMessages.push(message);
  }

  close() {
    if (
      this.readyState === MockWebSocket.CLOSED ||
      this.readyState === MockWebSocket.CLOSING
    ) {
      return;
    }

    this.readyState = MockWebSocket.CLOSED;

    this.dispatch('close', {
      code: 1000,
      reason: 'Normal closure',
      wasClean: true,
    });
  }

  dispatch(type: string, event: any = {}) {
    const eventWithTarget = {
      ...event,
      type,
      target: this,
      currentTarget: this,
    };

    const existing = this.listeners.get(type) || [];

    existing.forEach((listener) => {
      listener.callback(eventWithTarget);
    });

    this.listeners.set(
      type,
      existing.filter((listener) => !listener.once),
    );
  }

  open() {
    this.readyState = MockWebSocket.OPEN;
    this.dispatch('open');
  }

  receive(data: unknown) {
    this.dispatch('message', {
      data: JSON.stringify(data),
    });
  }

  fail() {
    this.dispatch('error', {
      message: 'WebSocket connection failed',
    });
  }
}

const websocketInstances: MockWebSocket[] = [];

// =========================================
// FIXTURES
// =========================================

const beaconFixture: Beacon = {
  uid: '985141ba-f0f6-44bd-81ff-31a91fdf1925',
  alias: 'Beacon Alpha',
  status: 'activated',
  team_uid: '11111111-1111-1111-1111-111111111111',
  satellite_uid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  location: null,
  beacon_type: 'M',
};

const today = new Date().toISOString();

function createMessage(
  overrides: Partial<Message> = {},
): Message {
  return {
    uid: 'message-001',
    created_at: today,
    updated_at: today,
    beacon_uid: beaconFixture.uid,

    custom_id: '1001',

    direction: 'downstream',
    payload_crc: 'CRC-123',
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
  uid: 'message-002',
  custom_id: '1002',
  direction: 'upstream',
  payload_string: 'Outgoing test message',
  current_node: 'obc',
});

const eventFixture: MessageEvent = {
  message_uuid: downstreamMessage.uid,
  happened_at: today,
  event_type: 'message_delivered',
  description: 'Message successfully delivered to Mission Control.',
  error_code: null,
  icd_payload: null,
  iridium_message_uuid: null,
  type_id: 1,
};

const taskResultFixture: TaskResult = {
  uid: 'task-result-001',
  created_at: today,
  operation_ID: 'operation-001',
  payload_length: 8,
  payload_crc: 'CRC-TASK',
  payload: 'Reset response',
  error_description: null,
  task_type: 11,
};

// =========================================
// RENDER HELPERS
// =========================================

function renderMessageOperationPanel(
  options: {
    beacon?: Beacon;
    messages?: Message[];
    notificationEnabled?: boolean;
    unseenMessageIds?: string[];
    openMessageRequest?: {
      messageUid: string;
      requestId: number;
    } | null;
    onNotificationEnabledChange?: (enabled: boolean) => void;
    onMessageSeen?: (beaconUid: string, messageUid: string) => void;
  } = {},
) {
  const props = {
    beacon: options.beacon || beaconFixture,
    cachedMessages: options.messages || [],
    notificationEnabled: options.notificationEnabled ?? true,
    onNotificationEnabledChange:
      options.onNotificationEnabledChange || vi.fn(),
    openMessageRequest: options.openMessageRequest ?? null,
    unseenMessageIds: options.unseenMessageIds || [],
    onMessageSeen: options.onMessageSeen || vi.fn(),
  };

  return {
    ...render(
      <MessageOperationPanel {...props} />,
    ),
    props,
  };
}

async function waitForMessagesToLoad() {
  await waitFor(() => {
    expect(getMessagesByBeacon).toHaveBeenCalled();
  });

  await waitFor(() => {
    expect(
      screen.queryByText('Loading messages...'),
    ).not.toBeInTheDocument();
  });
}

function openMessageHistory() {
  fireEvent.click(
    screen.getByRole('button', {
      name: /Message History/i,
    }),
  );
}

function openTaskResults() {
  fireEvent.click(
    screen.getByRole('button', {
      name: /Task Results/i,
    }),
  );
}

function openWebSocket(socket: MockWebSocket) {
  act(() => {
    socket.open();
  });
}

function receiveTaskResults(
  socket: MockWebSocket,
  data: TaskResult[],
  beaconAlias = beaconFixture.alias,
) {
  act(() => {
    socket.receive({
      type: 'taskResults',
      beaconAlias,
      data,
    });
  });
}

// =========================================
// TESTS
// =========================================

describe('MessageOperationPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.submittedTasks = [];

    // Keep the default request pending.
    // Individual tests resolve it when they need loaded messages.
    // This prevents unrelated asynchronous updates in synchronous tests.
    mocks.getMessagesByBeacon.mockReturnValue(
      new Promise(() => {}),
    );

    mocks.getMessageEventHistory.mockResolvedValue([]);

    mocks.sendMessage.mockResolvedValue({
      uid: 'new-message-001',
    });

    mocks.sendOBCReset.mockResolvedValue({
      taskUid: 'task-001',
      operationId: 'operation-001',
    });

    websocketInstances.length = 0;

    class TestWebSocket extends MockWebSocket {
      constructor(url: string) {
        super(url);
        websocketInstances.push(this);
      }
    }

    vi.stubGlobal('WebSocket', TestWebSocket);

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.spyOn(window, 'prompt').mockReturnValue('RESET');
  });

  // =========================================
  // PANEL RENDERING
  // =========================================

  describe('Panel rendering', () => {
    it('renders the panel header and selected Beacon alias', () => {
      renderMessageOperationPanel();

      expect(
        screen.getByRole('heading', {
          name: 'MESSAGE OPERATIONS',
        }),
      ).toBeInTheDocument();

      expect(
        screen.getByText('Active Beacon: Beacon Alpha'),
      ).toBeInTheDocument();
    });

    it('displays a fallback name when the Beacon has no alias', () => {
      const beacon = {
        ...beaconFixture,
        alias: null,
      };

      renderMessageOperationPanel({ beacon });

      expect(
        screen.getByText('Active Beacon: Unnamed Beacon'),
      ).toBeInTheDocument();
    });

    it('renders the Downstream and Upstream sections', () => {
      renderMessageOperationPanel();

      expect(
        screen.getByRole('heading', {
          name: 'DOWNSTREAM',
        }),
      ).toBeInTheDocument();

      expect(
        screen.getByRole('heading', {
          name: 'UPSTREAM',
        }),
      ).toBeInTheDocument();
    });

    it('displays the three Downstream tabs', () => {
      renderMessageOperationPanel();

      expect(
        screen.getByRole('button', {
          name: /Incoming Messages/i,
        }),
      ).toBeInTheDocument();

      expect(
        screen.getByRole('button', {
          name: /Message History/i,
        }),
      ).toBeInTheDocument();

      expect(
        screen.getByRole('button', {
          name: /Task Results/i,
        }),
      ).toBeInTheDocument();
    });

    it('displays the Upstream message and task tabs', () => {
      renderMessageOperationPanel();

      expect(
        screen.getByRole('button', {
          name: 'Send Messages',
        }),
      ).toBeInTheDocument();

      expect(
        screen.getByRole('button', {
          name: 'Tasks',
        }),
      ).toBeInTheDocument();
    });

    it('displays the message loading state initially', () => {
      renderMessageOperationPanel();

      expect(
        screen.getByText('Loading messages...'),
      ).toBeInTheDocument();
    });

    it('loads messages belonging to the selected Beacon', async () => {
      renderMessageOperationPanel();

      await waitFor(() => {
        expect(getMessagesByBeacon).toHaveBeenCalledWith(
          beaconFixture.uid,
        );
      });
    });

    it('displays an empty incoming state when no messages exist', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([]);

      renderMessageOperationPanel();

      await waitForMessagesToLoad();

      expect(
        screen.getByText('No incoming messages available.'),
      ).toBeInTheDocument();
    });

    it('displays an error when loading messages fails', async () => {
      mocks.getMessagesByBeacon.mockRejectedValue(
        new Error('Message API unavailable'),
      );

      renderMessageOperationPanel();

      expect(
        await screen.findByText('Message API unavailable'),
      ).toBeInTheDocument();
    });
  });

  // =========================================
  // INCOMING MESSAGES
  // =========================================

  describe('Incoming messages', () => {
    it('displays incoming messages from the selected Beacon', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      renderMessageOperationPanel();

      expect(
        await screen.findByText('Test message'),
      ).toBeInTheDocument();

      expect(
        screen.getByText('Custom ID: 1001'),
      ).toBeInTheDocument();
    });

    it('does not display outgoing messages in Incoming Messages', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
        upstreamMessage,
      ]);

      renderMessageOperationPanel();

      expect(
        await screen.findByText('Test message'),
      ).toBeInTheDocument();

      expect(
        screen.queryByText('Outgoing test message'),
      ).not.toBeInTheDocument();
    });

    it('displays the number of incoming messages', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
        createMessage({
          uid: 'message-003',
          custom_id: '1003',
        }),
        upstreamMessage,
      ]);

      renderMessageOperationPanel();

      await waitForMessagesToLoad();

      expect(
        screen.getByRole('button', {
          name: /Incoming Messages/i,
        }),
      ).toHaveTextContent('2');
    });

    it('displays an unseen indicator for unseen incoming messages', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      renderMessageOperationPanel({
        unseenMessageIds: [downstreamMessage.uid],
      });

      expect(
        await screen.findByLabelText('Unseen message'),
      ).toBeInTheDocument();
    });

    it('does not display an unseen indicator for outgoing messages', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        upstreamMessage,
      ]);

      renderMessageOperationPanel({
        unseenMessageIds: [upstreamMessage.uid],
      });

      await waitForMessagesToLoad();

      expect(
        screen.queryByLabelText('Unseen message'),
      ).not.toBeInTheDocument();
    });

    it('shows notification controls when unseen incoming messages exist', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      renderMessageOperationPanel({
        unseenMessageIds: [downstreamMessage.uid],
      });

      expect(
        await screen.findByLabelText(
          'Toggle notifications for this Beacon',
        ),
      ).toBeInTheDocument();
    });

    it('hides notification controls when no unseen incoming messages exist', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      renderMessageOperationPanel();

      await waitForMessagesToLoad();

      expect(
        screen.queryByLabelText(
          'Toggle notifications for this Beacon',
        ),
      ).not.toBeInTheDocument();
    });

    it('reflects the current notification preference', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      renderMessageOperationPanel({
        notificationEnabled: false,
        unseenMessageIds: [downstreamMessage.uid],
      });

      const toggle = await screen.findByLabelText(
        'Toggle notifications for this Beacon',
      );

      expect(toggle).not.toBeChecked();
    });

    it('notifies the parent when the notification preference changes', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      const onNotificationEnabledChange = vi.fn();

      renderMessageOperationPanel({
        notificationEnabled: true,
        unseenMessageIds: [downstreamMessage.uid],
        onNotificationEnabledChange,
      });

      const toggle = await screen.findByLabelText(
        'Toggle notifications for this Beacon',
      );

      fireEvent.click(toggle);

      expect(
        onNotificationEnabledChange,
      ).toHaveBeenCalledWith(false);
    });

    it('marks an incoming message as seen when expanded', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      const onMessageSeen = vi.fn();

      renderMessageOperationPanel({
        unseenMessageIds: [downstreamMessage.uid],
        onMessageSeen,
      });

      fireEvent.click(
        await screen.findByRole('button', {
          name: /Custom ID: 1001/i,
        }),
      );

      expect(onMessageSeen).toHaveBeenCalledWith(
        beaconFixture.uid,
        downstreamMessage.uid,
      );
    });

    it('marks all unseen incoming messages as seen', async () => {
      const secondMessage = createMessage({
        uid: 'message-003',
        custom_id: '1003',
      });

      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
        secondMessage,
      ]);

      const onMessageSeen = vi.fn();

      renderMessageOperationPanel({
        unseenMessageIds: [
          downstreamMessage.uid,
          secondMessage.uid,
        ],
        onMessageSeen,
      });

      fireEvent.click(
        await screen.findByRole('button', {
          name: /MARK ALL SEEN/i,
        }),
      );

      expect(onMessageSeen).toHaveBeenCalledTimes(2);

      expect(onMessageSeen).toHaveBeenCalledWith(
        beaconFixture.uid,
        downstreamMessage.uid,
      );

      expect(onMessageSeen).toHaveBeenCalledWith(
        beaconFixture.uid,
        secondMessage.uid,
      );
    });

    it('can filter incoming messages to show only unseen messages', async () => {
      const secondMessage = createMessage({
        uid: 'message-003',
        custom_id: '1003',
        payload_string: 'Previously seen message',
      });

      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
        secondMessage,
      ]);

      renderMessageOperationPanel({
        unseenMessageIds: [downstreamMessage.uid],
      });

      expect(
        await screen.findByText('Test message'),
      ).toBeInTheDocument();

      expect(
        screen.getByText('Previously seen message'),
      ).toBeInTheDocument();

      fireEvent.click(
        screen.getByLabelText('Show all incoming messages'),
      );

      expect(
        screen.getByText('Test message'),
      ).toBeInTheDocument();

      expect(
        screen.queryByText('Previously seen message'),
      ).not.toBeInTheDocument();
    });

    it('keeps unseen messages visible when filtering to unseen messages', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      renderMessageOperationPanel({
        unseenMessageIds: [downstreamMessage.uid],
      });

      expect(
        await screen.findByText('Test message'),
      ).toBeInTheDocument();

      fireEvent.click(
        screen.getByLabelText('Show all incoming messages'),
      );

      expect(
        screen.getByText('Test message'),
      ).toBeInTheDocument();
    });
  });

  // =========================================
  // MESSAGE DETAILS
  // =========================================

  describe('Message details', () => {
    it('expands a message to display its technical information', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      renderMessageOperationPanel();

      fireEvent.click(
        await screen.findByRole('button', {
          name: /Custom ID: 1001/i,
        }),
      );

      expect(
        screen.getByText('MESSAGE INFORMATION'),
      ).toBeInTheDocument();

      expect(
        screen.getByText('Message UID'),
      ).toBeInTheDocument();

      expect(
        screen.getByText(downstreamMessage.uid),
      ).toBeInTheDocument();

      expect(
        screen.getByText('Payload length'),
      ).toBeInTheDocument();

      expect(
        screen.getByText('12 bytes'),
      ).toBeInTheDocument();
    });

    it('displays the correct downstream direction', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      renderMessageOperationPanel();

      fireEvent.click(
        await screen.findByRole('button', {
          name: /Custom ID: 1001/i,
        }),
      );

      expect(
        screen.getByText(
          'DOWNSTREAM: OBC → MISSION CONTROL',
        ),
      ).toBeInTheDocument();
    });

    it('displays the correct upstream direction in Message History', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        upstreamMessage,
      ]);

      renderMessageOperationPanel();

      await waitForMessagesToLoad();

      openMessageHistory();

      const messageButton = screen.getByRole('button', {
        name: /Custom ID: 1002/i,
      });

      await act(async () => {
        fireEvent.click(messageButton);
      });

      expect(
        screen.getByText(
          'UPSTREAM: MISSION CONTROL → OBC',
        ),
      ).toBeInTheDocument();
    });

    it('displays message delivery progress', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      renderMessageOperationPanel();

      fireEvent.click(
        await screen.findByRole('button', {
          name: /Custom ID: 1001/i,
        }),
      );

      expect(
        screen.getByText('DELIVERY PROGRESS BY NETWORK STAGE'),
      ).toBeInTheDocument();

      expect(
        screen.getAllByText('100%'),
      ).toHaveLength(6);
    });

    it('highlights the current reported network node', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      renderMessageOperationPanel();

      fireEvent.click(
        await screen.findByRole('button', {
          name: /Custom ID: 1001/i,
        }),
      );

      expect(
        screen.getByText('CURRENT REPORTED NODE'),
      ).toBeInTheDocument();
    });

    it('displays unavailable progress when a stage has no numeric value', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        createMessage({
          mission_control_progress: null as unknown as number,
        }),
      ]);

      renderMessageOperationPanel();

      fireEvent.click(
        await screen.findByRole('button', {
          name: /Custom ID: 1001/i,
        }),
      );

      expect(
        screen.getByText('N/A'),
      ).toBeInTheDocument();
    });

    it('clamps progress values to the valid percentage range', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        createMessage({
          mission_control_progress: 150,
        }),
      ]);

      renderMessageOperationPanel();

      fireEvent.click(
        await screen.findByRole('button', {
          name: /Custom ID: 1001/i,
        }),
      );

      const progressFill = document.querySelector(
        '.message-operation-panel__progress-fill',
      ) as HTMLElement;

      expect(progressFill.style.width).toBe('100%');
    });

    it('displays the readable message payload', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      renderMessageOperationPanel();

      fireEvent.click(
        await screen.findByRole('button', {
          name: /Custom ID: 1001/i,
        }),
      );

      expect(
        screen.getAllByText('MESSAGE PAYLOAD'),
      ).toHaveLength(2);

      // The payload appears in both the message preview
      // and the expanded technical information.
      expect(
        screen.getAllByText('Test message'),
      ).toHaveLength(2);
    });

    it('displays Base64 payload bytes when available', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        createMessage({
          payload_bytes: 'SGVsbG8=',
        }),
      ]);

      renderMessageOperationPanel();

      fireEvent.click(
        await screen.findByRole('button', {
          name: /Custom ID: 1001/i,
        }),
      );

      expect(
        screen.getByText('BASE64 PAYLOAD BYTES'),
      ).toBeInTheDocument();

      expect(
        screen.getByText('SGVsbG8='),
      ).toBeInTheDocument();
    });

    it('displays fallback text when no readable payload exists', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        createMessage({
          payload_string: null,
        }),
      ]);

      renderMessageOperationPanel();

      fireEvent.click(
        await screen.findByRole('button', {
          name: /Custom ID: 1001/i,
        }),
      );

      expect(
        screen.getByText(
          'No readable text payload available.',
        ),
      ).toBeInTheDocument();
    });

    it('collapses message details when the message is clicked again', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      renderMessageOperationPanel();

      const messageButton = await screen.findByRole('button', {
        name: /Custom ID: 1001/i,
      });

      fireEvent.click(messageButton);

      expect(
        screen.getByText('MESSAGE INFORMATION'),
      ).toBeInTheDocument();

      fireEvent.click(messageButton);

      expect(
        screen.queryByText('MESSAGE INFORMATION'),
      ).not.toBeInTheDocument();
    });

    it('opens a message requested through a notification', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      const onMessageSeen = vi.fn();

      renderMessageOperationPanel({
        openMessageRequest: {
          messageUid: downstreamMessage.uid,
          requestId: 1,
        },
        onMessageSeen,
      });

      expect(
        await screen.findByText('MESSAGE INFORMATION'),
      ).toBeInTheDocument();

      expect(onMessageSeen).toHaveBeenCalledWith(
        beaconFixture.uid,
        downstreamMessage.uid,
      );
    });
  });

  // =========================================
  // MESSAGE HISTORY
  // =========================================

  describe('Message History', () => {
    it('displays both upstream and downstream messages by default', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
        upstreamMessage,
      ]);

      renderMessageOperationPanel();

      await waitForMessagesToLoad();

      openMessageHistory();

      expect(
        screen.getByText('Test message'),
      ).toBeInTheDocument();

      expect(
        screen.getByText('Outgoing test message'),
      ).toBeInTheDocument();
    });

    it('filters history to downstream messages', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
        upstreamMessage,
      ]);

      renderMessageOperationPanel();

      await waitForMessagesToLoad();

      openMessageHistory();

      fireEvent.click(
        screen.getByRole('button', {
          name: /^Downstream/i,
        }),
      );

      expect(
        screen.getByText('Test message'),
      ).toBeInTheDocument();

      expect(
        screen.queryByText('Outgoing test message'),
      ).not.toBeInTheDocument();
    });

    it('filters history to upstream messages', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
        upstreamMessage,
      ]);

      renderMessageOperationPanel();

      await waitForMessagesToLoad();

      openMessageHistory();

      fireEvent.click(
        screen.getByRole('button', {
          name: /^Upstream/i,
        }),
      );

      expect(
        screen.getByText('Outgoing test message'),
      ).toBeInTheDocument();

      expect(
        screen.queryByText('Test message'),
      ).not.toBeInTheDocument();
    });

    it('updates the selected history filter state', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
        upstreamMessage,
      ]);

      renderMessageOperationPanel();

      await waitForMessagesToLoad();

      openMessageHistory();

      const upstreamFilter = screen.getByRole('button', {
        name: /^Upstream/i,
      });

      fireEvent.click(upstreamFilter);

      expect(upstreamFilter).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

    it('loads the event history when a history message is expanded', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      mocks.getMessageEventHistory.mockResolvedValue([
        eventFixture,
      ]);

      renderMessageOperationPanel();

      await waitForMessagesToLoad();

      openMessageHistory();

      fireEvent.click(
        screen.getByRole('button', {
          name: /Custom ID: 1001/i,
        }),
      );

      await waitFor(() => {
        expect(getMessageEventHistory).toHaveBeenCalledWith(
          downstreamMessage.uid,
        );
      });

      expect(
        await screen.findByText('MESSAGE EVENT TIMELINE'),
      ).toBeInTheDocument();

      expect(
        await screen.findByText(
          'Message successfully delivered to Mission Control.',
        ),
      ).toBeInTheDocument();
    });

    it('displays an empty state when a message has no events', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      mocks.getMessageEventHistory.mockResolvedValue([]);

      renderMessageOperationPanel();

      await waitForMessagesToLoad();

      openMessageHistory();

      fireEvent.click(
        screen.getByRole('button', {
          name: /Custom ID: 1001/i,
        }),
      );

      expect(
        await screen.findByText(
          'No events recorded for this message.',
        ),
      ).toBeInTheDocument();
    });

    it('displays an error when event history fails to load', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      mocks.getMessageEventHistory.mockRejectedValue(
        new Error('Event history unavailable'),
      );

      renderMessageOperationPanel();

      await waitForMessagesToLoad();

      openMessageHistory();

      fireEvent.click(
        screen.getByRole('button', {
          name: /Custom ID: 1001/i,
        }),
      );

      expect(
        await screen.findByText('Event history unavailable'),
      ).toBeInTheDocument();
    });

    it('displays event error codes when present', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      mocks.getMessageEventHistory.mockResolvedValue([
        {
          ...eventFixture,
          error_code: 404,
        },
      ]);

      renderMessageOperationPanel();

      await waitForMessagesToLoad();

      openMessageHistory();

      fireEvent.click(
        screen.getByRole('button', {
          name: /Custom ID: 1001/i,
        }),
      );

      expect(
        await screen.findByText('Error code: 404'),
      ).toBeInTheDocument();
    });

    it('displays technical ICD payload details when available', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      mocks.getMessageEventHistory.mockResolvedValue([
        {
          ...eventFixture,
          icd_payload: '{"status":"delivered"}',
        },
      ]);

      renderMessageOperationPanel();

      await waitForMessagesToLoad();

      openMessageHistory();

      fireEvent.click(
        screen.getByRole('button', {
          name: /Custom ID: 1001/i,
        }),
      );

      fireEvent.click(
        await screen.findByText('View technical ICD payload'),
      );

      expect(
        screen.getByText('{"status":"delivered"}'),
      ).toBeInTheDocument();
    });

    it('starts date groups expanded', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      renderMessageOperationPanel();

      await waitForMessagesToLoad();

      openMessageHistory();

      expect(
        screen.getByRole('button', {
          name: /Today/i,
        }),
      ).toHaveAttribute('aria-expanded', 'true');

      expect(
        screen.getByText('Test message'),
      ).toBeInTheDocument();
    });

    it('collapses and expands a date group', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([
        downstreamMessage,
      ]);

      renderMessageOperationPanel();

      await waitForMessagesToLoad();

      openMessageHistory();

      const dateGroup = screen.getByRole('button', {
        name: /Today/i,
      });

      fireEvent.click(dateGroup);

      expect(dateGroup).toHaveAttribute(
        'aria-expanded',
        'false',
      );

      expect(
        screen.queryByText('Test message'),
      ).not.toBeInTheDocument();

      fireEvent.click(dateGroup);

      expect(dateGroup).toHaveAttribute(
        'aria-expanded',
        'true',
      );

      expect(
        screen.getByText('Test message'),
      ).toBeInTheDocument();
    });
  });

  // =========================================
  // UPSTREAM MESSAGE SUBMISSION
  // =========================================

  describe('Upstream message submission', () => {
    it('displays the message composer by default', () => {
      renderMessageOperationPanel();

      expect(
        screen.getByLabelText('MESSAGE PAYLOAD'),
      ).toBeInTheDocument();

      expect(
        screen.getByLabelText('CUSTOM ID (OPTIONAL)'),
      ).toBeInTheDocument();
    });

    it('displays an empty outgoing message state when no upstream messages exist', async () => {
      mocks.getMessagesByBeacon.mockResolvedValue([]);

      renderMessageOperationPanel();

      await waitForMessagesToLoad();

      expect(
        screen.getByText('No outgoing messages available.'),
      ).toBeInTheDocument();
    });

    it('validates an empty payload', () => {
      renderMessageOperationPanel();

      const form = screen.getByLabelText('MESSAGE PAYLOAD')
        .closest('form') as HTMLFormElement;

      fireEvent.submit(form);

      expect(
        screen.getByText('Please enter a message payload.'),
      ).toBeInTheDocument();

      expect(sendMessage).not.toHaveBeenCalled();
    });

    it('validates that the custom ID contains digits only', () => {
      renderMessageOperationPanel();

      fireEvent.change(
        screen.getByLabelText('MESSAGE PAYLOAD'),
        {
          target: {
            value: 'Test upstream payload',
          },
        },
      );

      fireEvent.change(
        screen.getByLabelText('CUSTOM ID (OPTIONAL)'),
        {
          target: {
            value: 'ABC123',
          },
        },
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'SEND MESSAGE',
        }),
      );

      expect(
        screen.getByText(
          'Custom ID must contain digits only.',
        ),
      ).toBeInTheDocument();

      expect(sendMessage).not.toHaveBeenCalled();
    });

    it('submits an upstream message with a custom ID', async () => {
      renderMessageOperationPanel();

      fireEvent.change(
        screen.getByLabelText('MESSAGE PAYLOAD'),
        {
          target: {
            value: 'Reset subsystem',
          },
        },
      );

      fireEvent.change(
        screen.getByLabelText('CUSTOM ID (OPTIONAL)'),
        {
          target: {
            value: '12345',
          },
        },
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'SEND MESSAGE',
        }),
      );

      await waitFor(() => {
        expect(sendMessage).toHaveBeenCalledWith({
          beaconUid: beaconFixture.uid,
          payloadString: 'Reset subsystem',
          customId: '12345',
        });
      });

      expect(
        await screen.findByText(
          'Message successfully submitted.',
        ),
      ).toBeInTheDocument();
    });

    it('submits an upstream message without an optional custom ID', async () => {
      renderMessageOperationPanel();

      fireEvent.change(
        screen.getByLabelText('MESSAGE PAYLOAD'),
        {
          target: {
            value: 'Test payload',
          },
        },
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'SEND MESSAGE',
        }),
      );

      await waitFor(() => {
        expect(sendMessage).toHaveBeenCalledWith({
          beaconUid: beaconFixture.uid,
          payloadString: 'Test payload',
        });
      });
    });

    it('clears the composer after successful submission', async () => {
      renderMessageOperationPanel();

      const payloadInput = screen.getByLabelText(
        'MESSAGE PAYLOAD',
      ) as HTMLTextAreaElement;

      const customIdInput = screen.getByLabelText(
        'CUSTOM ID (OPTIONAL)',
      ) as HTMLInputElement;

      fireEvent.change(payloadInput, {
        target: {
          value: 'Test payload',
        },
      });

      fireEvent.change(customIdInput, {
        target: {
          value: '12345',
        },
      });

      fireEvent.click(
        screen.getByRole('button', {
          name: 'SEND MESSAGE',
        }),
      );

      await screen.findByText(
        'Message successfully submitted.',
      );

      expect(payloadInput).toHaveValue('');
      expect(customIdInput).toHaveValue('');
    });

    it('displays an error when message submission fails', async () => {
      mocks.sendMessage.mockRejectedValue(
        new Error('Message submission failed'),
      );

      renderMessageOperationPanel();

      fireEvent.change(
        screen.getByLabelText('MESSAGE PAYLOAD'),
        {
          target: {
            value: 'Test payload',
          },
        },
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'SEND MESSAGE',
        }),
      );

      expect(
        await screen.findByText('Message submission failed'),
      ).toBeInTheDocument();
    });

    it('refreshes the message list after successful submission', async () => {
      mocks.getMessagesByBeacon
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          createMessage({
            uid: 'new-message-001',
            direction: 'upstream',
            payload_string: 'Newly submitted message',
          }),
        ]);

      renderMessageOperationPanel();

      await waitForMessagesToLoad();

      fireEvent.change(
        screen.getByLabelText('MESSAGE PAYLOAD'),
        {
          target: {
            value: 'Newly submitted message',
          },
        },
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'SEND MESSAGE',
        }),
      );

      await waitFor(() => {
        expect(getMessagesByBeacon).toHaveBeenCalledTimes(2);
      });
    });
  });

  // =========================================
  // OBC RESET TASK OPERATIONS
  // =========================================

  describe('OBC Reset task operations', () => {
    it('displays the OBC Reset task information', () => {
      renderMessageOperationPanel();

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Tasks',
        }),
      );

      expect(
        screen.getByRole('heading', {
          name: 'OBC Reset',
        }),
      ).toBeInTheDocument();

      expect(
        screen.getByText('11 — OBC Reset'),
      ).toBeInTheDocument();

      expect(
        screen.getByRole('button', {
          name: 'SUBMIT OBC RESET',
        }),
      ).toBeInTheDocument();
    });

    it('disables OBC Reset when the Beacon is not activated', () => {
      const beacon = {
        ...beaconFixture,
        status: 'deactivated',
      };

      renderMessageOperationPanel({ beacon });

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Tasks',
        }),
      );

      expect(
        screen.getByRole('button', {
          name: 'SUBMIT OBC RESET',
        }),
      ).toBeDisabled();

      expect(
        screen.getByText(
          'This Beacon is not activated. Task submission is disabled.',
        ),
      ).toBeInTheDocument();
    });

    it('asks for confirmation before submitting an OBC Reset', async () => {
      renderMessageOperationPanel();

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Tasks',
        }),
      );

      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', {
            name: 'SUBMIT OBC RESET',
          }),
        );
      });

      expect(window.confirm).toHaveBeenCalledWith(
        expect.stringContaining('Beacon Alpha'),
      );
    });

    it('does not submit when the initial confirmation is declined', () => {
      vi.mocked(window.confirm).mockReturnValue(false);

      renderMessageOperationPanel();

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Tasks',
        }),
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'SUBMIT OBC RESET',
        }),
      );

      expect(window.prompt).not.toHaveBeenCalled();
      expect(sendOBCReset).not.toHaveBeenCalled();
    });

    it('requires the exact RESET safeguard phrase', async () => {
      vi.mocked(window.prompt).mockReturnValue('reset');

      renderMessageOperationPanel();

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Tasks',
        }),
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'SUBMIT OBC RESET',
        }),
      );

      expect(
        await screen.findByText(
          'Reset cancelled. The confirmation phrase did not match.',
        ),
      ).toBeInTheDocument();

      expect(sendOBCReset).not.toHaveBeenCalled();
    });

    it('submits an OBC Reset after both confirmations', async () => {
      renderMessageOperationPanel();

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Tasks',
        }),
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'SUBMIT OBC RESET',
        }),
      );

      await waitFor(() => {
        expect(sendOBCReset).toHaveBeenCalledWith({
          beaconUid: beaconFixture.uid,
        });
      });

      expect(
        await screen.findByText(
          'OBC Reset task successfully submitted. Waiting for a task result.',
        ),
      ).toBeInTheDocument();
    });

    it('displays the returned task and operation IDs', async () => {
      renderMessageOperationPanel();

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Tasks',
        }),
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'SUBMIT OBC RESET',
        }),
      );

      expect(
        await screen.findByText('task-001'),
      ).toBeInTheDocument();

      expect(
        screen.getByText('operation-001'),
      ).toBeInTheDocument();
    });

    it('adds the submitted task to the shared task context', async () => {
      renderMessageOperationPanel();

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Tasks',
        }),
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'SUBMIT OBC RESET',
        }),
      );

      await waitFor(() => {
        expect(mocks.setSubmittedTasks).toHaveBeenCalledWith(
          expect.any(Function),
        );
      });

      const updateTasks = mocks.setSubmittedTasks.mock.calls[0][0];

      const result = updateTasks([]);

      expect(result).toEqual([
        expect.objectContaining({
          taskUid: 'task-001',
          operationId: 'operation-001',
          beaconUid: beaconFixture.uid,
          taskType: 11,
        }),
      ]);
    });

    it('displays an error when OBC Reset submission fails', async () => {
      mocks.sendOBCReset.mockRejectedValue(
        new Error('Reset submission failed'),
      );

      renderMessageOperationPanel();

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Tasks',
        }),
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'SUBMIT OBC RESET',
        }),
      );

      expect(
        await screen.findByText('Reset submission failed'),
      ).toBeInTheDocument();
    });
  });

  // =========================================
  // TASK RESULTS
  // =========================================

  describe('Task Results', () => {
    it('displays an empty state when no task activity exists', () => {
      renderMessageOperationPanel();

      openTaskResults();

      expect(
        screen.getByText(
          'No task activity available for this Beacon yet.',
        ),
      ).toBeInTheDocument();
    });

    it('displays a pending submitted task', () => {
      mocks.submittedTasks = [
        {
          taskUid: 'task-pending-001',
          operationId: 'operation-pending-001',
          beaconUid: beaconFixture.uid,
          taskType: 11,
          submittedAt: today,
        },
      ];

      renderMessageOperationPanel();

      openTaskResults();

      expect(
        screen.getByText('OBC RESET'),
      ).toBeInTheDocument();

      expect(
        screen.getByText('PENDING'),
      ).toBeInTheDocument();

      expect(
        screen.getByText('operation-pending-001'),
      ).toBeInTheDocument();
    });

    it('does not display pending tasks belonging to another Beacon', () => {
      mocks.submittedTasks = [
        {
          taskUid: 'other-task',
          operationId: 'other-operation',
          beaconUid: 'another-beacon',
          taskType: 11,
          submittedAt: today,
        },
      ];

      renderMessageOperationPanel();

      openTaskResults();

      expect(
        screen.getByText(
          'No task activity available for this Beacon yet.',
        ),
      ).toBeInTheDocument();
    });

    it('matches a task result to its submitted task', async () => {
      mocks.submittedTasks = [
        {
          taskUid: 'original-task-001',
          operationId: 'operation-001',
          beaconUid: beaconFixture.uid,
          taskType: 11,
          submittedAt: today,
        },
      ];

      renderMessageOperationPanel();

      const socket = websocketInstances[0];

      openWebSocket(socket);

      receiveTaskResults(socket, [taskResultFixture]);

      openTaskResults();

      expect(
        await screen.findByText('original-task-001'),
      ).toBeInTheDocument();

      expect(
        screen.getAllByText('RESPONSE RECEIVED'),
      ).toHaveLength(2);
    });

    it('displays a task error description', async () => {
      renderMessageOperationPanel();

      const socket = websocketInstances[0];

      openWebSocket(socket);

      receiveTaskResults(socket, [
        {
          ...taskResultFixture,
          error_description: 'OBC reset rejected',
        },
      ]);

      openTaskResults();

      expect(
        await screen.findByText('OBC reset rejected'),
      ).toBeInTheDocument();

      expect(
        screen.getByText('ERROR REPORTED'),
      ).toBeInTheDocument();
    });

    it('displays a successful task result payload', async () => {
      renderMessageOperationPanel();

      const socket = websocketInstances[0];

      openWebSocket(socket);

      receiveTaskResults(socket, [taskResultFixture]);

      openTaskResults();

      expect(
        await screen.findByText('Reset response'),
      ).toBeInTheDocument();
    });

    it('does not display a task result received for another Beacon alias', () => {
      renderMessageOperationPanel();

      const socket = websocketInstances[0];

      openWebSocket(socket);

      receiveTaskResults(
        socket,
        [taskResultFixture],
        'Another Beacon',
      );

      openTaskResults();

      expect(
        screen.getByText(
          'No task activity available for this Beacon yet.',
        ),
      ).toBeInTheDocument();
    });

    it('removes a pending task when its matching result arrives', async () => {
      mocks.submittedTasks = [
        {
          taskUid: 'task-pending-001',
          operationId: 'operation-001',
          beaconUid: beaconFixture.uid,
          taskType: 11,
          submittedAt: today,
        },
      ];

      renderMessageOperationPanel();

      const socket = websocketInstances[0];

      openWebSocket(socket);

      receiveTaskResults(socket, [taskResultFixture]);

      openTaskResults();

      expect(
        await screen.findByText(
          /A matching task result has been received/,
        ),
      ).toBeInTheDocument();

      expect(
        screen.queryByText('WAITING FOR TASK RESULT'),
      ).not.toBeInTheDocument();
    });
  });

  // =========================================
  // TASK RESULT WEBSOCKET CONNECTION
  // =========================================

  describe('Task result WebSocket connection', () => {
    it('creates a WebSocket connection for a Beacon with an alias', () => {
      renderMessageOperationPanel();

      expect(websocketInstances).toHaveLength(1);

      expect(websocketInstances[0].url).toBe(
        'ws://localhost:3001/ws/messages',
      );
    });

    it('subscribes to task results when the connection opens', async () => {
      renderMessageOperationPanel();

      const socket = websocketInstances[0];

      openWebSocket(socket);

      await waitFor(() => {
        expect(socket.sentMessages).toContain(
          JSON.stringify({
            type: 'subscribeTaskResults',
            beaconAlias: beaconFixture.alias,
          }),
        );

        expect(
          screen.getByText('LIVE'),
        ).toBeInTheDocument();
      });
    });

    it('displays OFFLINE when the Beacon has no alias', async () => {
      const beacon = {
        ...beaconFixture,
        alias: null,
      };

      renderMessageOperationPanel({ beacon });

      await waitFor(() => {
        expect(
          screen.getByText('OFFLINE'),
        ).toBeInTheDocument();
      });

      expect(websocketInstances).toHaveLength(0);
    });

    it('displays OFFLINE when the WebSocket connection fails', async () => {
      renderMessageOperationPanel();

      const socket = websocketInstances[0];

      act(() => {
        socket.dispatch('error');
      });

      await waitFor(() => {
        expect(
          screen.getByText('OFFLINE'),
        ).toBeInTheDocument();
      });
    });

    it('closes the WebSocket connection when the component unmounts', () => {
      const { unmount } = renderMessageOperationPanel();

      const socket = websocketInstances[0];

      openWebSocket(socket);

      unmount();

      expect(socket.readyState).toBe(
        MockWebSocket.CLOSED,
      );
    });

    it('sends an unsubscribe message when the component unmounts', () => {
      const { unmount } = renderMessageOperationPanel();

      const socket = websocketInstances[0];

      openWebSocket(socket);

      unmount();

      expect(socket.sentMessages).toContain(
        JSON.stringify({
          type: 'unsubscribeTaskResults',
          beaconAlias: beaconFixture.alias,
        }),
      );
    });

    it('does not create a WebSocket connection for an unnamed Beacon', () => {
      const beacon = {
        ...beaconFixture,
        alias: '',
      };

      renderMessageOperationPanel({ beacon });

      expect(websocketInstances).toHaveLength(0);
    });
  });

  // =========================================
  // PANEL RESIZING
  // =========================================

  describe('Panel resizing', () => {
    it('renders an accessible resize handle', () => {
      renderMessageOperationPanel();

      expect(
        screen.getByRole('separator', {
          name: 'Resize Downstream and Upstream panels',
        }),
      ).toBeInTheDocument();
    });

    it('starts with the default Upstream panel size', () => {
      renderMessageOperationPanel();

      expect(
        screen.getByRole('separator', {
          name: 'Resize Downstream and Upstream panels',
        }),
      ).toHaveAttribute('aria-valuenow', '38');
    });

    it('increases the Upstream panel size with the ArrowUp key', () => {
      renderMessageOperationPanel();

      const resizeHandle = screen.getByRole('separator', {
        name: 'Resize Downstream and Upstream panels',
      });

      fireEvent.keyDown(resizeHandle, {
        key: 'ArrowUp',
      });

      expect(resizeHandle).toHaveAttribute(
        'aria-valuenow',
        '40',
      );
    });

    it('decreases the Upstream panel size with the ArrowDown key', () => {
      renderMessageOperationPanel();

      const resizeHandle = screen.getByRole('separator', {
        name: 'Resize Downstream and Upstream panels',
      });

      fireEvent.keyDown(resizeHandle, {
        key: 'ArrowDown',
      });

      expect(resizeHandle).toHaveAttribute(
        'aria-valuenow',
        '36',
      );
    });

    it('does not increase the Upstream panel size above 65 percent', () => {
      renderMessageOperationPanel();

      const resizeHandle = screen.getByRole('separator', {
        name: 'Resize Downstream and Upstream panels',
      });

      for (let i = 0; i < 20; i += 1) {
        fireEvent.keyDown(resizeHandle, {
          key: 'ArrowUp',
        });
      }

      expect(resizeHandle).toHaveAttribute(
        'aria-valuenow',
        '65',
      );
    });

    it('does not decrease the Upstream panel size below 20 percent', () => {
      renderMessageOperationPanel();

      const resizeHandle = screen.getByRole('separator', {
        name: 'Resize Downstream and Upstream panels',
      });

      for (let i = 0; i < 20; i += 1) {
        fireEvent.keyDown(resizeHandle, {
          key: 'ArrowDown',
        });
      }

      expect(resizeHandle).toHaveAttribute(
        'aria-valuenow',
        '20',
      );
    });
  });
});