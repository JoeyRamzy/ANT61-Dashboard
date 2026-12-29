
/*
 * Dashboard Settings Context
 *
 * Manages the dashboard's visual, accessibility, map, and notification
 * settings. Provides shared settings state, localStorage persistence,
 * and applies settings to the document through CSS variables and
 * data attributes.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

// =========================================
// SETTINGS TYPES
// Defines the available dashboard settings
// and their permitted values.
// =========================================

export type TextSize = 'small' | 'default' | 'large';
export type InterfaceScale = 'small' | 'medium' | 'large';
export type TelemetrySize = 'compact' | 'default' | 'large';
export type SatelliteIconSize = 'small' | 'medium' | 'large';

export type NotificationPosition =
  | 'top-right'
  | 'top-left'
  | 'bottom-right'
  | 'bottom-left';

export interface VisualSettings {
  textSize: TextSize;
  uiScale: InterfaceScale;
}

export interface AccessibilitySettings {
  reducedMotion: boolean;
  highContrast: boolean;
  colourBlindFriendly: boolean;
}

export interface MapSettings {
  telemetrySize: TelemetrySize;
  satelliteIconSize: SatelliteIconSize;
}

export interface NotificationSettings {
  enabledByBeacon: Record<string, boolean>;
  duration: number;
  position: NotificationPosition;
}

export interface DashboardSettings {
  visual: VisualSettings;
  accessibility: AccessibilitySettings;
  map: MapSettings;
  notifications: NotificationSettings;
}

// =========================================
// SETTINGS STORAGE
// Defines the localStorage key used to save
// and retrieve dashboard settings.
// =========================================

export const DASHBOARD_SETTINGS_STORAGE_KEY =
  'ant61-dashboard-settings';

// =========================================
// DEFAULT SETTINGS
// Provides the initial settings used when
// no saved configuration is available.
// =========================================

export const DEFAULT_DASHBOARD_SETTINGS: DashboardSettings = {
  visual: {
    textSize: 'default',
    uiScale: 'medium',
  },

  accessibility: {
    reducedMotion: false,
    highContrast: false,
    colourBlindFriendly: false,
  },

  map: {
    telemetrySize: 'default',
    satelliteIconSize: 'medium',
  },

  notifications: {
    enabledByBeacon: {},
    duration: 3,
    position: 'top-right',
  },
};

// =========================================
// SETTINGS VALIDATION
// Validates stored values before they are
// used by the dashboard.
// =========================================

// Checks whether a value is a non-null object and not an array.
function isObject(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

// Checks whether a value belongs to a list of permitted string values.
function isOneOf<T extends string>(
  value: unknown,
  allowedValues: readonly T[],
): value is T {
  return (
    typeof value === 'string' &&
    allowedValues.includes(value as T)
  );
}

// Validates the notification preferences saved for individual Beacons.
function validateBeaconNotificationSettings(
  value: unknown,
): Record<string, boolean> {
  if (!isObject(value)) {
    return {};
  }

  const validatedSettings: Record<string, boolean> = {};

  Object.entries(value).forEach(([beaconUid, enabled]) => {
    if (
      beaconUid.trim().length > 0 &&
      typeof enabled === 'boolean'
    ) {
      validatedSettings[beaconUid] = enabled;
    }
  });

  return validatedSettings;
}

// =========================================
// SETTINGS CLONING
// Creates independent copies of settings
// to prevent accidental shared mutations.
// =========================================

export function cloneDashboardSettings(
  settings: DashboardSettings,
): DashboardSettings {
  return {
    visual: {
      ...settings.visual,
    },

    accessibility: {
      ...settings.accessibility,
    },

    map: {
      ...settings.map,
    },

    notifications: {
      ...settings.notifications,

      enabledByBeacon: {
        ...settings.notifications.enabledByBeacon,
      },
    },
  };
}

// =========================================
// LOAD SETTINGS
// Retrieves saved settings from localStorage,
// validates their values, and fills in any
// missing settings using the defaults.
// =========================================

export function loadDashboardSettings(): DashboardSettings {
  try {
    const stored = localStorage.getItem(
      DASHBOARD_SETTINGS_STORAGE_KEY,
    );

    // Return a fresh copy of the defaults when no settings exist.
    if (!stored) {
      return cloneDashboardSettings(
        DEFAULT_DASHBOARD_SETTINGS,
      );
    }

    const parsed: unknown = JSON.parse(stored);

    // Reject invalid top-level stored data.
    if (!isObject(parsed)) {
      return cloneDashboardSettings(
        DEFAULT_DASHBOARD_SETTINGS,
      );
    }

    const visual = isObject(parsed.visual)
      ? parsed.visual
      : {};

    const accessibility = isObject(parsed.accessibility)
      ? parsed.accessibility
      : {};

    const map = isObject(parsed.map)
      ? parsed.map
      : {};

    const notifications = isObject(parsed.notifications)
      ? parsed.notifications
      : {};

    // Validate individual settings and fall back to defaults.
    return {
      visual: {
        textSize: isOneOf(visual.textSize, [
          'small',
          'default',
          'large',
        ])
          ? visual.textSize
          : DEFAULT_DASHBOARD_SETTINGS.visual.textSize,

        uiScale: isOneOf(visual.uiScale, [
          'small',
          'medium',
          'large',
        ])
          ? visual.uiScale
          : DEFAULT_DASHBOARD_SETTINGS.visual.uiScale,
      },

      accessibility: {
        reducedMotion:
          typeof accessibility.reducedMotion === 'boolean'
            ? accessibility.reducedMotion
            : DEFAULT_DASHBOARD_SETTINGS.accessibility.reducedMotion,

        highContrast:
          typeof accessibility.highContrast === 'boolean'
            ? accessibility.highContrast
            : DEFAULT_DASHBOARD_SETTINGS.accessibility.highContrast,

        colourBlindFriendly:
          typeof accessibility.colourBlindFriendly === 'boolean'
            ? accessibility.colourBlindFriendly
            : DEFAULT_DASHBOARD_SETTINGS.accessibility.colourBlindFriendly,
      },

      map: {
        telemetrySize: isOneOf(map.telemetrySize, [
          'compact',
          'default',
          'large',
        ])
          ? map.telemetrySize
          : DEFAULT_DASHBOARD_SETTINGS.map.telemetrySize,

        satelliteIconSize: isOneOf(map.satelliteIconSize, [
          'small',
          'medium',
          'large',
        ])
          ? map.satelliteIconSize
          : DEFAULT_DASHBOARD_SETTINGS.map.satelliteIconSize,
      },

      notifications: {
        enabledByBeacon:
          validateBeaconNotificationSettings(
            notifications.enabledByBeacon,
          ),

        duration:
          typeof notifications.duration === 'number' &&
          Number.isFinite(notifications.duration) &&
          notifications.duration >= 0
            ? notifications.duration
            : DEFAULT_DASHBOARD_SETTINGS.notifications.duration,

        position: isOneOf(notifications.position, [
          'top-right',
          'top-left',
          'bottom-right',
          'bottom-left',
        ])
          ? notifications.position
          : DEFAULT_DASHBOARD_SETTINGS.notifications.position,
      },
    };
  } catch (error) {
    console.error(
      'Could not load dashboard settings:',
      error,
    );

    return cloneDashboardSettings(
      DEFAULT_DASHBOARD_SETTINGS,
    );
  }
}

// =========================================
// SETTINGS SCALING
// Converts the selected settings into numeric
// values used by the dashboard's CSS variables.
// =========================================

const interfaceScale: Record<InterfaceScale, number> = {
  small: 0.6,
  medium: 0.75,
  large: 1.15,
};

const textScale: Record<TextSize, number> = {
  small: 0.6,
  default: 0.85,
  large: 1.15,
};

const telemetryScale: Record<TelemetrySize, number> = {
  compact: 0.6,
  default: 0.75,
  large: 1.25,
};

const satelliteScale: Record<SatelliteIconSize, number> = {
  small: 18,
  medium: 24,
  large: 32,
};

// =========================================
// APPLY SETTINGS
// Applies the selected settings to the root
// HTML element through data attributes,
// CSS variables, and browser preferences.
// =========================================

export function applyDashboardSettings(
  settings: DashboardSettings,
): void {
  const root = document.documentElement;

  // Apply dashboard appearance and accessibility preferences.
  root.dataset.dashboardAppearance = 'dark';

  root.dataset.dashboardHighContrast = String(
    settings.accessibility.highContrast,
  );

  root.dataset.dashboardReduceAnimations = String(
    settings.accessibility.reducedMotion,
  );

  root.dataset.dashboardColourBlindFriendly = String(
    settings.accessibility.colourBlindFriendly,
  );

  // Apply notification positioning.
  root.dataset.dashboardNotificationPosition =
    settings.notifications.position;

  // Apply visual scaling.
  root.style.setProperty(
    '--dashboard-text-scale',
    String(textScale[settings.visual.textSize]),
  );

  root.style.setProperty(
    '--dashboard-interface-scale',
    String(interfaceScale[settings.visual.uiScale]),
  );

  root.style.setProperty(
    '--dashboard-ui-scale',
    String(interfaceScale[settings.visual.uiScale]),
  );

  // Apply map and telemetry scaling.
  root.style.setProperty(
    '--dashboard-telemetry-scale',
    String(telemetryScale[settings.map.telemetrySize]),
  );

  root.style.setProperty(
    '--dashboard-map-satellite-icon-size',
    `${satelliteScale[settings.map.satelliteIconSize]}px`,
  );

  // Apply the notification duration.
  root.style.setProperty(
    '--dashboard-notification-duration',
    settings.notifications.duration === 0
      ? 'none'
      : `${settings.notifications.duration}s`,
  );

  // Keep the browser's native controls in dark mode.
  root.style.colorScheme = 'dark';
}

// =========================================
// CONTEXT DEFINITION
// Defines the settings and functions exposed
// to components throughout the application.
// =========================================

interface DashboardSettingsContextValue {
  settings: DashboardSettings;
  saveSettings: (nextSettings: DashboardSettings) => boolean;
  reloadSettings: () => void;
}

const DashboardSettingsContext =
  createContext<DashboardSettingsContextValue | undefined>(
    undefined,
  );

interface DashboardSettingsProviderProps {
  children: ReactNode;
}

// =========================================
// SETTINGS PROVIDER
// Manages shared settings state, applies
// settings to the document, and handles
// saving and reloading configurations.
// =========================================

export function DashboardSettingsProvider({
  children,
}: DashboardSettingsProviderProps) {
  // Load saved settings when the provider is first initialised.
  const [settings, setSettings] =
    useState<DashboardSettings>(loadDashboardSettings);

  // Apply settings whenever the shared configuration changes.
  useEffect(() => {
    applyDashboardSettings(settings);
  }, [settings]);

  // Save a new settings configuration to localStorage.
  const saveSettings = useCallback(
    (nextSettings: DashboardSettings): boolean => {
      const clonedSettings =
        cloneDashboardSettings(nextSettings);

      try {
        localStorage.setItem(
          DASHBOARD_SETTINGS_STORAGE_KEY,
          JSON.stringify(clonedSettings),
        );

        setSettings(clonedSettings);

        return true;
      } catch (error) {
        console.error(
          'Could not save dashboard settings:',
          error,
        );

        return false;
      }
    },
    [],
  );

  // Reload the latest saved settings from localStorage.
  const reloadSettings = useCallback(() => {
    setSettings(loadDashboardSettings());
  }, []);

  return (
    <DashboardSettingsContext.Provider
      value={{
        settings,
        saveSettings,
        reloadSettings,
      }}
    >
      {children}
    </DashboardSettingsContext.Provider>
  );
}

// =========================================
// SETTINGS HOOK
// Provides components with access to the
// shared dashboard settings context.
// =========================================

export function useDashboardSettings() {
  const context = useContext(DashboardSettingsContext);

  if (!context) {
    throw new Error(
      'useDashboardSettings must be used inside DashboardSettingsProvider.',
    );
  }

  return context;
}
