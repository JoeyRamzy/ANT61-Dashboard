
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

/* SETTINGS TYPES */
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

export const DASHBOARD_SETTINGS_STORAGE_KEY =
  'ant61-dashboard-settings';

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

export function cloneDashboardSettings(
  settings: DashboardSettings,
): DashboardSettings {
  return {
    visual: { ...settings.visual },
    accessibility: { ...settings.accessibility },
    map: { ...settings.map },
    notifications: {
      ...settings.notifications,
      enabledByBeacon: {
        ...settings.notifications.enabledByBeacon,
      },
    },
  };
}

export function loadDashboardSettings(): DashboardSettings {
  try {
    const stored = localStorage.getItem(
      DASHBOARD_SETTINGS_STORAGE_KEY,
    );

    if (!stored) {
      return cloneDashboardSettings(DEFAULT_DASHBOARD_SETTINGS);
    }

    const parsed = JSON.parse(stored) as Partial<DashboardSettings>;

    return {
      visual: {
        ...DEFAULT_DASHBOARD_SETTINGS.visual,
        ...(parsed.visual ?? {}),
      },
      accessibility: {
        ...DEFAULT_DASHBOARD_SETTINGS.accessibility,
        ...(parsed.accessibility ?? {}),
      },
      map: {
        ...DEFAULT_DASHBOARD_SETTINGS.map,
        ...(parsed.map ?? {}),
      },
      notifications: {
        ...DEFAULT_DASHBOARD_SETTINGS.notifications,
        ...(parsed.notifications ?? {}),
        enabledByBeacon: {
          ...(parsed.notifications?.enabledByBeacon ?? {}),
        },
      },
    };
  } catch (error) {
    console.error('Could not load dashboard settings:', error);

    return cloneDashboardSettings(DEFAULT_DASHBOARD_SETTINGS);
  }
}

/* SETTINGS SCALING */
const interfaceScale: Record<InterfaceScale, number> = {
  small: 0.5,
  medium: 0.75,
  large: 1.15,
};

const textScale: Record<TextSize, number> = {
  small: 0.5,
  default: 0.85,
  large: 1.15,
};

const telemetryScale: Record<TelemetrySize, number> = {
  compact: 0.5,
  default: 0.75,
  large: 1.25,
};

const satelliteScale: Record<SatelliteIconSize, number> = {
  small: 18,
  medium: 24,
  large: 32,
};

/* APPLY SETTINGS */
export function applyDashboardSettings(
  settings: DashboardSettings,
): void {
  const root = document.documentElement;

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
  root.dataset.dashboardNotificationPosition =
    settings.notifications.position;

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

  root.style.setProperty(
    '--dashboard-telemetry-scale',
    String(telemetryScale[settings.map.telemetrySize]),
  );

  root.style.setProperty(
    '--dashboard-map-satellite-icon-size',
    `${satelliteScale[settings.map.satelliteIconSize]}px`,
  );

  root.style.setProperty(
    '--dashboard-notification-duration',
    settings.notifications.duration === 0
      ? 'none'
      : `${settings.notifications.duration}s`,
  );

  root.style.colorScheme = 'dark';
}

/* CONTEXT */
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

/* PROVIDER */
export function DashboardSettingsProvider({
  children,
}: DashboardSettingsProviderProps) {
  const [settings, setSettings] =
    useState<DashboardSettings>(loadDashboardSettings);

  useEffect(() => {
    applyDashboardSettings(settings);
  }, [settings]);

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

/* SETTINGS HOOK */
export function useDashboardSettings() {
  const context = useContext(DashboardSettingsContext);

  if (!context) {
    throw new Error(
      'useDashboardSettings must be used inside DashboardSettingsProvider.',
    );
  }

  return context;
}
