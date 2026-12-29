
/*
 * Dashboard
 *
 * Main dashboard page for Beacon Mission Control.
 *
 * Coordinates Beacon selection, live telemetry, message subscriptions,
 * notification tracking, panel resizing, and communication between
 * the dashboard's individual components.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import type {
  CSSProperties,
  PointerEvent as ReactPointerEvent,
} from 'react';

import WorldMap from '../components/WorldMap';
import BeaconPanel from '../components/BeaconPanel';
import TelemetryPanel from '../components/TelemetryPanel';
import MessageOperationPanel from '../components/MessageOperationPanel';
import NotificationContainer from '../components/NotificationContainer';

import type {
  NotificationItem,
} from '../components/NotificationContainer';

import { useDashboardSettings } from '../Context/DashboardSettingsContext';

import {
  getBeaconLocations,
  getMessagesByBeacon,
  type Beacon,
  type BeaconTelemetry,
  type Message,
} from '../api/telemetry';

import './Dashboard.css';

// =========================================
// CONSTANTS
// Defines shared filter values, WebSocket
// endpoints, and notification storage keys.
// =========================================

const ALL_FILTER = 'all';
const UNASSIGNED_FILTER = '__unassigned__';

const TELEMETRY_WS_URL = 'ws://localhost:3001/ws/telemetry';
const MESSAGES_WS_URL = 'ws://localhost:3001/ws/messages';

const NOTIFICATION_STORAGE_KEY = 'ant61-notification-state-v1';

// =========================================
// WEBSOCKET MESSAGE TYPES
// Defines the expected structures received
// from the backend WebSocket connections.
// =========================================

interface TelemetrySocketMessage {
  type: 'subscribed' | 'telemetry' | 'error';
  beaconUid?: string;
  data?: BeaconTelemetry[];
  message?: string;
}

interface MessagesSocketMessage {
  type: 'subscribed' | 'messages' | 'error';
  beaconAlias?: string;
  data?: Message[];
  message?: string;
}

// =========================================
// NOTIFICATION TYPES
// Defines the notification state persisted
// between dashboard sessions.
// =========================================

interface PersistedNotificationState {
  knownMessageIds: Record<string, string[]>;
  unseenMessageIds: Record<string, string[]>;
}

interface OpenMessageRequest {
  messageUid: string;
  requestId: number;
}

// =========================================
// PANEL RESIZING TYPES
// Defines the state required to resize the
// dashboard's three main panels.
// =========================================

interface PanelDrag {
  panel: 'A' | 'B' | 'C';
  startPosition: number;
  startSize: number;
}

// =========================================
// MESSAGE CACHE HELPERS
// =========================================

// Merges incoming messages with cached messages using their stable UID.
// Existing messages are updated while messages not present in the
// incoming data are retained.
function mergeCachedMessages(
  previousMessages: Message[],
  incomingMessages: Message[],
): Message[] {
  const messagesByUid = new Map<string, Message>();

  previousMessages.forEach((message) => {
    messagesByUid.set(message.uid, message);
  });

  incomingMessages.forEach((message) => {
    const existingMessage = messagesByUid.get(message.uid);

    messagesByUid.set(message.uid, {
      ...existingMessage,
      ...message,
    });
  });

  return Array.from(messagesByUid.values()).sort(
    (a, b) =>
      Date.parse(b.created_at) - Date.parse(a.created_at),
  );
}

// =========================================
// NOTIFICATION STORAGE HELPERS
// =========================================

// Creates a fresh empty notification state.
function createDefaultNotificationState(): PersistedNotificationState {
  return {
    knownMessageIds: {},
    unseenMessageIds: {},
  };
}

// Checks whether a value is a non-null object and not an array.
function isNotificationStateObject(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

// Validates and deduplicates a stored collection of message IDs.
function validateStoredMessageIds(
  value: unknown,
): Record<string, string[]> {
  if (!isNotificationStateObject(value)) {
    return {};
  }

  const validatedIds: Record<string, string[]> = {};

  Object.entries(value).forEach(([beaconUid, messageIds]) => {
    if (
      beaconUid.trim().length === 0 ||
      !Array.isArray(messageIds)
    ) {
      return;
    }

    validatedIds[beaconUid] = Array.from(
      new Set(
        messageIds.filter(
          (messageUid): messageUid is string =>
            typeof messageUid === 'string' &&
            messageUid.trim().length > 0,
        ),
      ),
    );
  });

  return validatedIds;
}

// Loads persisted notification tracking state from localStorage.
// Invalid or unavailable data falls back to an empty notification state.
function loadNotificationState(): PersistedNotificationState {
  try {
    const stored = localStorage.getItem(
      NOTIFICATION_STORAGE_KEY,
    );

    if (!stored) {
      return createDefaultNotificationState();
    }

    const parsed: unknown = JSON.parse(stored);

    if (!isNotificationStateObject(parsed)) {
      return createDefaultNotificationState();
    }

    return {
      knownMessageIds: validateStoredMessageIds(
        parsed.knownMessageIds,
      ),

      unseenMessageIds: validateStoredMessageIds(
        parsed.unseenMessageIds,
      ),
    };
  } catch (error) {
    console.error(
      'Unable to load notification state:',
      error,
    );

    return createDefaultNotificationState();
  }
}

// =========================================
// STUDIO LAYOUT SETTINGS
// Defines the default dimensions and minimum
// or maximum sizes of the dashboard panels.
// =========================================

const DEFAULT_MAP_HEIGHT = 33.33;
const DEFAULT_MISSION_WIDTH = 33.33;
const DEFAULT_BEACON_WIDTH = 22;

const MIN_MAP_HEIGHT = 18;
const MAX_MAP_HEIGHT = 82;
const COLLAPSE_A_THRESHOLD = 82;

const MIN_MISSION_WIDTH = 12;
const MAX_MISSION_WIDTH = 50;
const COLLAPSE_B_THRESHOLD = 12;

const MIN_BEACON_WIDTH = 22;
const MAX_BEACON_WIDTH = 40;
const MIN_TELEMETRY_WIDTH = 25;

// =========================================
// DASHBOARD COMPONENT
// Coordinates the dashboard's shared state,
// subscriptions, interactions, and layout.
// =========================================

function Dashboard() {
  // =========================================
  // DASHBOARD SETTINGS INTEGRATION
  // Retrieves shared settings and notification
  // preferences from DashboardSettingsContext.
  // =========================================

  const { settings, saveSettings } = useDashboardSettings();

  const notificationEnabledByBeacon =
    settings.notifications.enabledByBeacon;

  // Keeps the latest notification preferences available to
  // WebSocket callbacks without reconnecting the subscription.
  const notificationEnabledByBeaconRef = useRef(
    notificationEnabledByBeacon,
  );

  useEffect(() => {
    notificationEnabledByBeaconRef.current =
      notificationEnabledByBeacon;
  }, [notificationEnabledByBeacon]);

  // =========================================
  // BEACON STATE
  // Stores Beacon information, telemetry,
  // selection, hover, and filtering state.
  // =========================================

  const [beacons, setBeacons] = useState<Beacon[]>([]);

  const [telemetryByBeacon, setTelemetryByBeacon] = useState<
    Record<string, BeaconTelemetry>
  >({});

  const [selectedBeaconUid, setSelectedBeaconUid] =
    useState<string | null>(null);

  // Provides the latest selected Beacon UID to asynchronous callbacks.
  const selectedBeaconUidRef = useRef<string | null>(null);

  const [hoveredBeaconUid, setHoveredBeaconUid] =
    useState<string | null>(null);

  const [focusRequest, setFocusRequest] = useState(0);

  const [teamFilter, setTeamFilter] = useState(ALL_FILTER);
  const [satelliteFilter, setSatelliteFilter] = useState(ALL_FILTER);

  const [hideOtherBeacons, setHideOtherBeacons] =
    useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // =========================================
  // MESSAGE CACHE
  // Stores messages received from REST requests
  // and live message subscriptions.
  // =========================================

  const [messagesByBeacon, setMessagesByBeacon] = useState<
    Record<string, Message[]>
  >({});

  // =========================================
  // NOTIFICATION STATE
  // Tracks known messages, unseen messages,
  // floating notifications, and message requests.
  // =========================================

  const [initialNotificationState] = useState(
    loadNotificationState,
  );

  const [knownMessageIds, setKnownMessageIds] = useState<
    Record<string, string[]>
  >(initialNotificationState.knownMessageIds);

  const [unseenMessageIds, setUnseenMessageIds] = useState<
    Record<string, string[]>
  >(initialNotificationState.unseenMessageIds);

  // Provides synchronous access to the latest known message IDs.
  const knownMessageIdsRef = useRef(knownMessageIds);

  const [notifications, setNotifications] = useState<
    NotificationItem[]
  >([]);

  const [openMessageRequest, setOpenMessageRequest] =
    useState<OpenMessageRequest | null>(null);

  const openMessageRequestCounter = useRef(0);

  useEffect(() => {
    knownMessageIdsRef.current = knownMessageIds;
  }, [knownMessageIds]);

  // =========================================
  // PERSIST NOTIFICATION STATE
  // Saves known and unseen message IDs while
  // keeping notification preferences separate.
  // =========================================

  useEffect(() => {
    const stateToSave: PersistedNotificationState = {
      knownMessageIds,
      unseenMessageIds,
    };

    try {
      localStorage.setItem(
        NOTIFICATION_STORAGE_KEY,
        JSON.stringify(stateToSave),
      );
    } catch (error) {
      console.error(
        'Unable to save notification state:',
        error,
      );
    }
  }, [knownMessageIds, unseenMessageIds]);

  // =========================================
  // STUDIO PANEL STATE
  // Stores panel dimensions, collapsed states,
  // and the currently active resize operation.
  // =========================================

  const [mapHeight, setMapHeight] = useState(
    DEFAULT_MAP_HEIGHT,
  );

  const [missionWidth, setMissionWidth] = useState(
    DEFAULT_MISSION_WIDTH,
  );

  const [beaconWidth, setBeaconWidth] = useState(
    DEFAULT_BEACON_WIDTH,
  );

  const [panelACollapsed, setPanelACollapsed] =
    useState(false);

  const [panelBCollapsed, setPanelBCollapsed] =
    useState(false);

  const [panelDrag, setPanelDrag] =
    useState<PanelDrag | null>(null);

  // =========================================
  // FETCH INITIAL BEACON LOCATIONS
  // Retrieves the initial Beacon list from
  // the backend when the Dashboard mounts.
  // =========================================

  useEffect(() => {
    let cancelled = false;

    async function fetchBeacons() {
      try {
        const data = await getBeaconLocations();

        if (cancelled) return;

        setBeacons(data);
        setError(null);
      } catch (err) {
        if (cancelled) return;

        console.error(
          'Error fetching Beacon locations:',
          err,
        );

        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load Beacon locations.',
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchBeacons();

    return () => {
      cancelled = true;
    };
  }, []);

  // =========================================
  // BEACON SUBSCRIPTION KEY
  // Creates a stable dependency from the Beacon
  // UIDs used by the telemetry and message effects.
  // =========================================

  const beaconUidKey = beacons
    .map((beacon) => beacon.uid)
    .join(',');

  // =========================================
  // LIVE TELEMETRY SUBSCRIPTIONS
  // Opens a WebSocket connection for each Beacon
  // and updates its telemetry and map location.
  // =========================================

  useEffect(() => {
    if (!beaconUidKey) return;

    const beaconUids = beaconUidKey.split(',');
    const sockets: WebSocket[] = [];

    beaconUids.forEach((beaconUid) => {
      const socket = new WebSocket(TELEMETRY_WS_URL);

      sockets.push(socket);

      // Subscribe to telemetry after the socket connects.
      socket.addEventListener('open', () => {
        console.log(
          `Connecting to live telemetry for Beacon: ${beaconUid}`,
        );

        socket.send(
          JSON.stringify({
            type: 'subscribe',
            beaconUid,
          }),
        );
      });

      // Process incoming telemetry updates.
      socket.addEventListener('message', (event) => {
        try {
          const response = JSON.parse(
            String(event.data),
          ) as TelemetrySocketMessage;

          if (response.type === 'subscribed') {
            console.log(
              `Live telemetry subscription active: ${beaconUid}`,
            );
            return;
          }

          if (response.type === 'error') {
            console.error(
              `Telemetry error for Beacon ${beaconUid}:`,
              response.message,
            );
            return;
          }

          if (response.type !== 'telemetry') return;

          const latestTelemetry = response.data?.[0];

          if (!latestTelemetry) return;

          if (latestTelemetry.beacon_uid !== beaconUid) return;

          const latitude =
            latestTelemetry.location_latitude;

          const longitude =
            latestTelemetry.location_longitude;

          // Keep the most recent telemetry record for this Beacon.
          setTelemetryByBeacon((currentTelemetry) => {
            const previousTelemetry =
              currentTelemetry[beaconUid];

            if (
              previousTelemetry &&
              Date.parse(latestTelemetry.created_at) <
                Date.parse(previousTelemetry.created_at)
            ) {
              return currentTelemetry;
            }

            return {
              ...currentTelemetry,
              [beaconUid]: latestTelemetry,
            };
          });

          // Ignore invalid coordinates when updating map locations.
          if (
            typeof latitude !== 'number' ||
            !Number.isFinite(latitude) ||
            typeof longitude !== 'number' ||
            !Number.isFinite(longitude)
          ) {
            return;
          }

          // Update the matching Beacon with its latest location.
          setBeacons((currentBeacons) =>
            currentBeacons.map((beacon) => {
              if (beacon.uid !== beaconUid) return beacon;

              if (
                beacon.location &&
                Date.parse(latestTelemetry.created_at) <
                  Date.parse(beacon.location.created_at)
              ) {
                return beacon;
              }

              return {
                ...beacon,
                location: {
                  uid: latestTelemetry.uid,
                  beacon_uid: latestTelemetry.beacon_uid,
                  created_at: latestTelemetry.created_at,
                  location_latitude: latitude,
                  location_longitude: longitude,
                  location_altitude:
                    latestTelemetry.location_altitude,
                  location_timestamp:
                    latestTelemetry.location_timestamp ||
                    latestTelemetry.created_at,
                },
              };
            }),
          );
        } catch (err) {
          console.error(
            'Unable to process telemetry message:',
            err,
          );
        }
      });

      // Report WebSocket connection errors.
      socket.addEventListener('error', (event) => {
        console.error(
          `WebSocket error for Beacon ${beaconUid}:`,
          event,
        );
      });
    });

    // Close all telemetry connections when the subscription is removed.
    return () => {
      sockets.forEach((socket) => {
        if (socket.readyState !== WebSocket.CLOSED) {
          socket.close();
        }
      });
    };
  }, [beaconUidKey]);

  // =========================================
  // LIVE MESSAGE SUBSCRIPTIONS
  // Opens the WebSocket before loading REST
  // history to reduce the chance of missing
  // messages during initialisation.
  // =========================================

  useEffect(() => {
    if (beacons.length === 0) return;

    let cancelled = false;
    let historyLoaded = false;

    let messageSocket: WebSocket | null = null;

    // Stores incoming WebSocket batches until the initial REST
    // history has loaded and existing messages have been identified.
    const pendingMessageBatches: Array<{
      beacon: Beacon;
      messages: Message[];
    }> = [];

    // Resolves a Beacon using its alias from the backend subscription.
    const findBeaconByAlias = (alias: string) =>
      beacons.find((beacon) => beacon.alias === alias);

    // Processes an incoming message batch after the initial history
    // has been loaded and known messages have been registered.
    const processMessageBatch = (
      beacon: Beacon,
      incomingMessages: Message[],
    ) => {
      if (cancelled) return;

      // Keep all message directions available to Message Operations.
      const beaconMessages = incomingMessages.filter(
        (message) => message.beacon_uid === beacon.uid,
      );

      if (beaconMessages.length > 0) {
        setMessagesByBeacon((current) => ({
          ...current,
          [beacon.uid]: mergeCachedMessages(
            current[beacon.uid] ?? [],
            beaconMessages,
          ),
        }));
      }

      // Only new downstream messages generate notifications.
      incomingMessages.forEach((message) => {
        if (message.direction !== 'downstream') return;

        if (message.beacon_uid !== beacon.uid) return;

        const messageUid = message.uid;

        const currentKnown =
          knownMessageIdsRef.current[beacon.uid] ?? [];

        // Ignore messages that have already been processed.
        if (currentKnown.includes(messageUid)) return;

        const updatedKnown = [
          ...currentKnown,
          messageUid,
        ];

        // Update the ref immediately to prevent duplicate processing.
        knownMessageIdsRef.current = {
          ...knownMessageIdsRef.current,
          [beacon.uid]: updatedKnown,
        };

        setKnownMessageIds((current) => ({
          ...current,
          [beacon.uid]: updatedKnown,
        }));

        // Track unseen state independently of floating notifications.
        setUnseenMessageIds((current) => {
          const currentUnseen =
            current[beacon.uid] ?? [];

          if (currentUnseen.includes(messageUid)) {
            return current;
          }

          return {
            ...current,
            [beacon.uid]: [
              ...currentUnseen,
              messageUid,
            ],
          };
        });

        // Don't interrupt the operator if they are viewing this Beacon.
        if (
          selectedBeaconUidRef.current === beacon.uid
        ) {
          return;
        }

        // Notification preferences default to enabled.
        if (
          notificationEnabledByBeaconRef.current[
            beacon.uid
          ] === false
        ) {
          return;
        }

        const notification: NotificationItem = {
          messageUid,
          beaconUid: beacon.uid,
          beaconAlias: beacon.alias,
          createdAt: message.created_at,
        };

        setNotifications((current) => {
          if (
            current.some(
              (item) => item.messageUid === messageUid,
            )
          ) {
            return current;
          }

          // Place the newest notification at the top.
          return [notification, ...current];
        });
      });
    };

    // Processes any WebSocket messages received while REST history
    // was still loading.
    const processPendingMessageBatches = () => {
      if (cancelled || !historyLoaded) return;

      const batches = pendingMessageBatches.splice(0);

      batches.forEach(({ beacon, messages }) => {
        processMessageBatch(beacon, messages);
      });
    };

    // Opens the WebSocket and subscribes to every Beacon.
    // This happens before the REST history requests begin.
    messageSocket = new WebSocket(MESSAGES_WS_URL);

    messageSocket.addEventListener('open', () => {
      if (cancelled || !messageSocket) return;

      console.log('Connected to live Beacon messages.');

      beacons.forEach((beacon) => {
        messageSocket?.send(
          JSON.stringify({
            type: 'subscribe',
            beaconAlias: beacon.alias,
          }),
        );
      });
    });

    // Processes incoming message batches or temporarily buffers them.
    messageSocket.addEventListener('message', (event) => {
      if (cancelled) return;

      try {
        const response = JSON.parse(
          String(event.data),
        ) as MessagesSocketMessage;

        if (response.type === 'subscribed') {
          console.log(
            `Message subscription active: ${response.beaconAlias}`,
          );
          return;
        }

        if (response.type === 'error') {
          console.error(
            'Message subscription error:',
            response.message,
          );
          return;
        }

        if (response.type !== 'messages') return;

        if (!response.beaconAlias) return;

        const beacon = findBeaconByAlias(
          response.beaconAlias,
        );

        if (!beacon) {
          console.warn(
            'Received messages for an unknown Beacon alias:',
            response.beaconAlias,
          );
          return;
        }

        const incomingMessages = response.data ?? [];

        if (incomingMessages.length === 0) return;

        // Buffer incoming updates until the REST baseline is ready.
        if (!historyLoaded) {
          pendingMessageBatches.push({
            beacon,
            messages: incomingMessages,
          });

          return;
        }

        processMessageBatch(beacon, incomingMessages);
      } catch (err) {
        console.error(
          'Unable to process incoming message notification:',
          err,
        );
      }
    });

    // Report message subscription errors.
    messageSocket.addEventListener('error', (event) => {
      console.error(
        'Messages WebSocket error:',
        event,
      );
    });

    // Log when the message subscription disconnects.
    messageSocket.addEventListener('close', () => {
      console.log('Messages WebSocket disconnected.');
    });

    // Load the existing message history while the live subscription
    // is already active. Requests run concurrently rather than
    // waiting for each Beacon individually.
    async function loadInitialMessageHistory() {
      const historyResults = await Promise.all(
        beacons.map(async (beacon) => {
          try {
            const existingMessages = await getMessagesByBeacon(
              beacon.uid,
            );

            return {
              beacon,
              messages: existingMessages,
            };
          } catch (err) {
            console.error(
              `Unable to load existing messages for Beacon ${beacon.alias}:`,
              err,
            );

            return {
              beacon,
              messages: [] as Message[],
            };
          }
        }),
      );

      if (cancelled) return;

      historyResults.forEach(({ beacon, messages }) => {
        // Merge the initial history into the local message cache.
        if (messages.length > 0) {
          setMessagesByBeacon((current) => ({
            ...current,
            [beacon.uid]: mergeCachedMessages(
              current[beacon.uid] ?? [],
              messages,
            ),
          }));
        }

        // Treat messages from the initial REST history as already known.
        // They should not generate notifications just because the
        // dashboard has been opened or refreshed.
        const existingIds = messages
          .filter(
            (message) => message.direction === 'downstream',
          )
          .map((message) => message.uid);

        const currentKnown =
          knownMessageIdsRef.current[beacon.uid] ?? [];

        const mergedKnown = Array.from(
          new Set([...currentKnown, ...existingIds]),
        );

        knownMessageIdsRef.current = {
          ...knownMessageIdsRef.current,
          [beacon.uid]: mergedKnown,
        };

        setKnownMessageIds((current) => ({
          ...current,
          [beacon.uid]: mergedKnown,
        }));
      });

      // The initial REST history is now ready.
      // Process any messages that arrived while it was loading.
      historyLoaded = true;

      processPendingMessageBatches();
    }

    loadInitialMessageHistory();

    // Cancel pending initialisation and close the message connection.
    return () => {
      cancelled = true;
      pendingMessageBatches.length = 0;

      if (
        messageSocket &&
        messageSocket.readyState !== WebSocket.CLOSED
      ) {
        messageSocket.close();
      }
    };
  }, [beaconUidKey]);

  // =========================================
  // NOTIFICATION ACTIONS
  // Handles floating notification dismissal,
  // notification preferences, and seen state.
  // =========================================

  // Dismisses a floating notification without marking its message as seen.
  const handleDismissNotification = (
    messageUid: string,
  ) => {
    setNotifications((current) =>
      current.filter(
        (notification) =>
          notification.messageUid !== messageUid,
      ),
    );
  };

  // Clears all floating notifications without changing unseen message state.
  const handleClearAllNotifications = () => {
    setNotifications([]);
  };

  // Updates the notification preference for an individual Beacon.
  const handleNotificationEnabledChange = (
    beaconUid: string,
    enabled: boolean,
  ) => {
    // Update the ref immediately so incoming WebSocket messages
    // use the new preference without waiting for the next effect.
    notificationEnabledByBeaconRef.current = {
      ...notificationEnabledByBeaconRef.current,
      [beaconUid]: enabled,
    };

    saveSettings({
      ...settings,
      notifications: {
        ...settings.notifications,
        enabledByBeacon: {
          ...settings.notifications.enabledByBeacon,
          [beaconUid]: enabled,
        },
      },
    });

    // Remove existing floating notifications when notifications are disabled.
    if (!enabled) {
      const beaconNotifications = notifications
        .filter(
          (notification) =>
            notification.beaconUid === beaconUid,
        )
        .map((notification) => notification.messageUid);

      setNotifications((current) =>
        current.filter(
          (notification) =>
            notification.beaconUid !== beaconUid,
        ),
      );

      console.log(
        `Notifications disabled for Beacon ${beaconUid}.`,
        beaconNotifications.length,
      );
    }
  };

  // Marks every currently unseen incoming message across all Beacons as seen.
  const handleMarkAllMessagesSeen = () => {
    setUnseenMessageIds({});

    // Remove floating cards for messages that have just been marked as seen.
    setNotifications([]);
  };

  // Marks an individual message as seen and removes its floating notification.
  const handleMessageSeen = (
    beaconUid: string,
    messageUid: string,
  ) => {
    setUnseenMessageIds((current) => {
      const currentUnseen = current[beaconUid] ?? [];

      return {
        ...current,
        [beaconUid]: currentUnseen.filter(
          (uid) => uid !== messageUid,
        ),
      };
    });

    setNotifications((current) =>
      current.filter(
        (notification) =>
          notification.messageUid !== messageUid,
      ),
    );
  };

  // Opens the selected message from a floating notification.
  const handleOpenNotification = (
    notification: NotificationItem,
  ) => {
    // Clear filters so the target Beacon cannot be hidden.
    setTeamFilter(ALL_FILTER);
    setSatelliteFilter(ALL_FILTER);
    setHideOtherBeacons(false);

    // Update the ref immediately for asynchronous callbacks.
    selectedBeaconUidRef.current = notification.beaconUid;

    // Select the Beacon and request a map focus.
    setSelectedBeaconUid(notification.beaconUid);
    setFocusRequest((current) => current + 1);

    // Generate a unique request ID so repeated message selections are recognised.
    openMessageRequestCounter.current += 1;

    setOpenMessageRequest({
      messageUid: notification.messageUid,
      requestId: openMessageRequestCounter.current,
    });

    // Remove the floating card without marking its message as seen.
    handleDismissNotification(notification.messageUid);
  };

  // =========================================
  // UNSEEN MESSAGE COUNTS
  // Calculates the number of unseen messages
  // associated with each Beacon.
  // =========================================

  const unseenCountsByBeacon = useMemo(() => {
    const counts: Record<string, number> = {};

    Object.entries(unseenMessageIds).forEach(
      ([beaconUid, messageIds]) => {
        counts[beaconUid] = messageIds.length;
      },
    );

    return counts;
  }, [unseenMessageIds]);

  // =========================================
  // BEACON FILTERING
  // Filters Beacons according to their
  // selected Team and Satellite.
  // =========================================

  const filteredBeacons = useMemo(() => {
    return beacons.filter((beacon) => {
      const matchesTeam =
        teamFilter === ALL_FILTER ||
        (teamFilter === UNASSIGNED_FILTER
          ? beacon.team_uid === null
          : beacon.team_uid === teamFilter);

      const matchesSatellite =
        satelliteFilter === ALL_FILTER ||
        (satelliteFilter === UNASSIGNED_FILTER
          ? beacon.satellite_uid === null
          : beacon.satellite_uid === satelliteFilter);

      return matchesTeam && matchesSatellite;
    });
  }, [beacons, teamFilter, satelliteFilter]);

  // =========================================
  // MAP BEACON FILTERING
  // Optionally displays only the selected Beacon
  // on the map while preserving the panel filters.
  // =========================================

  const mapBeacons = useMemo(() => {
    if (!hideOtherBeacons || !selectedBeaconUid) {
      return filteredBeacons;
    }

    return filteredBeacons.filter(
      (beacon) => beacon.uid === selectedBeaconUid,
    );
  }, [
    filteredBeacons,
    hideOtherBeacons,
    selectedBeaconUid,
  ]);

  // =========================================
  // SELECTED BEACON DATA
  // Retrieves the selected Beacon's current
  // telemetry, messages, and preferences.
  // =========================================

  const selectedBeacon = useMemo(
    () =>
      beacons.find(
        (beacon) => beacon.uid === selectedBeaconUid,
      ) ?? null,
    [beacons, selectedBeaconUid],
  );

  const selectedTelemetry = selectedBeaconUid
    ? telemetryByBeacon[selectedBeaconUid] ?? null
    : null;

  const isBeaconSelected = selectedBeacon !== null;

  const selectedNotificationEnabled = selectedBeacon
    ? notificationEnabledByBeacon[selectedBeacon.uid] !== false
    : true;

  const selectedBeaconMessages = selectedBeacon
    ? messagesByBeacon[selectedBeacon.uid] ?? []
    : [];

  // =========================================
  // RESET STUDIO WHEN LEAVING SELECTED VIEW
  // Restores the default panel layout when
  // the operator clears the selected Beacon.
  // =========================================

  useEffect(() => {
    if (selectedBeaconUid) return;

    setPanelACollapsed(false);
    setPanelBCollapsed(false);
    setPanelDrag(null);

    setMapHeight(DEFAULT_MAP_HEIGHT);
    setMissionWidth(DEFAULT_MISSION_WIDTH);
    setBeaconWidth(DEFAULT_BEACON_WIDTH);
  }, [selectedBeaconUid]);

  // =========================================
  // PANEL RESIZING
  // Handles pointer-based resizing of the map,
  // Message Operations, and Beacon/Telemetry panels.
  // =========================================

  // Records the starting position and size for a panel resize operation.
  const handlePanelDragStart = (
    panel: 'A' | 'B' | 'C',
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (!isBeaconSelected) return;

    event.preventDefault();
    event.stopPropagation();

    let startSize = 0;

    if (panel === 'A') startSize = mapHeight;
    if (panel === 'B') startSize = missionWidth;
    if (panel === 'C') startSize = beaconWidth;

    setPanelDrag({
      panel,
      startPosition:
        panel === 'A' ? event.clientY : event.clientX,
      startSize,
    });
  };

  // Tracks pointer movement while a panel is being resized.
  useEffect(() => {
    if (!panelDrag) return;

    const handlePointerMove = (event: PointerEvent) => {
      const dashboard = document.querySelector(
        '.dashboard',
      );

      if (!dashboard) return;

      const rect = dashboard.getBoundingClientRect();

      if (rect.width <= 0 || rect.height <= 0) return;

      // Panel A: adjusts the height of the map area.
      if (panelDrag.panel === 'A') {
        const difference =
          ((event.clientY - panelDrag.startPosition) /
            rect.height) *
          100;

        const nextMapHeight =
          panelDrag.startSize + difference;

        if (nextMapHeight >= COLLAPSE_A_THRESHOLD) {
          setPanelACollapsed(true);
          setPanelDrag(null);
          return;
        }

        setPanelACollapsed(false);

        setMapHeight(
          Math.min(
            MAX_MAP_HEIGHT,
            Math.max(MIN_MAP_HEIGHT, nextMapHeight),
          ),
        );
      }

      // Panel B: adjusts the width of Message Operations.
      // Beacon width is reduced when necessary so Telemetry
      // always retains its minimum available width.
      if (panelDrag.panel === 'B') {
        const difference =
          ((panelDrag.startPosition - event.clientX) /
            rect.width) *
          100;

        const nextMissionWidth =
          panelDrag.startSize + difference;

        if (nextMissionWidth <= COLLAPSE_B_THRESHOLD) {
          setPanelBCollapsed(true);
          setPanelDrag(null);
          return;
        }

        const clampedMissionWidth = Math.min(
          MAX_MISSION_WIDTH,
          Math.max(MIN_MISSION_WIDTH, nextMissionWidth),
        );

        const maximumBeaconWidth =
          100 -
          clampedMissionWidth -
          MIN_TELEMETRY_WIDTH;

        setPanelBCollapsed(false);
        setMissionWidth(clampedMissionWidth);

        setBeaconWidth((currentBeaconWidth) =>
          Math.min(
            currentBeaconWidth,
            maximumBeaconWidth,
          ),
        );
      }

      // Panel C: adjusts the width of the Beacon panel.
      // Prevents the Telemetry panel from becoming too narrow.
      if (panelDrag.panel === 'C') {
        const difference =
          ((event.clientX - panelDrag.startPosition) /
            rect.width) *
          100;

        const nextBeaconWidth =
          panelDrag.startSize + difference;

        const availableMaximum = Math.min(
          MAX_BEACON_WIDTH,
          100 - missionWidth - MIN_TELEMETRY_WIDTH,
        );

        setBeaconWidth(
          Math.min(
            availableMaximum,
            Math.max(MIN_BEACON_WIDTH, nextBeaconWidth),
          ),
        );
      }
    };

    // Ends the resize operation when the pointer is released or cancelled.
    const handlePointerUp = () => {
      setPanelDrag(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [panelDrag, missionWidth]);

  // =========================================
  // RESTORE COLLAPSED PANELS
  // Restores panels A and B to their default
  // dimensions when their restore controls are used.
  // =========================================

  const restorePanelA = () => {
    setMapHeight(DEFAULT_MAP_HEIGHT);
    setPanelACollapsed(false);
  };

  const restorePanelB = () => {
    setMissionWidth(DEFAULT_MISSION_WIDTH);
    setPanelBCollapsed(false);
  };

  // =========================================
  // BEACON SELECTION
  // Handles Beacon selection, clearing, and
  // synchronisation with active dashboard filters.
  // =========================================

  // Selects a Beacon and requests that the map focuses on it.
  const handleSelectBeacon = (uid: string) => {
    selectedBeaconUidRef.current = uid;

    setSelectedBeaconUid(uid);
    setFocusRequest((current) => current + 1);
  };

  // Clears the selected and hovered Beacon and restores map visibility.
  const handleClearSelection = () => {
    selectedBeaconUidRef.current = null;

    setSelectedBeaconUid(null);
    setHoveredBeaconUid(null);
    setHideOtherBeacons(false);
  };

  // Restore all Beacons when no Beacon is selected.
  useEffect(() => {
    if (!selectedBeaconUid) {
      setHideOtherBeacons(false);
    }
  }, [selectedBeaconUid]);

  // Clear a selection or hover state if its Beacon is excluded by the filters.
  useEffect(() => {
    if (
      selectedBeaconUid &&
      !filteredBeacons.some(
        (beacon) => beacon.uid === selectedBeaconUid,
      )
    ) {
      selectedBeaconUidRef.current = null;
      setSelectedBeaconUid(null);
    }

    if (
      hoveredBeaconUid &&
      !filteredBeacons.some(
        (beacon) => beacon.uid === hoveredBeaconUid,
      )
    ) {
      setHoveredBeaconUid(null);
    }
  }, [
    filteredBeacons,
    selectedBeaconUid,
    hoveredBeaconUid,
  ]);

  // =========================================
  // DASHBOARD RENDER
  // Renders the map, panels, notifications,
  // and interactive layout controls.
  // =========================================

  return (
    <div
      className={[
        'dashboard',
        isBeaconSelected ? 'dashboard--selected' : '',
        panelDrag ? 'dashboard--resizing' : '',
        panelACollapsed
          ? 'dashboard--panel-a-collapsed'
          : '',
        panelBCollapsed
          ? 'dashboard--panel-b-collapsed'
          : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={
        {
          '--studio-map-height': `${mapHeight}%`,
          '--studio-mission-width': `${missionWidth}%`,
          '--studio-beacon-width': `${beaconWidth}%`,
        } as CSSProperties
      }
    >
      {/* =========================================
          WORLD MAP
          Displays Beacon locations and selection.
      ========================================= */}

      <div className="dashboard__map">
        <WorldMap
          beacons={mapBeacons}
          selectedBeaconUid={selectedBeaconUid}
          hoveredBeaconUid={hoveredBeaconUid}
          focusRequest={focusRequest}
          onSelectBeacon={handleSelectBeacon}
          onHoverBeacon={setHoveredBeaconUid}
          onClearSelection={handleClearSelection}
          unseenCountsByBeacon={unseenCountsByBeacon}
        />
      </div>

      {/* =========================================
          BEACON PANEL
          Provides Beacon selection, filtering,
          and unseen notification information.
      ========================================= */}

      <BeaconPanel
        beacons={beacons}
        filteredBeacons={filteredBeacons}
        selectedBeaconUid={selectedBeaconUid}
        hoveredBeaconUid={hoveredBeaconUid}
        teamFilter={teamFilter}
        satelliteFilter={satelliteFilter}
        onTeamFilterChange={setTeamFilter}
        onSatelliteFilterChange={setSatelliteFilter}
        onSelectBeacon={handleSelectBeacon}
        onHoverBeacon={setHoveredBeaconUid}
        onClearSelection={handleClearSelection}
        hideOtherBeacons={hideOtherBeacons}
        onHideOtherBeaconsChange={setHideOtherBeacons}
        unseenCountsByBeacon={unseenCountsByBeacon}
        onMarkAllSeen={handleMarkAllMessagesSeen}
        loading={loading}
        error={error}
      />

      {/* =========================================
          TELEMETRY PANEL
          Displays telemetry for the selected Beacon.
      ========================================= */}

      {selectedBeacon && (
        <TelemetryPanel
          beacon={selectedBeacon}
          telemetry={selectedTelemetry}
        />
      )}

      {/* =========================================
          MESSAGE OPERATION PANEL
          Displays messages and allows operators
          to submit and monitor Beacon operations.
      ========================================= */}

      {selectedBeacon && (
        <MessageOperationPanel
          beacon={selectedBeacon}
          cachedMessages={selectedBeaconMessages}
          notificationEnabled={selectedNotificationEnabled}
          onNotificationEnabledChange={(enabled: boolean) =>
            handleNotificationEnabledChange(
              selectedBeacon.uid,
              enabled,
            )
          }
          openMessageRequest={openMessageRequest}
          unseenMessageIds={
            unseenMessageIds[selectedBeacon.uid] ?? []
          }
          onMessageSeen={handleMessageSeen}
        />
      )}

      {/* =========================================
          FLOATING NOTIFICATIONS
          Displays incoming message notifications.
      ========================================= */}

      <NotificationContainer
        notifications={notifications}
        onDismiss={handleDismissNotification}
        onClearAll={handleClearAllNotifications}
        onOpen={handleOpenNotification}
      />

      {/* =========================================
          PANEL A RESIZE HANDLE
          Resizes the map and lower dashboard panels.
      ========================================= */}

      {isBeaconSelected && !panelACollapsed && (
        <div
          className="dashboard__resize-handle dashboard__resize-handle--horizontal"
          role="separator"
          aria-label="Resize Beacon and Telemetry panel height"
          aria-orientation="horizontal"
          onPointerDown={(event) =>
            handlePanelDragStart('A', event)
          }
        >
          <span />
        </div>
      )}

      {/* =========================================
          PANEL C RESIZE HANDLE
          Resizes the Beacon and Telemetry panel widths.
      ========================================= */}

      {isBeaconSelected && !panelACollapsed && (
        <div
          className="dashboard__resize-handle dashboard__resize-handle--vertical dashboard__resize-handle--beacon"
          role="separator"
          aria-label="Resize Beacon and Telemetry panel widths"
          aria-orientation="vertical"
          onPointerDown={(event) =>
            handlePanelDragStart('C', event)
          }
        >
          <span />
        </div>
      )}

      {/* =========================================
          PANEL B RESIZE HANDLE
          Resizes the Message Operations panel width.
      ========================================= */}

      {isBeaconSelected && !panelBCollapsed && (
        <div
          className="dashboard__resize-handle dashboard__resize-handle--vertical dashboard__resize-handle--mission"
          role="separator"
          aria-label="Resize Message Operation panel"
          aria-orientation="vertical"
          onPointerDown={(event) =>
            handlePanelDragStart('B', event)
          }
        >
          <span />
        </div>
      )}

      {/* =========================================
          RESTORE PANEL A
          Restores the Beacon and Telemetry area.
      ========================================= */}

      {isBeaconSelected && panelACollapsed && (
        <button
          type="button"
          className="dashboard__restore dashboard__restore--a"
          onClick={restorePanelA}
        >
          <span aria-hidden="true">⌃</span>
          Show Beacon &amp; Telemetry
        </button>
      )}

      {/* =========================================
          RESTORE PANEL B
          Restores the Message Operations panel.
      ========================================= */}

      {isBeaconSelected && panelBCollapsed && (
        <button
          type="button"
          className="dashboard__restore dashboard__restore--b"
          onClick={restorePanelB}
        >
          <span aria-hidden="true">‹</span>
          Show Message Operations
        </button>
      )}
    </div>
  );
}

export default Dashboard;
