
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
import type { NotificationItem } from '../components/NotificationContainer';

import { useDashboardSettings } from '../Context/DashboardSettingsContext';

import {
  getBeaconLocations,
  getMessagesByBeacon,
  type Beacon,
  type BeaconTelemetry,
  type Message,
} from '../api/telemetry';

import './Dashboard.css';

const ALL_FILTER = 'all';
const UNASSIGNED_FILTER = '__unassigned__';

const TELEMETRY_WS_URL = 'ws://localhost:3001/ws/telemetry';
const MESSAGES_WS_URL = 'ws://localhost:3001/ws/messages';

const NOTIFICATION_STORAGE_KEY = 'ant61-notification-state-v1';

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

interface PersistedNotificationState {
  knownMessageIds: Record<string, string[]>;
  unseenMessageIds: Record<string, string[]>;
}

interface OpenMessageRequest {
  messageUid: string;
  requestId: number;
}

interface PanelDrag {
  panel: 'A' | 'B' | 'C';
  startPosition: number;
  startSize: number;
}

/**
 * Merge messages using their stable UID.
 *
 * Existing messages are retained, while newer incoming messages
 * are added or replace their existing version.
 */
function mergeCachedMessages(
  previousMessages: Message[],
  incomingMessages: Message[]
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
      Date.parse(b.created_at) - Date.parse(a.created_at)
  );
}

function loadNotificationState(): PersistedNotificationState {
  const defaultState: PersistedNotificationState = {
    knownMessageIds: {},
    unseenMessageIds: {},
  };

  try {
    const stored = localStorage.getItem(NOTIFICATION_STORAGE_KEY);

    if (!stored) return defaultState;

    const parsed = JSON.parse(stored) as Partial<
      PersistedNotificationState
    >;

    return {
      knownMessageIds: parsed.knownMessageIds ?? {},
      unseenMessageIds: parsed.unseenMessageIds ?? {},
    };
  } catch (error) {
    console.error('Unable to load notification state:', error);
    return defaultState;
  }
}

// =========================================
// STUDIO LAYOUT SETTINGS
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

