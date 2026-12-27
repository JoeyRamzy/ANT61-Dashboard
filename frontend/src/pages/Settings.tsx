
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';

import SatelliteAltIcon from '@mui/icons-material/SatelliteAlt';
import TextFieldsIcon from '@mui/icons-material/TextFields';
import SettingsAccessibilityIcon from '@mui/icons-material/SettingsAccessibility';
import MapIcon from '@mui/icons-material/Map';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SaveIcon from '@mui/icons-material/Save';
import GroupsIcon from '@mui/icons-material/Groups';
import RocketLaunchIcon from '@mui/icons-material/RocketLaunch';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';

import {
  useDashboardSettings,
  DEFAULT_DASHBOARD_SETTINGS,
  type DashboardSettings,
  type TextSize,
  type InterfaceScale,
  type TelemetrySize,
  type SatelliteIconSize,
  type NotificationPosition,
  type NotificationSettings,
  type VisualSettings,
  type AccessibilitySettings,
  type MapSettings,
  cloneDashboardSettings,
} from '../Context/DashboardSettingsContext';

import './Settings.css';

/* =========================================
   TYPES
========================================= */

interface SettingsProps {
  notificationEnabledByBeacon?: Record<string, boolean>;
  onSaveNotificationSettings?: (
    enabledByBeacon: Record<string, boolean>
  ) => void;
}

interface BeaconOption {
  uid: string;
  alias: string | null;
  status?: string | null;
  team_uid: string | null;
  satellite_uid: string | null;
}

interface SatelliteGroup {
  satelliteUid: string | null;
  beacons: BeaconOption[];
}

interface TeamGroup {
  teamUid: string | null;
  satellites: Record<string, SatelliteGroup>;
}

type SectionKey = keyof DashboardSettings;

const API_BASE_URL = 'http://localhost:3001/api';

const ALL_FILTER = 'all';
const UNASSIGNED_FILTER = '__unassigned__';

const SECTIONS: {
  id: SectionKey;
  label: string;
  number: string;
}[] = [
  { id: 'visual', label: 'VISUAL', number: '01' },
  { id: 'accessibility', label: 'ACCESS', number: '02' },
  { id: 'map', label: 'MAP', number: '03' },
  { id: 'notifications', label: 'NOTIF', number: '04' },
];

const satelliteScale: Record<SatelliteIconSize, number> = {
  small: 18,
  medium: 24,
  large: 32,
};

/* =========================================
   HELPERS
========================================= */

function shortenId(uid: string): string {
  return uid.slice(0, 8);
}

function cloneSettings(
  settings: DashboardSettings
): DashboardSettings {
  return cloneDashboardSettings(settings);
}

/**
 * Fetch full Beacon records.
 *
 * Team and Satellite information comes from /api/beacons,
 * not from the Beacon location endpoint.
 */
async function fetchBeacons(): Promise<BeaconOption[]> {
  const response = await fetch(`${API_BASE_URL}/beacons`);

  if (!response.ok) {
    throw new Error(`Beacon request failed: ${response.status}`);
  }

  const result = await response.json();

  const records = Array.isArray(result)
    ? result
    : Array.isArray(result?.beacons)
      ? result.beacons
      : Array.isArray(result?.data)
        ? result.data
        : [];

  return records
    .filter(
      (beacon: Partial<BeaconOption>) =>
        typeof beacon.uid === 'string' && beacon.uid.length > 0
    )
    .map((beacon: Partial<BeaconOption>) => ({
      uid: beacon.uid!,
      alias: beacon.alias ?? null,
      status: beacon.status ?? null,
      team_uid: beacon.team_uid ?? null,
      satellite_uid: beacon.satellite_uid ?? null,
    }));
}

/* =========================================
   SECTION ACTIONS
========================================= */

function SectionActions({
  saved,
  onSave,
  onReset,
}: {
  saved: boolean;
  onSave: () => void;
  onReset: () => void;
}) {
  return (
    <div className="settings-section-actions">
      <span className="settings-saved-label" aria-live="polite">
        {saved ? 'CHANGES SAVED' : ''}
      </span>

      <div className="settings-section-action-buttons">
        <button
          type="button"
          className="settings-button settings-button-secondary"
          onClick={onReset}
        >
          <RestartAltIcon />
          Restore Defaults
        </button>

        <button
          type="button"
          className="settings-button settings-button-primary"
          onClick={onSave}
        >
          <SaveIcon />
          Save
        </button>
      </div>
    </div>
  );
}

/* =========================================
   SETTINGS COMPONENT
========================================= */

