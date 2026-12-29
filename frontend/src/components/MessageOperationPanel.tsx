
/**
 * MessageOperationPanel.tsx
 *
 * Purpose:
 * Displays and manages message operations for the currently selected Beacon.
 *
 * Responsibilities:
 * - Display incoming (downstream) and outgoing (upstream) messages.
 * - Display message history and delivery progress.
 * - Display message event timelines.
 * - Manage unseen incoming messages and notification preferences.
 * - Submit upstream messages and OBC reset tasks.
 * - Display task results and live task updates.
 * - Allow resizing of the Downstream and Upstream sections.
 *
 * Notes:
 * - Live message updates are managed by Dashboard.tsx.
 * - This component manages its own task-result WebSocket subscription.
 * - Notification controls are only displayed when unseen incoming
 *   messages exist for the selected Beacon.
 */

// =========================================
// IMPORTS
// =========================================

import {
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import type {
  FormEvent,
  PointerEvent as ReactPointerEvent,
  KeyboardEvent as ReactKeyboardEvent,
  CSSProperties,
} from 'react';

import { createPortal } from 'react-dom';

import {
  getMessagesByBeacon,
  getMessageEventHistory,
  sendMessage,
  sendOBCReset,
  type Message,
  type MessageEvent,
  type Beacon,
  type OBCResetResponse,
} from '../api/telemetry';

import { useSubmittedTasks } from '../Context/SubmittedTasksContext';

import './MessageOperationPanel.css';

// =========================================
// INTERFACES AND TYPES
// =========================================

interface OpenMessageRequest {
  messageUid: string;
  requestId: number;
}

interface MessageOperationPanelProps {
  beacon: Beacon;
  cachedMessages: Message[];
  notificationEnabled: boolean;
  onNotificationEnabledChange: (enabled: boolean) => void;
  openMessageRequest: OpenMessageRequest | null;
  unseenMessageIds: string[];
  onMessageSeen: (beaconUid: string, messageUid: string) => void;
}

type DownstreamTab = 'incoming' | 'history' | 'taskResults';
type UpstreamTab = 'messages' | 'tasks';
type HistoryDirectionFilter = 'both' | 'downstream' | 'upstream';
type ConnectionStatus = 'connecting' | 'live' | 'offline';

interface TaskResult {
  uid: string;
  created_at: string;
  operation_ID: string | number;
  payload_length: number;
  payload_crc: string | number;
  payload: string | null;
  error_description: string | null;
  task_type: number;
}

interface MessageDateGroup {
  key: string;
  label: string;
  messages: Message[];
}

interface InfoTooltipProps {
  label: string;
  content: string;
}

interface TooltipPosition {
  top: number;
  left: number;
}

// =========================================
// CONSTANTS
// =========================================

const WEBSOCKET_URL = 'ws://localhost:3001/ws/messages';

const progressStages = [
  { key: 'mission_control_progress', label: 'Mission Control' },
  { key: 'ant61_cloud_progress', label: 'ANT61 Cloud' },
  { key: 'relay_ground_station_progress', label: 'Relay Ground Station' },
  { key: 'relay_constellation_progress', label: 'Relay Constellation' },
  { key: 'beacon_node_progress', label: 'Beacon' },
  { key: 'obc_progress', label: 'Onboard Computer' },
] as const;

// =========================================
// INFORMATION TOOLTIP
// =========================================

function InfoTooltip({ label, content }: InfoTooltipProps) {
  const tooltipId = useId();
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState<TooltipPosition>({
    top: -9999,
    left: -9999,
  });

  // Clear any pending tooltip close timer.
  function clearCloseTimer() {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  // Open the tooltip and cancel any pending close.
  function openTooltip() {
    clearCloseTimer();
    setIsOpen(true);
  }

  // Delay closing so the user can move their pointer into the tooltip.
  function scheduleClose() {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => setIsOpen(false), 200);
  }

  // Close the tooltip immediately.
  function closeTooltip() {
    clearCloseTimer();
    setIsOpen(false);
  }

  // Position the tooltip relative to its trigger button.
  useEffect(() => {
    if (!isOpen) return;

    function updatePosition() {
      const button = buttonRef.current;
      const tooltip = tooltipRef.current;

      if (!button || !tooltip) return;

      const buttonRect = button.getBoundingClientRect();
      const tooltipRect = tooltip.getBoundingClientRect();
      const padding = 12;
      const gap = 10;

      let left =
        buttonRect.left + buttonRect.width / 2 - tooltipRect.width / 2;

      left = Math.max(
        padding,
        Math.min(left, window.innerWidth - tooltipRect.width - padding)
      );

      let top = buttonRect.top - tooltipRect.height - gap;

      if (top < padding) top = buttonRect.bottom + gap;

      top = Math.max(
        padding,
        Math.min(top, window.innerHeight - tooltipRect.height - padding)
      );

      setPosition({ top, left });
    }

    updatePosition();

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen]);

  // Clear the timer when the tooltip is unmounted.
  useEffect(() => {
    return () => clearCloseTimer();
  }, []);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="message-operation-panel__info-button"
        aria-label={label}
        aria-describedby={isOpen ? tooltipId : undefined}
        aria-expanded={isOpen}
        onMouseEnter={openTooltip}
        onMouseLeave={scheduleClose}
        onFocus={openTooltip}
        onBlur={scheduleClose}
        onKeyDown={(event) => {
          if (event.key === 'Escape') closeTooltip();
        }}
        onClick={() => {
          clearCloseTimer();
          setIsOpen((previous) => !previous);
        }}
      >
        <span aria-hidden="true">i</span>
      </button>

      {isOpen && typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tooltipRef}
            id={tooltipId}
            className="message-operation-panel__tooltip-portal"
            role="tooltip"
            style={{
              position: 'fixed',
              top: `${position.top}px`,
              left: `${position.left}px`,
            }}
            onMouseEnter={openTooltip}
            onMouseLeave={scheduleClose}
          >
            {content}
          </div>,
          document.body
        )}
    </>
  );
}

// =========================================
// FORMATTING HELPERS
// =========================================

function formatDate(date: string): string {
  const parsedDate = new Date(date);

  return Number.isNaN(parsedDate.getTime())
    ? 'Unknown date'
    : parsedDate.toLocaleString();
}

function formatNode(node: string): string {
  return node.replaceAll('_', ' ').toUpperCase();
}

function formatEventType(eventType: string): string {
  return eventType
    .replaceAll('_', ' ')
    .replaceAll(':', ' : ')
    .toUpperCase();
}

