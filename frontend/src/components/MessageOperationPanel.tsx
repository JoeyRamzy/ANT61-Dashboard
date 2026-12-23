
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
  type Message,
  type MessageEvent,
  type Beacon,
} from '../api/telemetry';

import './MessageOperationPanel.css';

interface OpenMessageRequest {
  messageUid: string;
  requestId: number;
}

interface MessageOperationPanelProps {
  beacon: Beacon;
  notificationEnabled: boolean;
  onNotificationEnabledChange: (enabled: boolean) => void;
  openMessageRequest: OpenMessageRequest | null;
  onMessageSeen: (beaconUid: string, messageUid: string) => void;
}

type DownstreamTab = 'incoming' | 'history';
type ConnectionStatus = 'connecting' | 'live' | 'offline';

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
// PORTAL INFORMATION TOOLTIP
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

  function clearCloseTimer() {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function openTooltip() {
    clearCloseTimer();
    setIsOpen(true);
  }

  function scheduleClose() {
    clearCloseTimer();

    closeTimerRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 200);
  }

  function closeTooltip() {
    clearCloseTimer();
    setIsOpen(false);
  }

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
        buttonRect.left +
        buttonRect.width / 2 -
        tooltipRect.width / 2;

      left = Math.max(
        padding,
        Math.min(
          left,
          window.innerWidth - tooltipRect.width - padding
        )
      );

      let top = buttonRect.top - tooltipRect.height - gap;

      if (top < padding) {
        top = buttonRect.bottom + gap;
      }

      top = Math.max(
        padding,
        Math.min(
          top,
          window.innerHeight - tooltipRect.height - padding
        )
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
          if (event.key === 'Escape') {
            closeTooltip();
          }
        }}
        onClick={() => {
          setIsOpen((previous) => !previous);
        }}
      >
        <span aria-hidden="true">i</span>
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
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

  if (Number.isNaN(parsedDate.getTime())) {
    return 'Unknown date';
  }

  return parsedDate.toLocaleString();
}

function formatNode(node: string): string {
  return node.replaceAll('_', ' ').toUpperCase();
}

function formatEventType(eventType: string): string {
  return eventType.replaceAll('_', ' ').replaceAll(':', ' : ');
}