function Settings({
  notificationEnabledByBeacon,
  onSaveNotificationSettings,
}: SettingsProps) {
  /*
   * The context is the source of truth for saved settings.
   *
   * `settings` contains the user's current editable draft.
   * `savedSettings` contains the last successfully saved version.
   */
  const {
    settings: contextSettings,
    saveSettings: saveContextSettings,
  } = useDashboardSettings();

  const [settings, setSettings] = useState<DashboardSettings>(
    () => cloneSettings(contextSettings)
  );

  const [savedSettings, setSavedSettings] =
    useState<DashboardSettings>(
      () => cloneSettings(contextSettings)
    );

  const [beacons, setBeacons] = useState<BeaconOption[]>([]);
  const [beaconLoading, setBeaconLoading] = useState(true);
  const [beaconError, setBeaconError] = useState('');

  const [savedSections, setSavedSections] = useState<
    Record<SectionKey, boolean>
  >({
    visual: false,
    accessibility: false,
    map: false,
    notifications: false,
  });

  const [globalSaved, setGlobalSaved] = useState(false);

  const [scrollProgress, setScrollProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  // Notification hierarchy state.
  const [teamFilter, setTeamFilter] = useState(ALL_FILTER);
  const [satelliteFilter, setSatelliteFilter] = useState(ALL_FILTER);

  const [collapsedTeams, setCollapsedTeams] = useState<
    Record<string, boolean>
  >({});

  const [collapsedSatellites, setCollapsedSatellites] = useState<
    Record<string, boolean>
  >({});

  const scrollRailRef = useRef<HTMLDivElement | null>(null);

  const sectionRefs = useRef<Record<SectionKey, HTMLElement | null>>({
    visual: null,
    accessibility: null,
    map: null,
    notifications: null,
  });

  /* =========================================
     LOAD FULL BEACON RECORDS
  ========================================= */

  useEffect(() => {
    let active = true;

    async function loadBeacons() {
      try {
        setBeaconLoading(true);
        setBeaconError('');

        const records = await fetchBeacons();

        if (!active) return;

        const uniqueBeacons = Array.from(
          new Map(
            records.map((beacon) => [beacon.uid, beacon])
          ).values()
        );

        setBeacons(uniqueBeacons);

        /*
         * Add default notification preferences for newly discovered
         * Beacons without overwriting previously saved preferences.
         */
        setSettings((current) => {
          const next = cloneSettings(current);

          uniqueBeacons.forEach((beacon) => {
            if (
              next.notifications.enabledByBeacon[beacon.uid] === undefined
            ) {
              next.notifications.enabledByBeacon[beacon.uid] =
                notificationEnabledByBeacon?.[beacon.uid] ?? true;
            }
          });

          return next;
        });

        setSavedSettings((current) => {
          const next = cloneSettings(current);

          uniqueBeacons.forEach((beacon) => {
            if (
              next.notifications.enabledByBeacon[beacon.uid] === undefined
            ) {
              next.notifications.enabledByBeacon[beacon.uid] =
                notificationEnabledByBeacon?.[beacon.uid] ?? true;
            }
          });

          return next;
        });
      } catch (error) {
        console.error('Could not load Beacons:', error);

        if (active) {
          setBeaconError(
            'Unable to load Beacons. Check your connection and try again.'
          );
        }
      } finally {
        if (active) {
          setBeaconLoading(false);
        }
      }
    }

    loadBeacons();

    return () => {
      active = false;
    };
  }, [notificationEnabledByBeacon]);

  /* =========================================
     BEACON HIERARCHY AND FILTERS
  ========================================= */

  const teamIds = useMemo(
    () =>
      Array.from(
        new Set(
          beacons
            .map((beacon) => beacon.team_uid)
            .filter((uid): uid is string => uid !== null)
        )
      ),
    [beacons]
  );

  const satelliteIds = useMemo(
    () =>
      Array.from(
        new Set(
          beacons
            .map((beacon) => beacon.satellite_uid)
            .filter((uid): uid is string => uid !== null)
        )
      ),
    [beacons]
  );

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

  const groupedBeacons = useMemo(() => {
    const groups: Record<string, TeamGroup> = {};

    filteredBeacons.forEach((beacon) => {
      const teamKey = beacon.team_uid ?? UNASSIGNED_FILTER;
      const satelliteKey =
        beacon.satellite_uid ?? UNASSIGNED_FILTER;

      if (!groups[teamKey]) {
        groups[teamKey] = {
          teamUid: beacon.team_uid,
          satellites: {},
        };
      }

      if (!groups[teamKey].satellites[satelliteKey]) {
        groups[teamKey].satellites[satelliteKey] = {
          satelliteUid: beacon.satellite_uid,
          beacons: [],
        };
      }

      groups[teamKey].satellites[satelliteKey].beacons.push(beacon);
    });

    return Object.entries(groups);
  }, [filteredBeacons]);

  /* =========================================
     NOTIFICATION SELECTION HELPERS
  ========================================= */

  const enabledCount = beacons.filter(
    (beacon) =>
      settings.notifications.enabledByBeacon[beacon.uid] ?? true
  ).length;

  const allBeaconsSelected =
    beacons.length > 0 && enabledCount === beacons.length;

  const noBeaconsSelected = enabledCount === 0;

  function isGroupFullySelected(groupBeacons: BeaconOption[]) {
    return (
      groupBeacons.length > 0 &&
      groupBeacons.every(
        (beacon) =>
          settings.notifications.enabledByBeacon[beacon.uid] ?? true
      )
    );
  }

  function isGroupPartiallySelected(groupBeacons: BeaconOption[]) {
    const selectedCount = groupBeacons.filter(
      (beacon) =>
        settings.notifications.enabledByBeacon[beacon.uid] ?? true
    ).length;

    return selectedCount > 0 && selectedCount < groupBeacons.length;
  }

  function setBeaconGroupSelection(
    groupBeacons: BeaconOption[],
    enabled: boolean
  ) {
    setSettings((current) => {
      const next = cloneSettings(current);

      groupBeacons.forEach((beacon) => {
        next.notifications.enabledByBeacon[beacon.uid] = enabled;
      });

      return next;
    });

    markUnsaved('notifications');
  }

  function selectAllBeacons() {
    setBeaconGroupSelection(beacons, true);
  }

  function deselectAllBeacons() {
    setBeaconGroupSelection(beacons, false);
  }

  function toggleTeamSelection(groupBeacons: BeaconOption[]) {
    setBeaconGroupSelection(
      groupBeacons,
      !isGroupFullySelected(groupBeacons)
    );
  }

  function toggleSatelliteSelection(groupBeacons: BeaconOption[]) {
    setBeaconGroupSelection(
      groupBeacons,
      !isGroupFullySelected(groupBeacons)
    );
  }

  function updateBeaconNotification(uid: string, enabled: boolean) {
    setSettings((current) => ({
      ...current,
      notifications: {
        ...current.notifications,
        enabledByBeacon: {
          ...current.notifications.enabledByBeacon,
          [uid]: enabled,
        },
      },
    }));

    markUnsaved('notifications');
  }

  function toggleTeam(teamKey: string) {
    setCollapsedTeams((previous) => ({
      ...previous,
      [teamKey]: !previous[teamKey],
    }));
  }

  function toggleSatellite(satelliteKey: string) {
    setCollapsedSatellites((previous) => ({
      ...previous,
      [satelliteKey]: !previous[satelliteKey],
    }));
  }

  /* =========================================
     SCROLL PROGRESS RAIL
  ========================================= */

  const updateScrollProgress = useCallback(() => {
    const documentElement = document.documentElement;

    const scrollableHeight =
      documentElement.scrollHeight - window.innerHeight;

    const progress =
      scrollableHeight > 0
        ? (window.scrollY / scrollableHeight) * 100
        : 0;

    setScrollProgress(Math.min(100, Math.max(0, progress)));
  }, []);

  useEffect(() => {
    window.addEventListener('scroll', updateScrollProgress, {
      passive: true,
    });

    window.addEventListener('resize', updateScrollProgress);

    updateScrollProgress();

    return () => {
      window.removeEventListener('scroll', updateScrollProgress);
      window.removeEventListener('resize', updateScrollProgress);
    };
  }, [updateScrollProgress]);

  const scrollToPosition = useCallback(
    (clientY: number) => {
      const rail = scrollRailRef.current;
      if (!rail) return;

      const rect = rail.getBoundingClientRect();

      const relativeY = Math.max(
        0,
        Math.min(clientY - rect.top, rect.height)
      );

      const progress = rect.height > 0 ? relativeY / rect.height : 0;

      const scrollableHeight =
        document.documentElement.scrollHeight - window.innerHeight;

      window.scrollTo({
        top: progress * scrollableHeight,
        behavior: 'auto',
      });
    },
    []
  );

  function handleRailPointerDown(
    event: ReactPointerEvent<HTMLDivElement>
  ) {
    if (event.button !== 0) return;

    setIsDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
    scrollToPosition(event.clientY);
  }

  function handleRailPointerMove(
    event: ReactPointerEvent<HTMLDivElement>
  ) {
    if (!isDragging) return;

    scrollToPosition(event.clientY);
  }

  function handleRailPointerUp(
    event: ReactPointerEvent<HTMLDivElement>
  ) {
    setIsDragging(false);

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function scrollToSection(section: SectionKey) {
    sectionRefs.current[section]?.scrollIntoView({
      behavior: settings.accessibility.reducedMotion
        ? 'auto'
        : 'smooth',
      block: 'start',
    });
  }

  const activeSectionIndex = (() => {
    const thresholds = SECTIONS.map(
      (_, index) => (index / (SECTIONS.length - 1)) * 100
    );

    let activeIndex = 0;

    thresholds.forEach((threshold, index) => {
      if (scrollProgress >= threshold - 1) {
        activeIndex = index;
      }
    });

    return activeIndex;
  })();

  /* =========================================
     SETTINGS UPDATES
  ========================================= */

  function markUnsaved(section: SectionKey) {
    setSavedSections((current) => ({
      ...current,
      [section]: false,
    }));

    setGlobalSaved(false);
  }

  function updateVisual<K extends keyof VisualSettings>(
    key: K,
    value: VisualSettings[K]
  ) {
    setSettings((current) => ({
      ...current,
      visual: {
        ...current.visual,
        [key]: value,
      },
    }));

    markUnsaved('visual');
  }

  function updateAccessibility<
    K extends keyof AccessibilitySettings
  >(
    key: K,
    value: AccessibilitySettings[K]
  ) {
    setSettings((current) => ({
      ...current,
      accessibility: {
        ...current.accessibility,
        [key]: value,
      },
    }));

    markUnsaved('accessibility');
  }

  function updateMap<K extends keyof MapSettings>(
    key: K,
    value: MapSettings[K]
  ) {
    setSettings((current) => ({
      ...current,
      map: {
        ...current.map,
        [key]: value,
      },
    }));

    markUnsaved('map');
  }

  function updateNotifications<
    K extends keyof NotificationSettings
  >(
    key: K,
    value: NotificationSettings[K]
  ) {
    setSettings((current) => ({
      ...current,
      notifications: {
        ...current.notifications,
        [key]: value,
      },
    }));

    markUnsaved('notifications');
  }

  /* =========================================
     SAVE / RESTORE DEFAULTS
  ========================================= */

  /**
   * Save a complete settings object through the shared context.
   *
   * The context handles persistence and global CSS application.
   */
  function persistSettings(next: DashboardSettings): boolean {
    return saveContextSettings(next);
  }

  function saveSection(section: SectionKey) {
    const next = cloneSettings({
      ...savedSettings,
      [section]: settings[section],
    });

    if (!persistSettings(next)) return;

    setSavedSettings(next);

    if (section === 'notifications') {
      onSaveNotificationSettings?.({
        ...next.notifications.enabledByBeacon,
      });
    }

    setSavedSections((current) => ({
      ...current,
      [section]: true,
    }));

    setGlobalSaved(false);
  }

  /**
   * Restore one section to its original default values.
   *
   * This does not save automatically.
   */
  function resetSection(section: SectionKey) {
    const defaults = cloneSettings(DEFAULT_DASHBOARD_SETTINGS);

    if (section === 'notifications') {
      beacons.forEach((beacon) => {
        defaults.notifications.enabledByBeacon[beacon.uid] = true;
      });
    }

    setSettings((current) => ({
      ...current,
      [section]: defaults[section],
    }));

    setSavedSections((current) => ({
      ...current,
      [section]: false,
    }));

    setGlobalSaved(false);
  }

  function saveAll() {
    const next = cloneSettings(settings);

    if (!persistSettings(next)) return;

    setSavedSettings(next);

    onSaveNotificationSettings?.({
      ...next.notifications.enabledByBeacon,
    });

    setSavedSections({
      visual: true,
      accessibility: true,
      map: true,
      notifications: true,
    });

    setGlobalSaved(true);
  }

  /**
   * Restore every section to its original default values.
   *
   * This does not save automatically.
   */
  function resetAll() {
    const defaults = cloneSettings(DEFAULT_DASHBOARD_SETTINGS);

    beacons.forEach((beacon) => {
      defaults.notifications.enabledByBeacon[beacon.uid] = true;
    });

    setSettings(defaults);

    setSavedSections({
      visual: false,
      accessibility: false,
      map: false,
      notifications: false,
    });

    setGlobalSaved(false);
  }

  /* =========================================
     RENDER
  ========================================= */

  return (
    <div className="settings-shell">
      {/* FIXED SCROLL NAVIGATION */}
      <aside className="settings-scroll-rail">
        <div
          ref={scrollRailRef}
          className={`settings-scroll-track ${
            isDragging ? 'is-dragging' : ''
          }`}
          onPointerDown={handleRailPointerDown}
          onPointerMove={handleRailPointerMove}
          onPointerUp={handleRailPointerUp}
          onPointerCancel={handleRailPointerUp}
          aria-label="Page scroll navigation"
        >
          <div className="settings-scroll-track-line" />

          <div
            className="settings-scroll-track-progress"
            style={{ height: `${scrollProgress}%` }}
          />

          {SECTIONS.map((section, index) => {
            const threshold =
              (index / (SECTIONS.length - 1)) * 100;

            const filled = scrollProgress >= threshold - 1;
            const active = activeSectionIndex === index;

            return (
              <button
                type="button"
                key={section.id}
                className={`settings-scroll-node ${
                  filled ? 'is-filled' : ''
                } ${active ? 'is-active' : ''}`}
                style={{ top: `${threshold}%` }}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  scrollToSection(section.id);
                }}
                aria-label={`Scroll to ${section.label.toLowerCase()} configuration`}
              >
                <span className="settings-scroll-dot" />

                <span className="settings-scroll-label">
                  <span className="settings-scroll-number">
                    {section.number}
                  </span>
                  {section.label}
                </span>
              </button>
            );
          })}
        </div>

        <span className="settings-scroll-hint">SCROLL</span>
      </aside>

      <main className="settings-page">
        {/* PAGE HEADER */}
        <header className="settings-header">
          <div className="settings-header-rule">
            <span />
            <span>ANT61 // MISSION CONTROL</span>
            <span />
          </div>

          <p className="settings-eyebrow">
            SYSTEM CONFIGURATION
          </p>

          <h1>SETTINGS</h1>

          <p className="settings-header-description">
            Configure your Mission Control interface and system behaviour.
          </p>
        </header>

        {/* =====================================
            01 — VISUAL CONFIGURATION
        ===================================== */}
        <section
          className="settings-section"
          id="settings-visual"
          ref={(element) => {
            sectionRefs.current.visual = element;
          }}
        >
          <div className="settings-section-heading">
            <div className="settings-section-number">01</div>

            <div className="settings-section-title-copy">
              <div className="settings-section-kicker">
                <TextFieldsIcon />
                VISUAL CONFIGURATION
              </div>

              <h2>Interface &amp; Display</h2>

              <p>
                Adjust the scale and readability of the Mission Control
                interface.
              </p>
            </div>
          </div>

          <div className="settings-card">
            <div className="settings-row">
              <div className="settings-row-copy">
                <h3>Text Size</h3>
                <p>
                  Change the text size across the dashboard, including
                  navigation, panels and telemetry labels.
                </p>
              </div>

              <div className="settings-row-control">
                <div className="settings-options">
                  {(
                    ['small', 'default', 'large'] as TextSize[]
                  ).map((size) => (
                    <button
                      type="button"
                      key={size}
                      className={`settings-option ${
                        settings.visual.textSize === size
                          ? 'active'
                          : ''
                      }`}
                      aria-pressed={
                        settings.visual.textSize === size
                      }
                      onClick={() => updateVisual('textSize', size)}
                    >
                      {size === 'default'
                        ? 'Default'
                        : size.charAt(0).toUpperCase() +
                          size.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="settings-row">
              <div className="settings-row-copy">
                <h3>Interface Scale</h3>
                <p>
                  Scale the overall dashboard interface, including panels,
                  controls and layout elements.
                </p>
              </div>

              <div className="settings-row-control">
                <div className="settings-options">
                  {(
                    ['small', 'medium', 'large'] as InterfaceScale[]
                  ).map((scale) => (
                    <button
                      type="button"
                      key={scale}
                      className={`settings-option ${
                        settings.visual.uiScale === scale
                          ? 'active'
                          : ''
                      }`}
                      aria-pressed={
                        settings.visual.uiScale === scale
                      }
                      onClick={() => updateVisual('uiScale', scale)}
                    >
                      {scale.charAt(0).toUpperCase() +
                        scale.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <SectionActions
            saved={savedSections.visual}
            onSave={() => saveSection('visual')}
            onReset={() => resetSection('visual')}
          />
        </section>

        {/* =====================================
            02 — ACCESSIBILITY CONFIGURATION
        ===================================== */}
        <section
          className="settings-section"
          id="settings-accessibility"
          ref={(element) => {
            sectionRefs.current.accessibility = element;
          }}
        >
          <div className="settings-section-heading">
            <div className="settings-section-number">02</div>

            <div className="settings-section-title-copy">
              <div className="settings-section-kicker">
                <SettingsAccessibilityIcon />
                ACCESSIBILITY CONFIGURATION
              </div>

              <h2>Accessibility &amp; Readability</h2>

              <p>
                Configure visual accessibility and motion preferences.
              </p>
            </div>
          </div>

          <div className="settings-card">
            {(
              [
                {
                  key: 'reducedMotion',
                  title: 'Reduced Motion',
                  description:
                    'Reduce non-essential animations, transitions and movement throughout the dashboard.',
                },
                {
                  key: 'highContrast',
                  title: 'High Contrast',
                  description:
                    'Increase contrast between interface elements, text and backgrounds.',
                },
                {
                  key: 'colourBlindFriendly',
                  title: 'Colour-blind Friendly',
                  description:
                    'Add visual distinctions so system states are not communicated through colour alone.',
                },
              ] as const
            ).map((item) => {
              const enabled = settings.accessibility[item.key];

              return (
                <div className="settings-row" key={item.key}>
                  <div className="settings-row-copy">
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                  </div>

                  <div className="settings-row-control">
                    <span className="settings-control-state">
                      {enabled ? '[ ON ]' : '[ OFF ]'}
                    </span>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      aria-label={item.title}
                      className={`settings-toggle ${
                        enabled ? 'enabled' : ''
                      }`}
                      onClick={() =>
                        updateAccessibility(item.key, !enabled)
                      }
                    >
                      <span className="settings-toggle-knob" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <SectionActions
            saved={savedSections.accessibility}
            onSave={() => saveSection('accessibility')}
            onReset={() => resetSection('accessibility')}
          />
        </section>

        {/* =====================================
            03 — MAP CONFIGURATION
        ===================================== */}
        <section
          className="settings-section"
          id="settings-map"
          ref={(element) => {
            sectionRefs.current.map = element;
          }}
        >
          <div className="settings-section-heading">
            <div className="settings-section-number">03</div>

            <div className="settings-section-title-copy">
              <div className="settings-section-kicker">
                <MapIcon />
                MAP CONFIGURATION
              </div>

              <h2>Map &amp; Satellite Display</h2>

              <p>
                Adjust map marker and telemetry display sizing.
              </p>
            </div>
          </div>

          <div className="settings-card">
            <div className="settings-row">
              <div className="settings-row-copy">
                <h3>Telemetry Size</h3>
                <p>
                  Change the display scale of telemetry information in
                  map-related panels.
                </p>
              </div>

              <div className="settings-row-control">
                <div className="settings-options">
                  {(
                    ['compact', 'default', 'large'] as TelemetrySize[]
                  ).map((size) => (
                    <button
                      type="button"
                      key={size}
                      className={`settings-option ${
                        settings.map.telemetrySize === size
                          ? 'active'
                          : ''
                      }`}
                      aria-pressed={
                        settings.map.telemetrySize === size
                      }
                      onClick={() =>
                        updateMap('telemetrySize', size)
                      }
                    >
                      {size === 'default'
                        ? 'Default'
                        : size.charAt(0).toUpperCase() +
                          size.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="settings-row">
              <div className="settings-row-copy">
                <h3>Satellite Icon Size</h3>
                <p>
                  Change the size of satellite markers displayed on the
                  mission map.
                </p>
              </div>

              <div className="settings-row-control">
                <div className="settings-options">
                  {(
                    ['small', 'medium', 'large'] as SatelliteIconSize[]
                  ).map((size) => (
                    <button
                      type="button"
                      key={size}
                      className={`settings-option ${
                        settings.map.satelliteIconSize === size
                          ? 'active'
                          : ''
                      }`}
                      aria-pressed={
                        settings.map.satelliteIconSize === size
                      }
                      onClick={() =>
                        updateMap('satelliteIconSize', size)
                      }
                    >
                      <SatelliteAltIcon
                        sx={{
                          fontSize: satelliteScale[size] * 0.8,
                        }}
                      />

                      {size.charAt(0).toUpperCase() +
                        size.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <SectionActions
            saved={savedSections.map}
            onSave={() => saveSection('map')}
            onReset={() => resetSection('map')}
          />
        </section>

        {/* =====================================
            04 — NOTIFICATION CONFIGURATION
        ===================================== */}
        <section
          className="settings-section"
          id="settings-notifications"
          ref={(element) => {
            sectionRefs.current.notifications = element;
          }}
        >
          <div className="settings-section-heading">
            <div className="settings-section-number">04</div>

            <div className="settings-section-title-copy">
              <div className="settings-section-kicker">
                <NotificationsActiveIcon />
                NOTIFICATION CONFIGURATION
              </div>

              <h2>Notifications &amp; Alerts</h2>

              <p>
                Manage notification preferences independently for each
                Beacon, organised by Team and Satellite.
              </p>
            </div>
          </div>

          <div className="settings-card settings-notifications-card">
            {/* NOTIFICATION SUMMARY */}
            <div className="settings-card-subheading">
              <div>
                <h3>Beacon Notifications</h3>
                <p>
                  Select which Beacons are allowed to display floating
                  notifications.
                </p>
              </div>

              <span className="settings-beacon-count">
                {enabledCount} / {beacons.length} ENABLED
              </span>
            </div>

            {/* GLOBAL SELECT / DESELECT */}
            <div className="settings-notification-selection-toolbar">
              <div className="settings-notification-selection-info">
                <span className="settings-notification-selection-label">
                  NOTIFICATION SELECTION
                </span>

                <span className="settings-notification-selection-count">
                  {enabledCount} of {beacons.length} Beacons enabled
                </span>
              </div>

              <div className="settings-notification-selection-actions">
                <button
                  type="button"
                  className="settings-selection-button"
                  onClick={selectAllBeacons}
                  disabled={
                    beacons.length === 0 || allBeaconsSelected
                  }
                >
                  SELECT ALL
                </button>

                <button
                  type="button"
                  className="settings-selection-button settings-selection-button-muted"
                  onClick={deselectAllBeacons}
                  disabled={
                    beacons.length === 0 || noBeaconsSelected
                  }
                >
                  DESELECT ALL
                </button>
              </div>
            </div>

            {/* TEAM AND SATELLITE FILTERS */}
            <div className="settings-notification-filters">
              <label className="settings-filter-field">
                <span>TEAM</span>

                <select
                  value={teamFilter}
                  onChange={(event) =>
                    setTeamFilter(event.target.value)
                  }
                  aria-label="Filter notification settings by Team"
                >
                  <option value={ALL_FILTER}>All Teams</option>
                  <option value={UNASSIGNED_FILTER}>
                    Unassigned
                  </option>

                  {teamIds.map((uid) => (
                    <option value={uid} key={uid}>
                      Team {shortenId(uid)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="settings-filter-field">
                <span>SATELLITE</span>

                <select
                  value={satelliteFilter}
                  onChange={(event) =>
                    setSatelliteFilter(event.target.value)
                  }
                  aria-label="Filter notification settings by Satellite"
                >
                  <option value={ALL_FILTER}>
                    All Satellites
                  </option>

                  <option value={UNASSIGNED_FILTER}>
                    Unassigned
                  </option>

                  {satelliteIds.map((uid) => (
                    <option value={uid} key={uid}>
                      Satellite {shortenId(uid)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* BEACON LOADING / ERROR / EMPTY */}
            {beaconLoading ? (
              <div className="settings-beacon-message">
                <span className="settings-loading-spinner" />
                Loading Beacons...
              </div>
            ) : beaconError ? (
              <div className="settings-beacon-error">
                {beaconError}
              </div>
            ) : filteredBeacons.length === 0 ? (
              <div className="settings-beacon-message">
                No Beacons match the selected Team and Satellite filters.
              </div>
            ) : (
              <div className="settings-beacon-hierarchy">
                {groupedBeacons.map(([teamKey, teamGroup]) => {
                  const isTeamCollapsed =
                    collapsedTeams[teamKey] ?? false;

                  const teamBeacons = Object.values(
                    teamGroup.satellites
                  ).flatMap((group) => group.beacons);

                  const teamFullySelected =
                    isGroupFullySelected(teamBeacons);

                  const teamPartiallySelected =
                    isGroupPartiallySelected(teamBeacons);

                  return (
                    <div
                      className="settings-team-group"
                      key={teamKey}
                    >
                      {/* TEAM HEADER */}
                      <div className="settings-hierarchy-heading settings-team-heading">
                        <button
                          type="button"
                          className="settings-hierarchy-collapse"
                          onClick={() => toggleTeam(teamKey)}
                          aria-expanded={!isTeamCollapsed}
                          aria-label={`${
                            isTeamCollapsed ? 'Expand' : 'Collapse'
                          } Team ${
                            teamGroup.teamUid
                              ? shortenId(teamGroup.teamUid)
                              : 'Unassigned'
                          }`}
                        >
                          <ExpandMoreIcon
                            className={
                              isTeamCollapsed ? 'is-collapsed' : ''
                            }
                          />
                        </button>

                        <GroupsIcon className="settings-team-icon" />

                        <div className="settings-hierarchy-title">
                          <span>
                            {teamGroup.teamUid
                              ? `TEAM ${shortenId(teamGroup.teamUid)}`
                              : 'UNASSIGNED TEAM'}
                          </span>

                          <small>
                            {teamBeacons.length}{' '}
                            {teamBeacons.length === 1
                              ? 'BEACON'
                              : 'BEACONS'}
                          </small>
                        </div>

                        <div className="settings-hierarchy-selection">
                          <span>
                            {teamFullySelected
                              ? 'ALL ENABLED'
                              : teamPartiallySelected
                                ? 'PARTIALLY ENABLED'
                                : 'ALL DISABLED'}
                          </span>

                          <input
                            type="checkbox"
                            checked={teamFullySelected}
                            ref={(element) => {
                              if (element) {
                                element.indeterminate =
                                  teamPartiallySelected;
                              }
                            }}
                            onChange={() =>
                              toggleTeamSelection(teamBeacons)
                            }
                            aria-label={`Select all notifications for ${
                              teamGroup.teamUid
                                ? `Team ${shortenId(teamGroup.teamUid)}`
                                : 'unassigned Team'
                            }`}
                          />
                        </div>
                      </div>

                      {!isTeamCollapsed && (
                        <div className="settings-team-content">
                          {Object.entries(
                            teamGroup.satellites
                          ).map(([satelliteKey, satelliteGroup]) => {
                            const uniqueSatelliteKey =
                              `${teamKey}:${satelliteKey}`;

                            const isSatelliteCollapsed =
                              collapsedSatellites[
                                uniqueSatelliteKey
                              ] ?? false;

                            const satelliteFullySelected =
                              isGroupFullySelected(
                                satelliteGroup.beacons
                              );

                            const satellitePartiallySelected =
                              isGroupPartiallySelected(
                                satelliteGroup.beacons
                              );

                            return (
                              <div
                                className="settings-satellite-group"
                                key={uniqueSatelliteKey}
                              >
                                {/* SATELLITE HEADER */}
                                <div className="settings-hierarchy-heading settings-satellite-heading">
                                  <button
                                    type="button"
                                    className="settings-hierarchy-collapse"
                                    onClick={() =>
                                      toggleSatellite(
                                        uniqueSatelliteKey
                                      )
                                    }
                                    aria-expanded={
                                      !isSatelliteCollapsed
                                    }
                                    aria-label={`${
                                      isSatelliteCollapsed
                                        ? 'Expand'
                                        : 'Collapse'
                                    } Satellite ${
                                      satelliteGroup.satelliteUid
                                        ? shortenId(
                                            satelliteGroup.satelliteUid
                                          )
                                        : 'Unassigned'
                                    }`}
                                  >
                                    <ExpandMoreIcon
                                      className={
                                        isSatelliteCollapsed
                                          ? 'is-collapsed'
                                          : ''
                                      }
                                    />
                                  </button>

                                  <RocketLaunchIcon className="settings-satellite-icon" />

                                  <div className="settings-hierarchy-title">
                                    <span>
                                      {satelliteGroup.satelliteUid
                                        ? `SATELLITE ${shortenId(
                                            satelliteGroup.satelliteUid
                                          )}`
                                        : 'UNASSIGNED SATELLITE'}
                                    </span>

                                    <small>
                                      {satelliteGroup.beacons.length}{' '}
                                      {satelliteGroup.beacons.length === 1
                                        ? 'BEACON'
                                        : 'BEACONS'}
                                    </small>
                                  </div>

                                  <div className="settings-hierarchy-selection">
                                    <span>
                                      {satelliteFullySelected
                                        ? 'ALL ENABLED'
                                        : satellitePartiallySelected
                                          ? 'PARTIALLY ENABLED'
                                          : 'ALL DISABLED'}
                                    </span>

                                    <input
                                      type="checkbox"
                                      checked={satelliteFullySelected}
                                      ref={(element) => {
                                        if (element) {
                                          element.indeterminate =
                                            satellitePartiallySelected;
                                        }
                                      }}
                                      onChange={() =>
                                        toggleSatelliteSelection(
                                          satelliteGroup.beacons
                                        )
                                      }
                                      aria-label={`Select all notifications for ${
                                        satelliteGroup.satelliteUid
                                          ? `Satellite ${shortenId(
                                              satelliteGroup.satelliteUid
                                            )}`
                                          : 'unassigned Satellite'
                                      }`}
                                    />
                                  </div>
                                </div>

                                {/* SATELLITE BEACONS */}
                                {!isSatelliteCollapsed && (
                                  <div className="settings-satellite-content">
                                    {satelliteGroup.beacons.map(
                                      (beacon) => {
                                        const enabled =
                                          settings.notifications
                                            .enabledByBeacon[
                                            beacon.uid
                                          ] ?? true;

                                        return (
                                          <div
                                            className="settings-beacon-item"
                                            key={beacon.uid}
                                          >
                                            <div className="settings-beacon-identity">
                                              <div className="settings-beacon-icon">
                                                <SatelliteAltIcon />
                                              </div>

                                              <div className="settings-beacon-details">
                                                <span className="settings-beacon-name">
                                                  {beacon.alias ||
                                                    'Unnamed Beacon'}
                                                </span>

                                                <span className="settings-beacon-uid">
                                                  Beacon ID:{' '}
                                                  {shortenId(beacon.uid)}
                                                </span>
                                              </div>
                                            </div>

                                            <div className="settings-beacon-control">
                                              {beacon.status && (
                                                <span
                                                  className={`settings-beacon-status ${
                                                    beacon.status ===
                                                    'activated'
                                                      ? 'state-enabled'
                                                      : 'state-disabled'
                                                  }`}
                                                >
                                                  {beacon.status}
                                                </span>
                                              )}

                                              <span
                                                className={`settings-beacon-state ${
                                                  enabled
                                                    ? 'state-enabled'
                                                    : 'state-disabled'
                                                }`}
                                              >
                                                {enabled
                                                  ? 'ENABLED'
                                                  : 'DISABLED'}
                                              </span>

                                              <button
                                                type="button"
                                                role="switch"
                                                aria-label={`Notifications for ${
                                                  beacon.alias ||
                                                  shortenId(beacon.uid)
                                                }`}
                                                aria-checked={enabled}
                                                className={`settings-toggle ${
                                                  enabled ? 'enabled' : ''
                                                }`}
                                                onClick={() =>
                                                  updateBeaconNotification(
                                                    beacon.uid,
                                                    !enabled
                                                  )
                                                }
                                              >
                                                <span className="settings-toggle-knob" />
                                              </button>
                                            </div>
                                          </div>
                                        );
                                      }
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* NOTIFICATION DURATION */}
            <div className="settings-row settings-notification-extra">
              <div className="settings-row-copy">
                <h3>Notification Duration</h3>
                <p>
                  Choose how long floating notifications remain visible.
                </p>
              </div>

              <div className="settings-row-control">
                <select
                  className="settings-select"
                  aria-label="Notification duration"
                  value={settings.notifications.duration}
                  onChange={(event) =>
                    updateNotifications(
                      'duration',
                      Number(event.target.value)
                    )
                  }
                >
                  <option value={3}>3 seconds</option>
                  <option value={6}>6 seconds</option>
                  <option value={10}>10 seconds</option>
                  <option value={15}>15 seconds</option>
                  <option value={0}>Until dismissed</option>
                </select>
              </div>
            </div>

            {/* NOTIFICATION POSITION */}
            <div className="settings-row">
              <div className="settings-row-copy">
                <h3>Notification Position</h3>
                <p>
                  Choose where floating notifications appear on the screen.
                </p>
              </div>

              <div className="settings-row-control">
                <select
                  className="settings-select"
                  aria-label="Notification position"
                  value={settings.notifications.position}
                  onChange={(event) =>
                    updateNotifications(
                      'position',
                      event.target.value as NotificationPosition
                    )
                  }
                >
                  <option value="top-right">Top right</option>
                  <option value="top-left">Top left</option>
                  <option value="bottom-right">Bottom right</option>
                  <option value="bottom-left">Bottom left</option>
                </select>
              </div>
            </div>
          </div>

          <SectionActions
            saved={savedSections.notifications}
            onSave={() => saveSection('notifications')}
            onReset={() => resetSection('notifications')}
          />
        </section>

        {/* =====================================
            GLOBAL SAVE / RESTORE DEFAULTS
        ===================================== */}
        <footer className="settings-global-actions">
          <div className="settings-global-actions-copy">
            <div className="settings-global-kicker">
              SYSTEM-WIDE CONFIGURATION
            </div>

            <h2>All Settings</h2>

            <p>
              Apply every configuration change across Mission Control or
              restore all settings to their original default values.
            </p>

            {globalSaved && (
              <span
                className="settings-global-saved"
                aria-live="polite"
              >
                <span className="settings-status-indicator" />
                ALL CONFIGURATIONS SAVED
              </span>
            )}
          </div>

          <div className="settings-global-actions-buttons">
            <button
              type="button"
              className="settings-button settings-button-secondary"
              onClick={resetAll}
            >
              <RestartAltIcon />
              Restore All Defaults
            </button>

            <button
              type="button"
              className="settings-button settings-button-primary settings-save-all"
              onClick={saveAll}
            >
              <SaveIcon />
              Save All
            </button>
          </div>
        </footer>

        <div className="settings-footer">
          <span>ANT61</span>
          <span>MISSION CONTROL SYSTEMS</span>
          <span>CONFIGURATION INTERFACE</span>
        </div>
      </main>
    </div>
  );
}

export default Settings;