function formatValue(
  value: string | number | boolean | null | undefined
): string {
  if (value === null || value === undefined || value === '') {
    return 'Not available';
  }

  if (typeof value === 'boolean') return value ? 'Yes' : 'No';

  return String(value);
}

function getDateKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function startOfWeek(date: Date): Date {
  const result = startOfDay(date);
  const daysSinceMonday = (result.getDay() + 6) % 7;

  result.setDate(result.getDate() - daysSinceMonday);

  return result;
}

// Group messages into date-based sections.
function groupMessagesByDate(messages: Message[]): MessageDateGroup[] {
  const today = startOfDay(new Date());

  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const thisWeek = startOfWeek(today);

  const lastWeek = new Date(thisWeek);
  lastWeek.setDate(lastWeek.getDate() - 7);

  const thisMonth = new Date(today.getFullYear(), today.getMonth(), 1);

  const groups = new Map<string, Message[]>();

  for (const message of messages) {
    const messageDate = new Date(message.created_at);

    if (Number.isNaN(messageDate.getTime())) {
      groups.set('unknown', [
        ...(groups.get('unknown') || []),
        message,
      ]);
      continue;
    }

    const date = startOfDay(messageDate);
    const timestamp = date.getTime();

    let key: string;

    if (getDateKey(date) === getDateKey(today)) {
      key = 'today';
    } else if (getDateKey(date) === getDateKey(yesterday)) {
      key = 'yesterday';
    } else if (timestamp >= thisWeek.getTime()) {
      key = 'earlier-this-week';
    } else if (timestamp >= lastWeek.getTime()) {
      key = 'last-week';
    } else if (timestamp >= thisMonth.getTime()) {
      key = 'earlier-this-month';
    } else {
      key = 'older';
    }

    groups.set(key, [...(groups.get(key) || []), message]);
  }

  const groupOrder = [
    { key: 'today', label: 'Today' },
    { key: 'yesterday', label: 'Yesterday' },
    { key: 'earlier-this-week', label: 'Earlier this week' },
    { key: 'last-week', label: 'Last week' },
    { key: 'earlier-this-month', label: 'Earlier this month' },
    { key: 'older', label: 'Older' },
    { key: 'unknown', label: 'Date unavailable' },
  ];

  return groupOrder
    .filter((group) => (groups.get(group.key) || []).length > 0)
    .map((group) => ({
      key: group.key,
      label: group.label,
      messages: groups.get(group.key) || [],
    }));
}

// Merge messages by UID while keeping the newest available version.
function mergeMessages(
  existingMessages: Message[],
  incomingMessages: Message[]
): Message[] {
  const messageMap = new Map<string, Message>();

  for (const message of existingMessages) {
    messageMap.set(message.uid, message);
  }

  for (const message of incomingMessages) {
    const existing = messageMap.get(message.uid);

    if (!existing) {
      messageMap.set(message.uid, message);
      continue;
    }

    const existingTime = new Date(existing.updated_at).getTime();
    const incomingTime = new Date(message.updated_at).getTime();

    if (
      !Number.isNaN(incomingTime) &&
      (Number.isNaN(existingTime) || incomingTime >= existingTime)
    ) {
      messageMap.set(message.uid, message);
    }
  }

  return Array.from(messageMap.values()).sort(
    (a, b) =>
      new Date(b.created_at).getTime() -
      new Date(a.created_at).getTime()
  );
}

// Merge task results by UID and sort newest first.
function mergeTaskResults(
  existing: TaskResult[],
  incoming: TaskResult[]
): TaskResult[] {
  const results = new Map<string, TaskResult>();

  for (const task of existing) {
    results.set(task.uid, task);
  }

  for (const task of incoming) {
    results.set(task.uid, task);
  }

  return Array.from(results.values()).sort(
    (a, b) =>
      new Date(b.created_at).getTime() -
      new Date(a.created_at).getTime()
  );
}

// =========================================
// MAIN COMPONENT
// =========================================