function formatValue(
  value: string | number | boolean | null | undefined
): string {
  if (value === null || value === undefined || value === '') {
    return 'Not available';
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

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
  const day = result.getDay();
  const daysSinceMonday = (day + 6) % 7;

  result.setDate(result.getDate() - daysSinceMonday);

  return result;
}

// =========================================
// MESSAGE DATE GROUPING
// =========================================

function groupMessagesByDate(
  messages: Message[]
): MessageDateGroup[] {
  const now = new Date();
  const today = startOfDay(now);

  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const thisWeek = startOfWeek(today);

  const lastWeek = new Date(thisWeek);
  lastWeek.setDate(lastWeek.getDate() - 7);

  const thisMonth = new Date(
    today.getFullYear(),
    today.getMonth(),
    1
  );

  const groups = new Map<string, Message[]>();

  for (const message of messages) {
    const messageDate = new Date(message.created_at);

    if (Number.isNaN(messageDate.getTime())) {
      const existing = groups.get('unknown') || [];
      existing.push(message);
      groups.set('unknown', existing);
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

    const existing = groups.get(key) || [];
    existing.push(message);
    groups.set(key, existing);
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

// =========================================
// MESSAGE MERGING
// =========================================

function mergeMessages(
  existingMessages: Message[],
  incomingMessages: Message[]
): Message[] {
  const messageMap = new Map<string, Message>();

  for (const message of existingMessages) {
    messageMap.set(message.uid, message);
  }

  for (const message of incomingMessages) {
    const existingMessage = messageMap.get(message.uid);

    if (!existingMessage) {
      messageMap.set(message.uid, message);
      continue;
    }

    const existingUpdatedAt = new Date(
      existingMessage.updated_at
    ).getTime();

    const incomingUpdatedAt = new Date(
      message.updated_at
    ).getTime();

    if (
      !Number.isNaN(incomingUpdatedAt) &&
      (
        Number.isNaN(existingUpdatedAt) ||
        incomingUpdatedAt >= existingUpdatedAt
      )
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

// =========================================
// MAIN COMPONENT
// =========================================

function MessageOperationPanel({
  beacon,
  notificationEnabled,
  onNotificationEnabledChange,
  openMessageRequest,
  onMessageSeen,
}: MessageOperationPanelProps) {
  const [activeTab, setActiveTab] =
    useState<DownstreamTab>('incoming');

  const [messages, setMessages] = useState<Message[]>([]);

  const [expandedMessageUid, setExpandedMessageUid] =
    useState<string | null>(null);

  const [collapsedDateGroups, setCollapsedDateGroups] =
    useState<Record<string, boolean>>({
      today: false,
      yesterday: true,
      'earlier-this-week': true,
      'last-week': true,
      'earlier-this-month': true,
      older: true,
      unknown: true,
    });

  const [messageEvents, setMessageEvents] =
    useState<MessageEvent[]>([]);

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

  // =========================================
  // PANEL RESIZING
  // =========================================

  const [upstreamSize, setUpstreamSize] = useState(30);

  const panelRef = useRef<HTMLElement | null>(null);
  const isResizing = useRef(false);

  const eventRequestId = useRef(0);
  const lastHandledOpenRequestId = useRef<number | null>(null);

  function handleResizeStart(
    event: ReactPointerEvent<HTMLDivElement>
  ) {
    event.preventDefault();
    isResizing.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleResizeMove(
    event: ReactPointerEvent<HTMLDivElement>
  ) {
    if (!isResizing.current || !panelRef.current) {
      return;
    }

    const panel = panelRef.current;
    const bounds = panel.getBoundingClientRect();

    const header = panel.querySelector(
      '.message-operation-panel__header'
    );

    const resizeHandle = panel.querySelector(
      '.message-operation-panel__resize-handle'
    );

    const headerHeight =
      header?.getBoundingClientRect().height || 0;

    const handleHeight =
      resizeHandle?.getBoundingClientRect().height || 0;

    const availableHeight =
      bounds.height - headerHeight - handleHeight;

    if (availableHeight <= 0) {
      return;
    }

    const upstreamHeight = bounds.bottom - event.clientY;

    const percentage =
      (upstreamHeight / availableHeight) * 100;

    setUpstreamSize(
      Math.min(65, Math.max(20, percentage))
    );
  }

  function handleResizeEnd() {
    isResizing.current = false;
  }

  function handleResizeKeyboard(
    event: ReactKeyboardEvent<HTMLDivElement>
  ) {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setUpstreamSize((previous) =>
        Math.min(65, previous + 2)
      );
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setUpstreamSize((previous) =>
        Math.max(20, previous - 2)
      );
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
      setExpandedMessageUid(null);
      setMessageEvents([]);

      try {
        const data = await getMessagesByBeacon(beacon.uid);

        if (!cancelled) {
          if (Array.isArray(data)) {
            setMessages((previousMessages) =>
              mergeMessages(previousMessages, data)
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
  // OPEN MESSAGE FROM NOTIFICATION
  // =========================================

  useEffect(() => {
    if (!openMessageRequest) return;

    if (
      lastHandledOpenRequestId.current ===
      openMessageRequest.requestId
    ) {
      return;
    }

    const requestedMessage = messages.find(
      (message) =>
        message.uid === openMessageRequest.messageUid
    );

    if (!requestedMessage) return;

    lastHandledOpenRequestId.current =
      openMessageRequest.requestId;

    setActiveTab('incoming');

    eventRequestId.current += 1;

    setExpandedMessageUid(requestedMessage.uid);
    setMessageEvents([]);
    setEventError('');
    setLoadingEvents(false);

    if (requestedMessage.direction === 'downstream') {
      onMessageSeen(beacon.uid, requestedMessage.uid);
    }
  }, [
    openMessageRequest,
    messages,
    beacon.uid,
    onMessageSeen,
  ]);

  // =========================================
  // LIVE MESSAGE SUBSCRIPTION
  // =========================================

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
      setMessageError(
        'Unable to create the message stream connection.'
      );
      return;
    }

    socket.addEventListener('open', () => {
      if (cancelled) {
        socket.close();
        return;
      }

      socket.send(
        JSON.stringify({
          type: 'subscribe',
          beaconAlias: beacon.alias,
        })
      );

      setConnectionStatus('live');
    });

    socket.addEventListener('message', (event) => {
      if (cancelled) return;

      try {
        const response = JSON.parse(event.data);

        if (
          response.type === 'messages' &&
          response.beaconAlias === beacon.alias &&
          Array.isArray(response.data)
        ) {
          setMessages((previousMessages) =>
            mergeMessages(
              previousMessages,
              response.data as Message[]
            )
          );

          setMessageError('');
        }
      } catch {
        console.error('Unable to process incoming message data.');
      }
    });

    socket.addEventListener('error', () => {
      if (!cancelled) {
        setConnectionStatus('offline');
        setMessageError(
          'Unable to connect to the message stream.'
        );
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
  // FILTER MESSAGES BY DIRECTION
  // =========================================

  const downstreamMessages = messages.filter(
    (message) => message.direction === 'downstream'
  );

  const upstreamMessages = messages.filter(
    (message) => message.direction === 'upstream'
  );

  const incomingGroups = groupMessagesByDate(
    downstreamMessages
  );

  const historyGroups = groupMessagesByDate(messages);

  // =========================================
  // DATE GROUP CONTROLS
  // =========================================

  function handleToggleDateGroup(groupKey: string) {
    setCollapsedDateGroups((previous) => ({
      ...previous,
      [groupKey]: !previous[groupKey],
    }));
  }

  // =========================================
  // INCOMING MESSAGE EXPANSION
  // =========================================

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

  // =========================================
  // HISTORY MESSAGE EXPANSION
  // =========================================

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

  // =========================================
  // TAB CONTROLS
  // =========================================

  function handleTabChange(tab: DownstreamTab) {
    eventRequestId.current += 1;

    setActiveTab(tab);
    setExpandedMessageUid(null);
    setMessageEvents([]);
    setEventError('');
    setLoadingEvents(false);
  }

  // =========================================
  // SEND UPSTREAM MESSAGE
  // =========================================

  async function handleSendMessage(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!payload.trim()) {
      setSendStatus('Please enter a message payload.');
      setSendStatusIsError(true);
      return;
    }

    if (
      customId.trim() &&
      !/^\d+$/.test(customId.trim())
    ) {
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
      setSendStatusIsError(false);

      try {
        const updatedMessages =
          await getMessagesByBeacon(beacon.uid);

        if (Array.isArray(updatedMessages)) {
          setMessages((previousMessages) =>
            mergeMessages(previousMessages, updatedMessages)
          );
        }
      } catch (refreshError) {
        console.error(
          'Message was submitted, but refreshing the message list failed:',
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
  // MESSAGE INFORMATION
  // =========================================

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
              label={`Information about ${isUpstream ? 'upstream' : 'downstream'} message direction`}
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
            <strong>
              {formatValue(message.direction).toUpperCase()}
            </strong>
          </div>

          <div>
            <span>Payload length</span>
            <strong>
              {formatValue(message.payload_length)} bytes
            </strong>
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
              {message.whole_crc_validated
                ? 'Valid'
                : 'Not validated'}
            </strong>
          </div>

          <div>
            <span>Transmission stopped</span>
            <strong
              className={
                message.killed
                  ? 'status-warning'
                  : 'status-good'
              }
            >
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
            {message.payload_string ||
              'No readable text payload available.'}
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

              const nodeName = stage.key.replace(
                '_progress',
                ''
              );

              const isCurrentNode =
                message.current_node === nodeName ||
                (
                  stage.key === 'beacon_node_progress' &&
                  message.current_node === 'beacon'
                );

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
                      {hasProgress
                        ? `${safeProgress}%`
                        : 'N/A'}
                    </strong>
                  </div>

                  <div className="message-operation-panel__progress-track">
                    <div
                      className="message-operation-panel__progress-fill"
                      style={{
                        width: `${safeProgress}%`,
                      }}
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
  // EVENT TIMELINE
  // =========================================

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

              <span>
                {formatDate(messageEvent.happened_at)}
              </span>

              {messageEvent.description && (
                <p>{messageEvent.description}</p>
              )}

              <div className="message-operation-panel__event-metadata">
                <span>
                  Event type ID: {messageEvent.type_id}
                </span>

                {messageEvent.error_code !== null && (
                  <span className="status-warning">
                    Error code: {messageEvent.error_code}
                  </span>
                )}
              </div>

              {messageEvent.iridium_message_uuid && (
                <div className="message-operation-panel__event-technical">
                  <span>Iridium message UID</span>
                  <strong>
                    {messageEvent.iridium_message_uuid}
                  </strong>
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

  function renderMessageSummary(message: Message) {
    const isExpanded = expandedMessageUid === message.uid;
    const isUpstream = message.direction === 'upstream';

    return (
      <article
        className={`message-operation-panel__message ${
          isExpanded ? 'expanded' : ''
        }`}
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
                onClick={() =>
                  handleToggleDateGroup(group.key)
                }
              >
                <span className="message-operation-panel__date-group-title">
                  <span className="message-operation-panel__date-chevron">
                    {isCollapsed ? '›' : '⌄'}
                  </span>

                  {group.label}
                </span>

                <span className="message-operation-panel__date-count">
                  {group.messages.length}
                  {group.messages.length === 1
                    ? ' message'
                    : ' messages'}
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
  // RENDER COMPONENT
  // =========================================

  return (
    <aside
      ref={panelRef}
      className="dashboard__mission message-operation-panel"
      style={
        {
          '--upstream-size': `${upstreamSize}%`,
        } as CSSProperties
      }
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
              Incoming messages travelling from the satellite towards
              Mission Control.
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
        </div>

        <div className="message-operation-panel__message-content">
          {messageError && (
            <p className="message-operation-panel__error">
              {messageError}
            </p>
          )}

          {loadingMessages ? (
            <div className="message-operation-panel__empty-state">
              Loading messages...
            </div>
          ) : activeTab === 'incoming' ? (
            renderMessageGroups(
              incomingGroups,
              'No incoming messages available.'
            )
          ) : (
            renderMessageGroups(
              historyGroups,
              'No message history available.'
            )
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
              Send a message from Mission Control towards the satellite OBC.
            </p>
          </div>

          <span className="message-operation-panel__direction">
            MISSION CONTROL → OBC
          </span>
        </div>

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
              onChange={(event) =>
                setPayload(event.target.value)
              }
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
                  onChange={(event) =>
                    setCustomId(event.target.value)
                  }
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
      </section>
    </aside>
  );
}

export default MessageOperationPanel;