function Dashboard() {
  // =========================================
  // DASHBOARD SETTINGS INTEGRATION
  // =========================================

  const { settings, saveSettings } = useDashboardSettings();

  const notificationEnabledByBeacon =
    settings.notifications.enabledByBeacon;

  /*
   * Keep the latest preferences available to WebSocket callbacks.
   * This avoids reconnecting the WebSocket when preferences change.
   */
  const notificationEnabledByBeaconRef = useRef(
    notificationEnabledByBeacon
  );

  useEffect(() => {
    notificationEnabledByBeaconRef.current =
      notificationEnabledByBeacon;
  }, [notificationEnabledByBeacon]);

  const [beacons, setBeacons] = useState<Beacon[]>([]);

  const [telemetryByBeacon, setTelemetryByBeacon] = useState<
    Record<string, BeaconTelemetry>
  >({});

  const [selectedBeaconUid, setSelectedBeaconUid] =
    useState<string | null>(null);

  const selectedBeaconUidRef = useRef<string | null>(null);

  useEffect(() => {
    selectedBeaconUidRef.current = selectedBeaconUid;
  }, [selectedBeaconUid]);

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
  // =========================================

  const [messagesByBeacon, setMessagesByBeacon] = useState<
    Record<string, Message[]>
  >({});

  // =========================================
  // NOTIFICATION STATE
  // =========================================

  const [initialNotificationState] = useState(
    loadNotificationState
  );

  const [knownMessageIds, setKnownMessageIds] = useState<
    Record<string, string[]>
  >(initialNotificationState.knownMessageIds);

  const [unseenMessageIds, setUnseenMessageIds] = useState<
    Record<string, string[]>
  >(initialNotificationState.unseenMessageIds);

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

  /*
   * Message history and seen/unseen state remain in their
   * existing storage. Notification preferences are now stored
   * separately through DashboardSettingsContext.
   */
  useEffect(() => {
    const stateToSave: PersistedNotificationState = {
      knownMessageIds,
      unseenMessageIds,
    };

    try {
      localStorage.setItem(
        NOTIFICATION_STORAGE_KEY,
        JSON.stringify(stateToSave)
      );
    } catch (error) {
      console.error('Unable to save notification state:', error);
    }
  }, [knownMessageIds, unseenMessageIds]);

  // =========================================
  // STUDIO PANEL STATE
  // =========================================

  const [mapHeight, setMapHeight] = useState(
    DEFAULT_MAP_HEIGHT
  );

  const [missionWidth, setMissionWidth] = useState(
    DEFAULT_MISSION_WIDTH
  );

  const [beaconWidth, setBeaconWidth] = useState(
    DEFAULT_BEACON_WIDTH
  );

  const [panelACollapsed, setPanelACollapsed] =
    useState(false);

  const [panelBCollapsed, setPanelBCollapsed] =
    useState(false);

  const [panelDrag, setPanelDrag] =
    useState<PanelDrag | null>(null);

  // =========================================
  // FETCH INITIAL BEACON LOCATIONS
  // =========================================

  useEffect(() => {
    async function fetchBeacons() {
      try {
        const data = await getBeaconLocations();

        setBeacons(data);
        setError(null);
      } catch (err) {
        console.error('Error fetching Beacon locations:', err);

        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load Beacon locations.'
        );
      } finally {
        setLoading(false);
      }
    }

    fetchBeacons();
  }, []);

  // =========================================
  // LIVE TELEMETRY SUBSCRIPTIONS
  // =========================================

  const beaconUidKey = beacons
    .map((beacon) => beacon.uid)
    .join(',');

  useEffect(() => {
    if (!beaconUidKey) return;

    const beaconUids = beaconUidKey.split(',');
    const sockets: WebSocket[] = [];

    beaconUids.forEach((beaconUid) => {
      const socket = new WebSocket(TELEMETRY_WS_URL);

      sockets.push(socket);

      socket.addEventListener('open', () => {
        console.log(
          `Connecting to live telemetry for Beacon: ${beaconUid}`
        );

        socket.send(
          JSON.stringify({
            type: 'subscribe',
            beaconUid,
          })
        );
      });

      socket.addEventListener('message', (event) => {
        try {
          const response = JSON.parse(
            String(event.data)
          ) as TelemetrySocketMessage;

          if (response.type === 'subscribed') {
            console.log(
              `Live telemetry subscription active: ${beaconUid}`
            );
            return;
          }

          if (response.type === 'error') {
            console.error(
              `Telemetry error for Beacon ${beaconUid}:`,
              response.message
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

          if (
            typeof latitude !== 'number' ||
            !Number.isFinite(latitude) ||
            typeof longitude !== 'number' ||
            !Number.isFinite(longitude)
          ) {
            return;
          }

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
            })
          );
        } catch (err) {
          console.error(
            'Unable to process telemetry message:',
            err
          );
        }
      });

      socket.addEventListener('error', (event) => {
        console.error(
          `WebSocket error for Beacon ${beaconUid}:`,
          event
        );
      });
    });

    return () => {
      sockets.forEach((socket) => socket.close());
    };
  }, [beaconUidKey]);

  // =========================================
  // LIVE MESSAGE NOTIFICATIONS AND MESSAGE CACHE
  // =========================================

  useEffect(() => {
    if (beacons.length === 0) return;

    let cancelled = false;
    let messageSocket: WebSocket | null = null;

    async function initialiseMessageSubscriptions() {
      const successfullyInitialised: Beacon[] = [];

      /*
       * Load the REST baseline before opening the WebSocket.
       * This prevents existing messages from generating
       * false notifications during subscription replay.
       */
      for (const beacon of beacons) {
        try {
          const existingMessages = await getMessagesByBeacon(
            beacon.uid
          );

          if (cancelled) return;

          setMessagesByBeacon((current) => ({
            ...current,
            [beacon.uid]: mergeCachedMessages(
              current[beacon.uid] ?? [],
              existingMessages
            ),
          }));

          const existingIds = existingMessages
            .filter(
              (message) => message.direction === 'downstream'
            )
            .map((message) => message.uid);

          const currentKnown =
            knownMessageIdsRef.current[beacon.uid] ?? [];

          const mergedKnown = Array.from(
            new Set([...currentKnown, ...existingIds])
          );

          knownMessageIdsRef.current = {
            ...knownMessageIdsRef.current,
            [beacon.uid]: mergedKnown,
          };

          setKnownMessageIds((current) => ({
            ...current,
            [beacon.uid]: mergedKnown,
          }));

          successfullyInitialised.push(beacon);
        } catch (err) {
          console.error(
            `Unable to load existing messages for Beacon ${beacon.alias}:`,
            err
          );
        }
      }

      if (cancelled || successfullyInitialised.length === 0) {
        return;
      }

      messageSocket = new WebSocket(MESSAGES_WS_URL);

      messageSocket.addEventListener('open', () => {
        if (cancelled || !messageSocket) return;

        console.log('Connected to live Beacon messages.');

        successfullyInitialised.forEach((beacon) => {
          messageSocket?.send(
            JSON.stringify({
              type: 'subscribe',
              beaconAlias: beacon.alias,
            })
          );
        });
      });

      messageSocket.addEventListener('message', (event) => {
        try {
          const response = JSON.parse(
            String(event.data)
          ) as MessagesSocketMessage;

          if (response.type === 'subscribed') {
            console.log(
              `Message subscription active: ${response.beaconAlias}`
            );
            return;
          }

          if (response.type === 'error') {
            console.error(
              'Message subscription error:',
              response.message
            );
            return;
          }

          if (response.type !== 'messages') return;

          const beacon = successfullyInitialised.find(
            (item) => item.alias === response.beaconAlias
          );

          if (!beacon) return;

          const incomingMessages = response.data ?? [];

          /*
           * Cache every message, including messages that are
           * not downstream. Message Operations can therefore
           * use the cache whenever it mounts.
           */
          const beaconMessages = incomingMessages.filter(
            (message) => message.beacon_uid === beacon.uid
          );

          if (beaconMessages.length > 0) {
            setMessagesByBeacon((current) => ({
              ...current,
              [beacon.uid]: mergeCachedMessages(
                current[beacon.uid] ?? [],
                beaconMessages
              ),
            }));
          }

          /*
           * Notification tracking is limited to new
           * downstream messages.
           */
          incomingMessages.forEach((message) => {
            if (message.direction !== 'downstream') return;

            if (message.beacon_uid !== beacon.uid) return;

            const messageUid = message.uid;

            const currentKnown =
              knownMessageIdsRef.current[beacon.uid] ?? [];

            if (currentKnown.includes(messageUid)) return;

            const updatedKnown = [
              ...currentKnown,
              messageUid,
            ];

            knownMessageIdsRef.current = {
              ...knownMessageIdsRef.current,
              [beacon.uid]: updatedKnown,
            };

            setKnownMessageIds((current) => ({
              ...current,
              [beacon.uid]: updatedKnown,
            }));

            /*
             * Track unseen state independently of whether
             * a floating notification is displayed.
             */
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

            /*
             * Don't interrupt the operator if they are
             * already viewing this Beacon.
             */
            if (
              selectedBeaconUidRef.current === beacon.uid
            ) {
              return;
            }

            /*
             * Read the latest shared notification preference.
             * Preferences default to enabled.
             */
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
                  (item) => item.messageUid === messageUid
                )
              ) {
                return current;
              }

              // Newest notification appears at the top.
              return [notification, ...current];
            });
          });
        } catch (err) {
          console.error(
            'Unable to process incoming message notification:',
            err
          );
        }
      });

      messageSocket.addEventListener('error', (event) => {
        console.error('Messages WebSocket error:', event);
      });

      messageSocket.addEventListener('close', () => {
        console.log('Messages WebSocket disconnected.');
      });
    }

    initialiseMessageSubscriptions();

    return () => {
      cancelled = true;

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
  // =========================================

  const handleDismissNotification = (
    messageUid: string
  ) => {
    // Dismissing a card does not mark its message as seen.
    setNotifications((current) =>
      current.filter(
        (notification) =>
          notification.messageUid !== messageUid
      )
    );
  };

  const handleClearAllNotifications = () => {
    // Clear floating cards only. Unseen messages remain unseen.
    setNotifications([]);
  };

  const handleNotificationEnabledChange = (
    beaconUid: string,
    enabled: boolean
  ) => {
    /*
     * Save the preference through the shared settings context.
     * This makes the preference available on both Dashboard
     * and Settings, and persists it in one place.
     */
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

    if (!enabled) {
      const beaconNotifications = notifications
        .filter(
          (notification) =>
            notification.beaconUid === beaconUid
        )
        .map((notification) => notification.messageUid);

      setNotifications((current) =>
        current.filter(
          (notification) =>
            notification.beaconUid !== beaconUid
        )
      );

      console.log(
        `Notifications disabled for Beacon ${beaconUid}.`,
        beaconNotifications.length
      );
    }
  };

  const handleMarkAllMessagesSeen = () => {
    // Mark every currently unseen incoming message across all Beacons as seen.
    setUnseenMessageIds({});

    // Remove floating cards for messages that have just been marked as seen.
    setNotifications([]);
  };

  const handleMessageSeen = (
    beaconUid: string,
    messageUid: string
  ) => {
    setUnseenMessageIds((current) => {
      const currentUnseen = current[beaconUid] ?? [];

      return {
        ...current,
        [beaconUid]: currentUnseen.filter(
          (uid) => uid !== messageUid
        ),
      };
    });

    // Also remove its floating card if it is still displayed.
    setNotifications((current) =>
      current.filter(
        (notification) =>
          notification.messageUid !== messageUid
      )
    );
  };

  const handleOpenNotification = (
    notification: NotificationItem
  ) => {
    /*
     * Clear filters so the target Beacon cannot be hidden
     * by the current team or satellite selection.
     */
    setTeamFilter(ALL_FILTER);
    setSatelliteFilter(ALL_FILTER);
    setHideOtherBeacons(false);

    // Select the Beacon and focus it on the map.
    setSelectedBeaconUid(notification.beaconUid);
    setFocusRequest((current) => current + 1);

    // Ask Message Operations to open the exact message.
    openMessageRequestCounter.current += 1;

    setOpenMessageRequest({
      messageUid: notification.messageUid,
      requestId: openMessageRequestCounter.current,
    });

    // Remove the floating card, but don't mark it seen here.
    handleDismissNotification(notification.messageUid);
  };

  // =========================================
  // UNSEEN MESSAGE COUNTS
  // =========================================

  const unseenCountsByBeacon = useMemo(() => {
    const counts: Record<string, number> = {};

    Object.entries(unseenMessageIds).forEach(
      ([beaconUid, messageIds]) => {
        counts[beaconUid] = messageIds.length;
      }
    );

    return counts;
  }, [unseenMessageIds]);

  // =========================================
  // BEACON FILTERING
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

  const mapBeacons = useMemo(() => {
    if (!hideOtherBeacons || !selectedBeaconUid) {
      return filteredBeacons;
    }

    return filteredBeacons.filter(
      (beacon) => beacon.uid === selectedBeaconUid
    );
  }, [
    filteredBeacons,
    hideOtherBeacons,
    selectedBeaconUid,
  ]);

  // =========================================
  // SELECTED BEACON DATA
  // =========================================

  const selectedBeacon = useMemo(
    () =>
      beacons.find(
        (beacon) => beacon.uid === selectedBeaconUid
      ) ?? null,
    [beacons, selectedBeaconUid]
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
  // =========================================

  const handlePanelDragStart = (
    panel: 'A' | 'B' | 'C',
    event: ReactPointerEvent<HTMLDivElement>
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

  useEffect(() => {
    if (!panelDrag) return;

    const handlePointerMove = (event: PointerEvent) => {
      const dashboard = document.querySelector(
        '.dashboard'
      );

      if (!dashboard) return;

      const rect = dashboard.getBoundingClientRect();

      if (rect.width <= 0 || rect.height <= 0) return;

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
            Math.max(MIN_MAP_HEIGHT, nextMapHeight)
          )
        );
      }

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

        setPanelBCollapsed(false);

        setMissionWidth(
          Math.min(
            MAX_MISSION_WIDTH,
            Math.max(MIN_MISSION_WIDTH, nextMissionWidth)
          )
        );
      }

      if (panelDrag.panel === 'C') {
        const difference =
          ((event.clientX - panelDrag.startPosition) /
            rect.width) *
          100;

        const nextBeaconWidth =
          panelDrag.startSize + difference;

        const availableMaximum = Math.min(
          MAX_BEACON_WIDTH,
          100 - missionWidth - MIN_TELEMETRY_WIDTH
        );

        setBeaconWidth(
          Math.min(
            availableMaximum,
            Math.max(MIN_BEACON_WIDTH, nextBeaconWidth)
          )
        );
      }
    };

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
  // =========================================

  const handleSelectBeacon = (uid: string) => {
    setSelectedBeaconUid(uid);
    setFocusRequest((current) => current + 1);
  };

  const handleClearSelection = () => {
    setSelectedBeaconUid(null);
    setHoveredBeaconUid(null);
    setHideOtherBeacons(false);
  };

  useEffect(() => {
    if (!selectedBeaconUid) {
      setHideOtherBeacons(false);
    }
  }, [selectedBeaconUid]);

  useEffect(() => {
    if (
      selectedBeaconUid &&
      !filteredBeacons.some(
        (beacon) => beacon.uid === selectedBeaconUid
      )
    ) {
      setSelectedBeaconUid(null);
    }

    if (
      hoveredBeaconUid &&
      !filteredBeacons.some(
        (beacon) => beacon.uid === hoveredBeaconUid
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
      {/* MAP */}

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

      {/* BEACON SELECTION PANEL */}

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

      {/* TELEMETRY PANEL */}

      {selectedBeacon && (
        <TelemetryPanel
          beacon={selectedBeacon}
          telemetry={selectedTelemetry}
        />
      )}

      {/* MESSAGE OPERATION PANEL */}

      {selectedBeacon && (
        <MessageOperationPanel
          beacon={selectedBeacon}
          cachedMessages={selectedBeaconMessages}
          notificationEnabled={selectedNotificationEnabled}
          onNotificationEnabledChange={(enabled: boolean) =>
            handleNotificationEnabledChange(
              selectedBeacon.uid,
              enabled
            )
          }
          openMessageRequest={openMessageRequest}
          unseenMessageIds={
            unseenMessageIds[selectedBeacon.uid] ?? []
          }
          onMessageSeen={handleMessageSeen}
        />
      )}

      {/* FLOATING NOTIFICATIONS */}

      <NotificationContainer
        notifications={notifications}
        onDismiss={handleDismissNotification}
        onClearAll={handleClearAllNotifications}
        onOpen={handleOpenNotification}
      />

      {/* PANEL A: TOP EDGE RESIZE HANDLE */}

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

      {/* PANEL C: BEACON / TELEMETRY DIVIDER */}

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

      {/* PANEL B: MESSAGE OPERATION DIVIDER */}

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

      {/* RESTORE PANEL A */}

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

      {/* RESTORE PANEL B */}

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