function MessageOperationPanel({
  beacon,
  cachedMessages,
  notificationEnabled,
  onNotificationEnabledChange,
  openMessageRequest,
  unseenMessageIds,
  onMessageSeen,
}: MessageOperationPanelProps) {
  const [activeTab, setActiveTab] =
    useState<DownstreamTab>('incoming');

  const [showAllIncoming, setShowAllIncoming] = useState(true);

  const [historyDirectionFilter, setHistoryDirectionFilter] =
    useState<HistoryDirectionFilter>('both');

  const [activeUpstreamTab, setActiveUpstreamTab] =
    useState<UpstreamTab>('messages');

  const [messages, setMessages] = useState<Message[]>([]);
  const [taskResults, setTaskResults] = useState<TaskResult[]>([]);

  const {
    submittedTasks,
    setSubmittedTasks,
  } = useSubmittedTasks();

  const [expandedMessageUid, setExpandedMessageUid] =
    useState<string | null>(null);

  // Date groups start expanded.
  const [collapsedDateGroups, setCollapsedDateGroups] =
    useState<Record<string, boolean>>({
      today: false,
      yesterday: false,
      'earlier-this-week': false,
      'last-week': false,
      'earlier-this-month': false,
      older: false,
      unknown: false,
    });

  const [messageEvents, setMessageEvents] = useState<MessageEvent[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [loadingEvents, setLoadingEvents] = useState(false);

  const [messageError, setMessageError] = useState('');
  const [eventError, setEventError] = useState('');

  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('connecting');

  const [payload, setPayload] = useState('');
  const [customId, setCustomId] = useState('');
  const [sending, setSending] = useState(false);
  const [sendStatus, setSendStatus] = useState('');
  const [sendStatusIsError, setSendStatusIsError] = useState(false);

  const [resettingOBC, setResettingOBC] = useState(false);
  const [resetResponse, setResetResponse] =
    useState<OBCResetResponse | null>(null);
  const [resetStatus, setResetStatus] = useState('');
  const [resetStatusIsError, setResetStatusIsError] = useState(false);

  const [upstreamSize, setUpstreamSize] = useState(38);

  const panelRef = useRef<HTMLElement | null>(null);
  const isResizing = useRef(false);
  const eventRequestId = useRef(0);
  const lastHandledOpenRequestId = useRef<number | null>(null);

  // =========================================
  // RESIZE HANDLERS
  // =========================================

  // Begin resizing the Downstream and Upstream sections.
  function handleResizeStart(event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault();
    isResizing.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  // Update the Upstream section height while dragging.
  function handleResizeMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!isResizing.current || !panelRef.current) return;

    const bounds = panelRef.current.getBoundingClientRect();

    const header = panelRef.current.querySelector(
      '.message-operation-panel__header'
    );

    const resizeHandle = panelRef.current.querySelector(
      '.message-operation-panel__resize-handle'
    );

    const availableHeight =
      bounds.height -
      (header?.getBoundingClientRect().height || 0) -
      (resizeHandle?.getBoundingClientRect().height || 0);

    if (availableHeight <= 0) return;

    const percentage =
      ((bounds.bottom - event.clientY) / availableHeight) * 100;

    setUpstreamSize(Math.min(65, Math.max(20, percentage)));
  }

  // Finish resizing.
  function handleResizeEnd() {
    isResizing.current = false;
  }

  // Allow keyboard users to resize the sections.
  function handleResizeKeyboard(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setUpstreamSize((previous) => Math.min(65, previous + 2));
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setUpstreamSize((previous) => Math.max(20, previous - 2));
    }
  }

  // =========================================
  // LOAD EXISTING MESSAGES
  // =========================================

  useEffect(() => {
    let cancelled = false;

    async function loadMessages() {
      setLoadingMessages(true);
      setMessageError('');

      setMessages([]);
      setTaskResults([]);

      setExpandedMessageUid(null);
      setMessageEvents([]);

      try {
        const data = await getMessagesByBeacon(beacon.uid);

        if (!cancelled) {
          if (Array.isArray(data)) {
            setMessages((previous) =>
              mergeMessages(previous, data)
            );
          } else {
            setMessageError(
              'The server returned an unexpected message response.'
            );
          }
        }
      } catch (error) {
        if (!cancelled) {
          setMessageError(
            error instanceof Error
              ? error.message
              : 'Unable to load messages.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingMessages(false);
        }
      }
    }

    loadMessages();

    return () => {
      cancelled = true;
    };
  }, [beacon.uid]);

  // =========================================
  // MERGE DASHBOARD-CACHED MESSAGES
  // =========================================

  /**
   * Dashboard owns the persistent messages WebSocket.
   * This component receives its cache through props.
   *
   * Merge instead of replacing so that messages loaded locally
   * or received during a transition are not accidentally discarded.
   */
  useEffect(() => {
    setMessages((previous) =>
      mergeMessages(previous, cachedMessages)
    );
  }, [cachedMessages]);

  // =========================================
  // OPEN MESSAGE FROM NOTIFICATION
  // =========================================

  useEffect(() => {
    if (!openMessageRequest) return;

    if (
      lastHandledOpenRequestId.current === openMessageRequest.requestId
    ) {
      return;
    }

    const requestedMessage = messages.find(
      (message) => message.uid === openMessageRequest.messageUid
    );

    if (!requestedMessage) return;

    lastHandledOpenRequestId.current = openMessageRequest.requestId;

    setActiveTab('incoming');

    eventRequestId.current += 1;

    setExpandedMessageUid(requestedMessage.uid);
    setMessageEvents([]);
    setEventError('');
    setLoadingEvents(false);

    if (requestedMessage.direction === 'downstream') {
      onMessageSeen(beacon.uid, requestedMessage.uid);
    }
  }, [openMessageRequest, messages, beacon.uid, onMessageSeen]);

  // =========================================
  // LIVE TASK RESULT SUBSCRIPTION
  // =========================================

  /**
   * Message subscriptions are managed by Dashboard now.
   * This component only subscribes to task results.
   */
  useEffect(() => {
    if (!beacon.alias) {
      setConnectionStatus('offline');
      return;
    }

    let cancelled = false;
    let socket: WebSocket;

    setConnectionStatus('connecting');

    try {
      socket = new WebSocket(WEBSOCKET_URL);
    } catch {
      setConnectionStatus('offline');
      setMessageError('Unable to create the task result connection.');
      return;
    }

    socket.addEventListener('open', () => {
      if (cancelled) {
        socket.close();
        return;
      }

      socket.send(JSON.stringify({
        type: 'subscribeTaskResults',
        beaconAlias: beacon.alias,
      }));

      setConnectionStatus('live');
    });

    socket.addEventListener('message', (event) => {
      if (cancelled) return;

      try {
        const response = JSON.parse(event.data);

        if (
          response.type === 'taskResults' &&
          response.beaconAlias === beacon.alias &&
          Array.isArray(response.data)
        ) {
          setTaskResults((previous) =>
            mergeTaskResults(previous, response.data as TaskResult[])
          );
        }

        if (response.type === 'taskResultsError') {
          console.error(
            'Task result subscription error:',
            response.message || response.error
          );
        }
      } catch {
        console.error('Unable to process incoming task result data.');
      }
    });

    socket.addEventListener('error', () => {
      if (!cancelled) {
        setConnectionStatus('offline');
        console.error('Unable to connect to the task result stream.');
      }
    });

    socket.addEventListener('close', () => {
      if (!cancelled) {
        setConnectionStatus('offline');
      }
    });

    return () => {
      cancelled = true;

      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
          type: 'unsubscribeTaskResults',
          beaconAlias: beacon.alias,
        }));

        socket.close();
      } else if (socket.readyState === WebSocket.CONNECTING) {
        socket.addEventListener(
          'open',
          () => socket.close(),
          { once: true }
        );
      }
    };
  }, [beacon.alias, beacon.uid]);

  // =========================================
  // FILTER MESSAGES AND MATCH TASK RESULTS
  // =========================================

  const downstreamMessages = messages.filter(
    (message) => message.direction === 'downstream'
  );

  const upstreamMessages = messages.filter(
    (message) => message.direction === 'upstream'
  );

  const unseenIncomingMessages = downstreamMessages.filter((message) =>
    unseenMessageIds.includes(message.uid)
  );

  // Determine whether this Beacon currently has unseen incoming messages.
  const hasUnseenNotifications = unseenIncomingMessages.length > 0;

  const visibleIncomingMessages = showAllIncoming
    ? downstreamMessages
    : unseenIncomingMessages;

  const incomingGroups = groupMessagesByDate(visibleIncomingMessages);

  // Apply the selected direction filter to Message History.
  const filteredHistoryMessages = messages.filter((message) => {
    if (historyDirectionFilter === 'both') return true;

    return message.direction === historyDirectionFilter;
  });

  const historyGroups = groupMessagesByDate(filteredHistoryMessages);

  const beaconSubmittedTasks = submittedTasks.filter(
    (task) => task.beaconUid === beacon.uid
  );

  const pendingTasks = beaconSubmittedTasks.filter((submittedTask) => {
    return !taskResults.some(
      (result) =>
        String(result.operation_ID) === submittedTask.operationId
    );
  });

  // =========================================
  // TAB CONTROLS
  // =========================================

  // Toggle an individual date group.
  function handleToggleDateGroup(groupKey: string) {
    setCollapsedDateGroups((previous) => ({
      ...previous,
      [groupKey]: !previous[groupKey],
    }));
  }

  // Mark every currently unseen incoming message as seen.
  function handleMarkAllIncomingSeen() {
    unseenIncomingMessages.forEach((message) => {
      onMessageSeen(beacon.uid, message.uid);
    });
  }

  // Expand or collapse an incoming message.
  function handleToggleIncomingMessage(message: Message) {
    if (expandedMessageUid === message.uid) {
      setExpandedMessageUid(null);
      return;
    }

    eventRequestId.current += 1;

    setExpandedMessageUid(message.uid);
    setMessageEvents([]);
    setEventError('');
    setLoadingEvents(false);

    if (message.direction === 'downstream') {
      onMessageSeen(beacon.uid, message.uid);
    }
  }

  // Expand a history message and load its event timeline.
  async function handleToggleHistoryMessage(message: Message) {
    if (expandedMessageUid === message.uid) {
      eventRequestId.current += 1;

      setExpandedMessageUid(null);
      setMessageEvents([]);
      setEventError('');
      setLoadingEvents(false);

      return;
    }

    const requestId = ++eventRequestId.current;

    setExpandedMessageUid(message.uid);
    setMessageEvents([]);
    setEventError('');
    setLoadingEvents(true);

    if (message.direction === 'downstream') {
      onMessageSeen(beacon.uid, message.uid);
    }

    try {
      const events = await getMessageEventHistory(message.uid);

      if (requestId === eventRequestId.current) {
        if (Array.isArray(events)) {
          setMessageEvents(events);
        } else {
          setEventError(
            'The server returned an unexpected event response.'
          );
        }
      }
    } catch (error) {
      if (requestId === eventRequestId.current) {
        setEventError(
          error instanceof Error
            ? error.message
            : 'Unable to load message events.'
        );
      }
    } finally {
      if (requestId === eventRequestId.current) {
        setLoadingEvents(false);
      }
    }
  }

  // Change the active Downstream tab and clear expanded message details.
  function handleTabChange(tab: DownstreamTab) {
    eventRequestId.current += 1;

    setActiveTab(tab);
    setExpandedMessageUid(null);
    setMessageEvents([]);
    setEventError('');
    setLoadingEvents(false);
  }

  // Change the active Upstream tab.
  function handleUpstreamTabChange(tab: UpstreamTab) {
    setActiveUpstreamTab(tab);
  }

  // =========================================
  // SEND UPSTREAM MESSAGE
  // =========================================

  // Validate and submit an upstream message.
  async function handleSendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!payload.trim()) {
      setSendStatus('Please enter a message payload.');
      setSendStatusIsError(true);
      return;
    }

    if (customId.trim() && !/^\d+$/.test(customId.trim())) {
      setSendStatus('Custom ID must contain digits only.');
      setSendStatusIsError(true);
      return;
    }

    setSending(true);
    setSendStatus('');
    setSendStatusIsError(false);

    try {
      await sendMessage({
        beaconUid: beacon.uid,
        payloadString: payload,
        ...(customId.trim()
          ? { customId: customId.trim() }
          : {}),
      });

      setPayload('');
      setCustomId('');
      setSendStatus('Message successfully submitted.');

      try {
        const updatedMessages = await getMessagesByBeacon(beacon.uid);

        if (Array.isArray(updatedMessages)) {
          setMessages((previous) =>
            mergeMessages(previous, updatedMessages)
          );
        }
      } catch (refreshError) {
        console.error(
          'Message submitted, but refreshing the list failed:',
          refreshError
        );
      }
    } catch (error) {
      setSendStatus(
        error instanceof Error
          ? error.message
          : 'Unable to send message.'
      );

      setSendStatusIsError(true);
    } finally {
      setSending(false);
    }
  }

  // =========================================
  // SUBMIT OBC RESET TASK WITH SAFEGUARD
  // =========================================

  // Submit an OBC Reset after two explicit confirmation steps.
  async function handleOBCReset() {
    const confirmed = window.confirm(
      `You are about to submit an OBC Reset task to ${beacon.alias || 'this Beacon'}.\n\nThis is a real device command. Continue?`
    );

    if (!confirmed) return;

    const safeguard = window.prompt(
      'Final safeguard: type RESET to confirm this operation.'
    );

    if (safeguard !== 'RESET') {
      setResetStatus(
        'Reset cancelled. The confirmation phrase did not match.'
      );

      setResetStatusIsError(true);
      return;
    }

    setResettingOBC(true);
    setResetStatus('');
    setResetResponse(null);
    setResetStatusIsError(false);

    try {
      const response = await sendOBCReset({
        beaconUid: beacon.uid,
      });

      setResetResponse(response);

      setSubmittedTasks((previous) => [
        ...previous.filter(
          (task) => task.operationId !== response.operationId
        ),
        {
          taskUid: response.taskUid,
          operationId: response.operationId,
          beaconUid: beacon.uid,
          taskType: 11,
          submittedAt: new Date().toISOString(),
        },
      ]);

      setResetStatus(
        'OBC Reset task successfully submitted. Waiting for a task result.'
      );
    } catch (error) {
      setResetStatus(
        error instanceof Error
          ? error.message
          : 'Unable to submit OBC Reset task.'
      );

      setResetStatusIsError(true);
    } finally {
      setResettingOBC(false);
    }
  }

  // =========================================
  // MESSAGE INFORMATION
  // =========================================

  // Render the technical details and delivery progress of a message.
  function renderMessageInformation(message: Message) {
    const isUpstream = message.direction === 'upstream';

    const directionLabel = isUpstream
      ? 'UPSTREAM: MISSION CONTROL → OBC'
      : 'DOWNSTREAM: OBC → MISSION CONTROL';

    const directionExplanation = isUpstream
      ? 'This message travels from Mission Control towards the satellite Onboard Computer (OBC). Its delivery progress records the stages reported by the Beacon communication system.'
      : 'This message travels from the satellite Onboard Computer (OBC) towards Mission Control. Its delivery progress records the stages reported by the Beacon communication system.';

    return (
      <>
        <div className="message-operation-panel__details-heading">
          <span>MESSAGE INFORMATION</span>

          <div className="message-operation-panel__direction-info">
            <strong>{directionLabel}</strong>

            <InfoTooltip
              label="Information about message direction"
              content={directionExplanation}
            />
          </div>
        </div>

        <div className="message-operation-panel__detail-grid">
          <div>
            <span>Message UID</span>
            <strong className="message-operation-panel__uid">
              {message.uid}
            </strong>
          </div>

          <div>
            <span>Custom ID</span>
            <strong>{formatValue(message.custom_id)}</strong>
          </div>

          <div>
            <span>Direction</span>
            <strong>{formatValue(message.direction).toUpperCase()}</strong>
          </div>

          <div>
            <span>Payload length</span>
            <strong>{formatValue(message.payload_length)} bytes</strong>
          </div>

          <div>
            <span>Created</span>
            <strong>{formatDate(message.created_at)}</strong>
          </div>

          <div>
            <span>Last updated</span>
            <strong>{formatDate(message.updated_at)}</strong>
          </div>

          <div>
            <span>Current reported node</span>
            <strong>{formatNode(message.current_node)}</strong>
          </div>

          <div>
            <span>Duplicate amount</span>
            <strong>{formatValue(message.duplicate_amount)}</strong>
          </div>

          <div>
            <span>Payload CRC</span>
            <strong>{formatValue(message.payload_crc)}</strong>
          </div>

          <div>
            <span>Whole CRC validated</span>
            <strong
              className={
                message.whole_crc_validated
                  ? 'status-good'
                  : 'status-warning'
              }
            >
              {message.whole_crc_validated ? 'Valid' : 'Not validated'}
            </strong>
          </div>

          <div>
            <span>Transmission stopped</span>
            <strong className={message.killed ? 'status-warning' : 'status-good'}>
              {message.killed ? 'Yes' : 'No'}
            </strong>
          </div>

          <div>
            <span>Beacon UID</span>
            <strong className="message-operation-panel__uid">
              {message.beacon_uid}
            </strong>
          </div>
        </div>

        <div className="message-operation-panel__payload-detail">
          <span>MESSAGE PAYLOAD</span>
          <p>
            {message.payload_string || 'No readable text payload available.'}
          </p>
        </div>

        {message.payload_bytes && (
          <div className="message-operation-panel__payload-detail">
            <span>BASE64 PAYLOAD BYTES</span>
            <p className="message-operation-panel__binary-payload">
              {message.payload_bytes}
            </p>
          </div>
        )}

        <div className="message-operation-panel__progress-section">
          <div className="message-operation-panel__progress-heading-row">
            <div className="message-operation-panel__details-heading">
              DELIVERY PROGRESS BY NETWORK STAGE
            </div>

            <InfoTooltip
              label="About delivery progress"
              content="Each bar represents the progress percentage reported by the API for an individual network stage. The highlighted stage indicates the API-reported current node. It does not necessarily indicate where the message originated or that delivery is complete."
            />
          </div>

          <div className="message-operation-panel__progress-list">
            {progressStages.map((stage) => {
              const progress = message[stage.key];

              const hasProgress =
                typeof progress === 'number' &&
                Number.isFinite(progress);

              const safeProgress = hasProgress
                ? Math.min(100, Math.max(0, progress))
                : 0;

              const nodeName = stage.key.replace('_progress', '');

              const isCurrentNode =
                message.current_node === nodeName ||
                (stage.key === 'beacon_node_progress' &&
                  message.current_node === 'beacon');

              return (
                <div
                  className="message-operation-panel__progress-item"
                  key={stage.key}
                >
                  <div className="message-operation-panel__progress-label">
                    <span>
                      {stage.label}

                      {isCurrentNode && (
                        <span className="message-operation-panel__current-tag">
                          CURRENT REPORTED NODE
                        </span>
                      )}
                    </span>

                    <strong>
                      {hasProgress ? `${safeProgress}%` : 'N/A'}
                    </strong>
                  </div>

                  <div className="message-operation-panel__progress-track">
                    <div
                      className="message-operation-panel__progress-fill"
                      style={{ width: `${safeProgress}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </>
    );
  }

  // =========================================
  // MESSAGE EVENT TIMELINE
  // =========================================

  // Render the event history for an expanded message.
  function renderMessageTimeline() {
    if (loadingEvents) {
      return (
        <div className="message-operation-panel__inline-state">
          Loading event history...
        </div>
      );
    }

    if (eventError) {
      return (
        <p className="message-operation-panel__error">
          {eventError}
        </p>
      );
    }

    if (messageEvents.length === 0) {
      return (
        <div className="message-operation-panel__inline-state">
          No events recorded for this message.
        </div>
      );
    }

    return (
      <div className="message-operation-panel__timeline">
        {messageEvents.map((messageEvent, index) => (
          <div
            className="message-operation-panel__event"
            key={`${messageEvent.message_uuid}-${messageEvent.happened_at}-${index}`}
          >
            <div className="message-operation-panel__event-marker" />

            <div className="message-operation-panel__event-content">
              <strong>
                {formatEventType(messageEvent.event_type)}
              </strong>

              <span>{formatDate(messageEvent.happened_at)}</span>

              {messageEvent.description && (
                <p>{messageEvent.description}</p>
              )}

              <div className="message-operation-panel__event-metadata">
                <span>Event type ID: {messageEvent.type_id}</span>

                {messageEvent.error_code !== null && (
                  <span className="status-warning">
                    Error code: {messageEvent.error_code}
                  </span>
                )}
              </div>

              {messageEvent.iridium_message_uuid && (
                <div className="message-operation-panel__event-technical">
                  <span>Iridium message UID</span>
                  <strong>{messageEvent.iridium_message_uuid}</strong>
                </div>
              )}

              {messageEvent.icd_payload && (
                <details className="message-operation-panel__technical-details">
                  <summary>View technical ICD payload</summary>
                  <pre>{messageEvent.icd_payload}</pre>
                </details>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  }

  // =========================================
  // MESSAGE SUMMARY
  // =========================================

  // Render a message card and its expandable details.
  function renderMessageSummary(message: Message) {
    const isExpanded = expandedMessageUid === message.uid;
    const isUpstream = message.direction === 'upstream';
    const isUnseen =
      message.direction === 'downstream' &&
      unseenMessageIds.includes(message.uid);

    return (
      <article
        className={`message-operation-panel__message ${isExpanded ? 'expanded' : ''} ${isUnseen ? 'unseen' : ''}`}
        key={message.uid}
      >
        <button
          type="button"
          className="message-operation-panel__message-toggle"
          aria-expanded={isExpanded}
          onClick={() =>
            activeTab === 'incoming'
              ? handleToggleIncomingMessage(message)
              : handleToggleHistoryMessage(message)
          }
        >
          <div className="message-operation-panel__message-top">
            <div className="message-operation-panel__message-identity">
              <strong>
                Custom ID: {formatValue(message.custom_id)}
              </strong>

              <span className="message-operation-panel__direction-tag">
                {isUpstream ? 'UPSTREAM' : 'DOWNSTREAM'}
              </span>

              {isUnseen && (
                <span
                  className="message-operation-panel__unseen-badge"
                  aria-label="Unseen message"
                >
                  UNSEEN
                </span>
              )}
            </div>

            <span>{formatDate(message.created_at)}</span>
          </div>

          <p className="message-operation-panel__payload-preview">
            {message.payload_string || 'Binary payload'}
          </p>

          <div className="message-operation-panel__message-bottom">
            <span>
              CURRENT REPORTED NODE: {formatNode(message.current_node)}
            </span>

            <span className="message-operation-panel__expand-label">
              {isExpanded ? 'CLOSE DETAILS' : 'VIEW DETAILS'}

              <span className="message-operation-panel__chevron">
                {isExpanded ? '−' : '+'}
              </span>
            </span>
          </div>
        </button>

        {isExpanded && (
          <div className="message-operation-panel__expanded-details">
            {renderMessageInformation(message)}

            {activeTab === 'history' && (
              <>
                <div className="message-operation-panel__details-heading">
                  MESSAGE EVENT TIMELINE
                </div>

                {renderMessageTimeline()}
              </>
            )}
          </div>
        )}
      </article>
    );
  }

  // =========================================
  // DATE-GROUPED MESSAGE LIST
  // =========================================

  // Render messages grouped by their creation date.
  function renderMessageGroups(
    groups: MessageDateGroup[],
    emptyMessage: string
  ) {
    if (groups.length === 0) {
      return (
        <div className="message-operation-panel__empty-state">
          {emptyMessage}
        </div>
      );
    }

    return (
      <div className="message-operation-panel__history-groups">
        {groups.map((group) => {
          const isCollapsed = Boolean(
            collapsedDateGroups[group.key]
          );

          return (
            <section
              className="message-operation-panel__date-group"
              key={group.key}
            >
              <button
                type="button"
                className="message-operation-panel__date-group-toggle"
                aria-expanded={!isCollapsed}
                onClick={() => handleToggleDateGroup(group.key)}
              >
                <span className="message-operation-panel__date-group-title">
                  <span className="message-operation-panel__date-chevron">
                    {isCollapsed ? '›' : '⌄'}
                  </span>

                  {group.label}
                </span>

                <span className="message-operation-panel__date-count">
                  {group.messages.length}
                  {group.messages.length === 1 ? ' message' : ' messages'}
                </span>
              </button>

              {!isCollapsed && (
                <div className="message-operation-panel__date-group-messages">
                  {group.messages.map(renderMessageSummary)}
                </div>
              )}
            </section>
          );
        })}
      </div>
    );
  }

  // =========================================
  // TASK RESULT LIST
  // =========================================

  // Render pending tasks and received task results.
  function renderTaskResults() {
    if (pendingTasks.length === 0 && taskResults.length === 0) {
      return (
        <div className="message-operation-panel__empty-state">
          No task activity available for this Beacon yet.
          <p>
            Submitted tasks will appear here as Pending. Their results
            will appear when the Beacon responds.
          </p>
        </div>
      );
    }

    return (
      <div className="message-operation-panel__history-groups">
        {pendingTasks.map((task) => (
          <article
            className="message-operation-panel__message"
            key={task.taskUid}
          >
            <div className="message-operation-panel__expanded-details">
              <div className="message-operation-panel__message-top">
                <div className="message-operation-panel__message-identity">
                  <strong>
                    {task.taskType === 11
                      ? 'OBC RESET'
                      : `TASK TYPE ${task.taskType}`}
                  </strong>

                  <span className="message-operation-panel__direction-tag status-warning">
                    PENDING
                  </span>
                </div>

                <span>{formatDate(task.submittedAt)}</span>
              </div>

              <div className="message-operation-panel__detail-grid">
                <div>
                  <span>Task UID</span>
                  <strong className="message-operation-panel__uid">
                    {task.taskUid}
                  </strong>
                </div>

                <div>
                  <span>Operation ID</span>
                  <strong>{task.operationId}</strong>
                </div>

                <div>
                  <span>Task type</span>
                  <strong>{task.taskType}</strong>
                </div>

                <div>
                  <span>Submitted</span>
                  <strong>{formatDate(task.submittedAt)}</strong>
                </div>
              </div>

              <div className="message-operation-panel__task-result">
                <strong>WAITING FOR TASK RESULT</strong>
                <p>
                  The task was submitted successfully. No matching
                  task result has been received by this dashboard yet.
                </p>
              </div>
            </div>
          </article>
        ))}

        {taskResults.map((task) => {
          const failed = Boolean(task.error_description?.trim());

          const matchingSubmittedTask = beaconSubmittedTasks.find(
            (submittedTask) =>
              submittedTask.operationId === String(task.operation_ID)
          );

          return (
            <article
              className="message-operation-panel__message"
              key={task.uid}
            >
              <div className="message-operation-panel__expanded-details">
                <div className="message-operation-panel__message-top">
                  <div className="message-operation-panel__message-identity">
                    <strong>
                      {task.task_type === 11
                        ? 'OBC RESET'
                        : `TASK TYPE ${task.task_type}`}
                    </strong>

                    <span
                      className={`message-operation-panel__direction-tag ${
                        failed ? 'status-warning' : 'status-good'
                      }`}
                    >
                      {failed ? 'ERROR REPORTED' : 'RESPONSE RECEIVED'}
                    </span>
                  </div>

                  <span>{formatDate(task.created_at)}</span>
                </div>

                <div className="message-operation-panel__detail-grid">
                  <div>
                    <span>Task result UID</span>
                    <strong className="message-operation-panel__uid">
                      {task.uid}
                    </strong>
                  </div>

                  <div>
                    <span>Operation ID</span>
                    <strong>{formatValue(task.operation_ID)}</strong>
                  </div>

                  <div>
                    <span>Task type</span>
                    <strong>{task.task_type}</strong>
                  </div>

                  <div>
                    <span>Payload length</span>
                    <strong>
                      {formatValue(task.payload_length)} bytes
                    </strong>
                  </div>

                  <div>
                    <span>Payload CRC</span>
                    <strong>{formatValue(task.payload_crc)}</strong>
                  </div>

                  {matchingSubmittedTask && (
                    <div>
                      <span>Original task UID</span>
                      <strong className="message-operation-panel__uid">
                        {matchingSubmittedTask.taskUid}
                      </strong>
                    </div>
                  )}
                </div>

                {task.payload && (
                  <div className="message-operation-panel__payload-detail">
                    <span>RESULT PAYLOAD</span>
                    <p>{task.payload}</p>
                  </div>
                )}

                {task.error_description && (
                  <div className="message-operation-panel__task-warning">
                    <strong>Error description</strong>
                    <p>{task.error_description}</p>
                  </div>
                )}

                {!failed && (
                  <div className="message-operation-panel__task-result">
                    <strong>RESPONSE RECEIVED</strong>
                    <p>
                      A matching task result has been received. This
                      confirms that a response arrived, but does not
                      independently confirm that the OBC physically
                      completed the requested operation.
                    </p>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  // =========================================
  // UPSTREAM MESSAGE COMPOSER
  // =========================================

  // Render the upstream message submission form.
  function renderMessageComposer() {
    return (
      <div className="message-operation-panel__upstream-content">
        <form
          className="message-operation-panel__compose"
          onSubmit={handleSendMessage}
        >
          <label htmlFor="upstream-message">
            MESSAGE PAYLOAD
          </label>

          <textarea
            id="upstream-message"
            value={payload}
            onChange={(event) => setPayload(event.target.value)}
            placeholder="Enter message payload..."
          />

          <div className="message-operation-panel__compose-footer">
            <div className="message-operation-panel__custom-id">
              <label htmlFor="upstream-custom-id">
                CUSTOM ID (OPTIONAL)
              </label>

              <input
                id="upstream-custom-id"
                type="text"
                inputMode="numeric"
                value={customId}
                onChange={(event) => setCustomId(event.target.value)}
                placeholder="Customer-assigned reference"
              />

              <span className="message-operation-panel__custom-id-help">
                An optional reference used to identify your message.
              </span>
            </div>

            <button
              type="submit"
              className="message-operation-panel__send-button"
              disabled={!payload.trim() || sending}
            >
              {sending ? 'SENDING...' : 'SEND MESSAGE'}
            </button>
          </div>

          {sendStatus && (
            <p
              className={`message-operation-panel__send-status ${
                sendStatusIsError ? 'error' : 'success'
              }`}
            >
              {sendStatus}
            </p>
          )}
        </form>

        <div className="message-operation-panel__delivery">
          <div>
            <span>OUTGOING MESSAGES</span>
            <strong>{upstreamMessages.length}</strong>
          </div>

          <p>
            {upstreamMessages.length > 0
              ? 'Outgoing messages are included in Message History. Select one there to inspect its event timeline.'
              : 'No outgoing messages available.'}
          </p>
        </div>
      </div>
    );
  }

  // =========================================
  // UPSTREAM TASK OPERATIONS
  // =========================================

  // Render available task operations for the selected Beacon.
  function renderTaskOperations() {
    return (
      <div className="message-operation-panel__upstream-content">
        <div className="message-operation-panel__task-card">
          <div className="message-operation-panel__task-heading">
            <div>
              <span className="message-operation-panel__task-category">
                BEACON TASK
              </span>

              <h4>OBC Reset</h4>

              <p>
                Submit a reset instruction to the selected Beacon's
                Onboard Computer.
              </p>
            </div>

            <span className="message-operation-panel__task-icon">
              ↻
            </span>
          </div>

          <div className="message-operation-panel__task-information">
            <div>
              <span>TARGET BEACON</span>
              <strong>{beacon.alias || 'Unnamed Beacon'}</strong>
            </div>

            <div>
              <span>BEACON UID</span>
              <strong className="message-operation-panel__uid">
                {beacon.uid}
              </strong>
            </div>

            <div>
              <span>TASK TYPE</span>
              <strong>11 — OBC Reset</strong>
            </div>

            <div>
              <span>DIRECTION</span>
              <strong>UPSTREAM</strong>
            </div>
          </div>

          <div className="message-operation-panel__task-warning">
            <strong>
              Important

              <InfoTooltip
                label="Important information about OBC Reset"
                content="This submits a real reset task to the selected Beacon. Only submit it when authorised and ready. Submitting the task does not confirm that the OBC has completed the reset. Check the downstream Task Results tab for the reported result. This operation does not clear message history."
              />
            </strong>
          </div>

          <button
            type="button"
            className="message-operation-panel__reset-button"
            onClick={handleOBCReset}
            disabled={
              resettingOBC || beacon.status !== 'activated'
            }
          >
            {resettingOBC
              ? 'SUBMITTING TASK...'
              : 'SUBMIT OBC RESET'}
          </button>

          {beacon.status !== 'activated' && (
            <p className="message-operation-panel__send-status error">
              This Beacon is not activated. Task submission is disabled.
            </p>
          )}

          {resetStatus && (
            <div
              className={`message-operation-panel__task-result ${
                resetStatusIsError ? 'error' : 'success'
              }`}
            >
              <strong>
                {resetStatusIsError
                  ? 'TASK SUBMISSION NOT COMPLETED'
                  : 'TASK SUBMITTED'}
              </strong>

              <p>{resetStatus}</p>

              {resetResponse && (
                <div className="message-operation-panel__task-result-details">
                  <div>
                    <span>Task UID</span>
                    <strong>{resetResponse.taskUid}</strong>
                  </div>

                  <div>
                    <span>Operation ID</span>
                    <strong>{resetResponse.operationId}</strong>
                  </div>
                </div>
              )}

              {!resetStatusIsError && (
                <p className="message-operation-panel__task-result-note">
                  ANT61 accepted the submission. This does not confirm
                  that the OBC has completed the reset. Check the
                  Downstream Task Results tab for its response.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================
  // RENDER COMPONENT
  // =========================================

  return (
    <aside
      ref={panelRef}
      className="dashboard__mission message-operation-panel"
      style={{
        '--upstream-size': `${upstreamSize}%`,
      } as CSSProperties}
    >
      <header className="message-operation-panel__header">
        <div>
          <h2 className="message-operation-panel__title">
            MESSAGE OPERATIONS
          </h2>

          <p className="message-operation-panel__subtitle">
            Active Beacon: {beacon.alias || 'Unnamed Beacon'}
          </p>
        </div>

        <div className="message-operation-panel__header-actions">
          {hasUnseenNotifications && (
            <label className="message-operation-panel__notification-toggle">
              <span>NOTIFICATIONS</span>

              <input
                type="checkbox"
                checked={notificationEnabled}
                onChange={(event) =>
                  onNotificationEnabledChange(event.target.checked)
                }
                aria-label="Toggle notifications for this Beacon"
              />

              <span className="message-operation-panel__toggle-slider" />
            </label>
          )}

          <div className="message-operation-panel__connection">
            <span
              className={`message-operation-panel__indicator ${connectionStatus}`}
            />

            <span>
              {connectionStatus === 'live'
                ? 'LIVE'
                : connectionStatus === 'connecting'
                  ? 'CONNECTING'
                  : 'OFFLINE'}
            </span>
          </div>
        </div>
      </header>

      <section className="message-operation-panel__downstream">
        <div className="message-operation-panel__section-header">
          <div>
            <h3>DOWNSTREAM</h3>

            <p className="message-operation-panel__section-description">
              Incoming messages and task results travelling from the
              satellite towards Mission Control.
            </p>
          </div>

          <span className="message-operation-panel__direction">
            OBC → MISSION CONTROL
          </span>
        </div>

        <div className="message-operation-panel__tabs">
          <button
            type="button"
            className={`message-operation-panel__tab ${
              activeTab === 'incoming' ? 'active' : ''
            }`}
            onClick={() => handleTabChange('incoming')}
          >
            Incoming Messages
            <span>{downstreamMessages.length}</span>
          </button>

          <button
            type="button"
            className={`message-operation-panel__tab ${
              activeTab === 'history' ? 'active' : ''
            }`}
            onClick={() => handleTabChange('history')}
          >
            Message History
            <span>{messages.length}</span>
          </button>

          <button
            type="button"
            className={`message-operation-panel__tab ${
              activeTab === 'taskResults' ? 'active' : ''
            }`}
            onClick={() => handleTabChange('taskResults')}
          >
            Task Results
            <span>{pendingTasks.length + taskResults.length}</span>
          </button>
        </div>

        <div className="message-operation-panel__message-content">
          {messageError && activeTab !== 'taskResults' && (
            <p className="message-operation-panel__error">
              {messageError}
            </p>
          )}

          {activeTab === 'taskResults' ? (
            renderTaskResults()
          ) : loadingMessages ? (
            <div className="message-operation-panel__empty-state">
              Loading messages...
            </div>
          ) : activeTab === 'incoming' ? (
            <>
              {hasUnseenNotifications && (
                <div className="message-operation-panel__incoming-toolbar">
                  <div className="message-operation-panel__incoming-view-label">
                    <strong>
                      {showAllIncoming ? 'ALL INCOMING MESSAGES' : 'UNSEEN MESSAGES'}
                    </strong>

                    <span>
                      {showAllIncoming
                        ? `${downstreamMessages.length} total`
                        : `${visibleIncomingMessages.length} unseen`}
                    </span>
                  </div>

                  <div className="message-operation-panel__incoming-actions">
                    <button
                      type="button"
                      className="message-operation-panel__mark-all-seen"
                      onClick={handleMarkAllIncomingSeen}
                      disabled={unseenIncomingMessages.length === 0}
                      title="Mark every currently unseen incoming message as seen"
                    >
                      MARK ALL SEEN
                      <span>{unseenIncomingMessages.length}</span>
                    </button>

                    <label className="message-operation-panel__see-all-toggle">
                      <span>SEE ALL NOTIF</span>

                      <input
                        type="checkbox"
                        checked={showAllIncoming}
                        onChange={(event) =>
                          setShowAllIncoming(event.target.checked)
                        }
                        aria-label="Show all incoming messages"
                      />

                      <span className="message-operation-panel__see-all-slider" />
                    </label>
                  </div>
                </div>
              )}

              {renderMessageGroups(
                incomingGroups,
                showAllIncoming
                  ? 'No incoming messages available.'
                  : 'No unseen incoming messages. Turn on SEE ALL to view all incoming messages.'
              )}
            </>
          ) : (
            <>
              <div
                className="message-operation-panel__tabs"
                role="group"
                aria-label="Filter message history by direction"
              >
                <button
                  type="button"
                  className={`message-operation-panel__tab ${
                    historyDirectionFilter === 'both' ? 'active' : ''
                  }`}
                  aria-pressed={historyDirectionFilter === 'both'}
                  onClick={() => setHistoryDirectionFilter('both')}
                >
                  Both
                  <span>{messages.length}</span>
                </button>

                <button
                  type="button"
                  className={`message-operation-panel__tab ${
                    historyDirectionFilter === 'downstream' ? 'active' : ''
                  }`}
                  aria-pressed={historyDirectionFilter === 'downstream'}
                  onClick={() => setHistoryDirectionFilter('downstream')}
                >
                  Downstream
                  <span>{downstreamMessages.length}</span>
                </button>

                <button
                  type="button"
                  className={`message-operation-panel__tab ${
                    historyDirectionFilter === 'upstream' ? 'active' : ''
                  }`}
                  aria-pressed={historyDirectionFilter === 'upstream'}
                  onClick={() => setHistoryDirectionFilter('upstream')}
                >
                  Upstream
                  <span>{upstreamMessages.length}</span>
                </button>
              </div>

              {renderMessageGroups(
                historyGroups,
                historyDirectionFilter === 'both'
                  ? 'No message history available.'
                  : `No ${historyDirectionFilter} messages available.`
              )}
            </>
          )}
        </div>
      </section>

      <div
        className="message-operation-panel__resize-handle"
        role="separator"
        aria-label="Resize Downstream and Upstream panels"
        aria-orientation="horizontal"
        aria-valuenow={Math.round(upstreamSize)}
        aria-valuemin={20}
        aria-valuemax={65}
        aria-valuetext={`Upstream panel is ${Math.round(upstreamSize)} percent of available height`}
        tabIndex={0}
        onPointerDown={handleResizeStart}
        onPointerMove={handleResizeMove}
        onPointerUp={handleResizeEnd}
        onPointerCancel={handleResizeEnd}
        onLostPointerCapture={handleResizeEnd}
        onKeyDown={handleResizeKeyboard}
      />

      <section className="message-operation-panel__upstream">
        <div className="message-operation-panel__section-header">
          <div>
            <h3>UPSTREAM</h3>

            <p className="message-operation-panel__section-description">
              Send messages and task instructions from Mission Control
              towards the satellite OBC.
            </p>
          </div>

          <span className="message-operation-panel__direction">
            MISSION CONTROL → OBC
          </span>
        </div>

        <div className="message-operation-panel__tabs">
          <button
            type="button"
            className={`message-operation-panel__tab ${
              activeUpstreamTab === 'messages' ? 'active' : ''
            }`}
            onClick={() => handleUpstreamTabChange('messages')}
          >
            Send Messages
          </button>

          <button
            type="button"
            className={`message-operation-panel__tab ${
              activeUpstreamTab === 'tasks' ? 'active' : ''
            }`}
            onClick={() => handleUpstreamTabChange('tasks')}
          >
            Tasks
          </button>
        </div>

        {activeUpstreamTab === 'messages'
          ? renderMessageComposer()
          : renderTaskOperations()}
      </section>
    </aside>
  );
}

export default MessageOperationPanel;
