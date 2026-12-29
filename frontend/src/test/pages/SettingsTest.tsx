
/**
 * SettingsTest.tsx
 *
 * Tests dashboard settings rendering, visual preferences,
 * accessibility settings, map settings, Beacon notification
 * preferences, filtering, grouping, saving, resetting and
 * error handling.
 */

import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import Settings from '../../pages/Settings';

import {
  DashboardSettingsProvider,
  DASHBOARD_SETTINGS_STORAGE_KEY,
  DEFAULT_DASHBOARD_SETTINGS,
  type DashboardSettings,
} from '../../Context/DashboardSettingsContext';

// =========================================
// FIXTURES
// =========================================

const BEACON_ALPHA_UID = 'beacon-alpha-001';
const BEACON_BETA_UID = 'beacon-beta-002';
const BEACON_GAMMA_UID = 'beacon-gamma-003';

interface BeaconFixture {
  uid: string;
  alias: string | null;
  status: string;
  team_uid: string | null;
  satellite_uid: string | null;
}

const beaconFixtures: BeaconFixture[] = [
  {
    uid: BEACON_ALPHA_UID,
    alias: 'BEACON-ALPHA',
    status: 'activated',
    team_uid: 'team-001',
    satellite_uid: 'satellite-001',
  },
  {
    uid: BEACON_BETA_UID,
    alias: 'BEACON-BETA',
    status: 'activated',
    team_uid: 'team-001',
    satellite_uid: 'satellite-002',
  },
  {
    uid: BEACON_GAMMA_UID,
    alias: 'BEACON-GAMMA',
    status: 'deactivated',
    team_uid: 'team-002',
    satellite_uid: null,
  },
];

// =========================================
// SETTINGS HELPERS
// =========================================

function createSettings(
  overrides: Partial<DashboardSettings> = {},
): DashboardSettings {
  return {
    visual: {
      ...DEFAULT_DASHBOARD_SETTINGS.visual,
      ...overrides.visual,
    },

    accessibility: {
      ...DEFAULT_DASHBOARD_SETTINGS.accessibility,
      ...overrides.accessibility,
    },

    map: {
      ...DEFAULT_DASHBOARD_SETTINGS.map,
      ...overrides.map,
    },

    notifications: {
      ...DEFAULT_DASHBOARD_SETTINGS.notifications,
      ...overrides.notifications,

      enabledByBeacon: {
        ...DEFAULT_DASHBOARD_SETTINGS.notifications.enabledByBeacon,
        ...overrides.notifications?.enabledByBeacon,
      },
    },
  };
}

function saveTestSettings(settings: DashboardSettings) {
  localStorage.setItem(
    DASHBOARD_SETTINGS_STORAGE_KEY,
    JSON.stringify(settings),
  );
}

function getStoredSettings(): DashboardSettings {
  const stored = localStorage.getItem(
    DASHBOARD_SETTINGS_STORAGE_KEY,
  );

  if (!stored) {
    return createSettings();
  }

  return JSON.parse(stored) as DashboardSettings;
}

// =========================================
// API HELPERS
// =========================================

function mockSuccessfulBeaconRequest(
  beacons: BeaconFixture[] = beaconFixtures,
) {
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => beacons,
  } as Response);
}

function mockFailedBeaconRequest() {
  vi.mocked(fetch).mockResolvedValue({
    ok: false,
    json: async () => ({}),
  } as Response);
}

// =========================================
// RENDER HELPERS
// =========================================

function renderSettings(
  options: {
    notificationEnabledByBeacon?: Record<string, boolean>;
    onSaveNotificationSettings?: (
      enabledByBeacon: Record<string, boolean>,
    ) => void;
    beacons?: BeaconFixture[];
  } = {},
) {
  mockSuccessfulBeaconRequest(
    options.beacons ?? beaconFixtures,
  );

  const onSaveNotificationSettings =
    options.onSaveNotificationSettings ?? vi.fn();

  const rendered = render(
    <DashboardSettingsProvider>
      <Settings
        notificationEnabledByBeacon={
          options.notificationEnabledByBeacon
        }
        onSaveNotificationSettings={
          onSaveNotificationSettings
        }
      />
    </DashboardSettingsProvider>,
  );

  return {
    ...rendered,
    onSaveNotificationSettings,
  };
}

// =========================================
// SECTION HELPERS
// =========================================

function getSettingsSection(id: string): HTMLElement {
  const section = document.getElementById(
    `settings-${id}`,
  );

  if (!section) {
    throw new Error(
      `Settings section "${id}" was not found.`,
    );
  }

  return section;
}

async function getBeaconSwitch(alias: string) {
  return screen.findByRole('switch', {
    name: `Notifications for ${alias}`,
  });
}

// =========================================
// TESTS
// =========================================

describe('Settings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();

    vi.stubGlobal('fetch', vi.fn());
    vi.stubGlobal('scrollTo', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  // =========================================
  // INITIAL RENDERING
  // =========================================

  describe('Initial rendering', () => {
    it('renders the Settings page heading', () => {
      renderSettings();

      expect(
        screen.getByRole('heading', {
          name: 'SETTINGS',
        }),
      ).toBeInTheDocument();
    });

    it('renders the visual settings section', () => {
      renderSettings();

      expect(
        screen.getByRole('heading', {
          name: 'Interface & Display',
        }),
      ).toBeInTheDocument();
    });

    it('renders the accessibility settings section', () => {
      renderSettings();

      expect(
        screen.getByRole('heading', {
          name: 'Accessibility & Readability',
        }),
      ).toBeInTheDocument();
    });

    it('renders the map settings section', () => {
      renderSettings();

      expect(
        screen.getByRole('heading', {
          name: 'Map & Satellite Display',
        }),
      ).toBeInTheDocument();
    });

    it('renders the notification settings section', () => {
      renderSettings();

      expect(
        screen.getByRole('heading', {
          name: 'Notifications & Alerts',
        }),
      ).toBeInTheDocument();
    });

    it('displays the global Save All button', () => {
      renderSettings();

      expect(
        screen.getByRole('button', {
          name: 'Save All',
        }),
      ).toBeInTheDocument();
    });

    it('displays the global Restore All Defaults button', () => {
      renderSettings();

      expect(
        screen.getByRole('button', {
          name: 'Restore All Defaults',
        }),
      ).toBeInTheDocument();
    });

    it('requests Beacon data from the backend', () => {
      renderSettings();

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:3001/api/beacons',
        expect.objectContaining({
          signal: expect.any(AbortSignal),
        }),
      );
    });
  });

  // =========================================
  // BEACON LOADING
  // =========================================

  describe('Beacon loading', () => {
    it('displays Beacon notification settings after loading', async () => {
      renderSettings();

      expect(
        await getBeaconSwitch('BEACON-ALPHA'),
      ).toBeInTheDocument();

      expect(
        await getBeaconSwitch('BEACON-BETA'),
      ).toBeInTheDocument();

      expect(
        await getBeaconSwitch('BEACON-GAMMA'),
      ).toBeInTheDocument();
    });

    it('displays Beacon aliases', async () => {
      renderSettings();

      expect(
        await screen.findByText('BEACON-ALPHA'),
      ).toBeInTheDocument();

      expect(
        screen.getByText('BEACON-BETA'),
      ).toBeInTheDocument();

      expect(
        screen.getByText('BEACON-GAMMA'),
      ).toBeInTheDocument();
    });

    it('enables notifications by default for Beacons without saved preferences', async () => {
      renderSettings();

      const alphaSwitch = await getBeaconSwitch(
        'BEACON-ALPHA',
      );

      expect(alphaSwitch).toHaveAttribute(
        'aria-checked',
        'true',
      );
    });

    it('uses the first eight characters of the Beacon UID when no alias is available', async () => {
      const beacons: BeaconFixture[] = [
        {
          ...beaconFixtures[0],
          alias: null,
        },
      ];

      renderSettings({
        beacons,
      });

      expect(
        await screen.findByRole('switch', {
          name: 'Notifications for beacon-a',
        }),
      ).toBeInTheDocument();
    });

    it('uses the provided notification preferences when loading Beacons', async () => {
      renderSettings({
        notificationEnabledByBeacon: {
          [BEACON_ALPHA_UID]: false,
          [BEACON_BETA_UID]: true,
        },
      });

      const alphaSwitch = await getBeaconSwitch(
        'BEACON-ALPHA',
      );

      const betaSwitch = await getBeaconSwitch(
        'BEACON-BETA',
      );

      expect(alphaSwitch).toHaveAttribute(
        'aria-checked',
        'false',
      );

      expect(betaSwitch).toHaveAttribute(
        'aria-checked',
        'true',
      );
    });

    it('displays only one Beacon when multiple records have the same UID', async () => {
      const duplicateBeacons: BeaconFixture[] = [
        ...beaconFixtures,
        {
          ...beaconFixtures[0],
          alias: 'DUPLICATE-BEACON',
        },
      ];

      renderSettings({
        beacons: duplicateBeacons,
      });

      expect(
        await getBeaconSwitch('DUPLICATE-BEACON'),
      ).toBeInTheDocument();

      expect(
        screen.queryByRole('switch', {
          name: 'Notifications for BEACON-ALPHA',
        }),
      ).not.toBeInTheDocument();

      expect(
        screen.getByText('3 of 3 Beacons enabled'),
      ).toBeInTheDocument();
    });

    it('displays an error when the Beacon request fails', async () => {
      mockFailedBeaconRequest();

      render(
        <DashboardSettingsProvider>
          <Settings />
        </DashboardSettingsProvider>,
      );

      expect(
        await screen.findByText(
          'Unable to load Beacons. Check your connection and try again.',
        ),
      ).toBeInTheDocument();
    });

    it('displays an error when the Beacon request throws', async () => {
      vi.mocked(fetch).mockRejectedValue(
        new Error('Network error'),
      );

      render(
        <DashboardSettingsProvider>
          <Settings />
        </DashboardSettingsProvider>,
      );

      expect(
        await screen.findByText(
          'Unable to load Beacons. Check your connection and try again.',
        ),
      ).toBeInTheDocument();
    });
  });

  // =========================================
  // VISUAL SETTINGS
  // =========================================

  describe('Visual settings', () => {
    it('displays the Text Size setting', () => {
      renderSettings();

      expect(
        screen.getByText('Text Size'),
      ).toBeInTheDocument();
    });

    it('displays the Interface Scale setting', () => {
      renderSettings();

      expect(
        screen.getByText('Interface Scale'),
      ).toBeInTheDocument();
    });

    it('uses the default text size initially', () => {
      renderSettings();

      const visualSection = getSettingsSection('visual');

      const defaultButton = within(
        visualSection,
      ).getByRole('button', {
        name: 'Default',
      });

      expect(defaultButton).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

    it('changes the text size when another option is selected', () => {
      renderSettings();

      const visualSection = getSettingsSection('visual');

      const largeButton = within(
        visualSection,
      ).getAllByRole('button', {
        name: 'Large',
      })[0];

      fireEvent.click(largeButton);

      expect(largeButton).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

    it('changes the interface scale when another option is selected', () => {
      renderSettings();

      const visualSection = getSettingsSection('visual');

      const smallButtons = within(
        visualSection,
      ).getAllByRole('button', {
        name: 'Small',
      });

      fireEvent.click(smallButtons[1]);

      expect(smallButtons[1]).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });
  });

  // =========================================
  // ACCESSIBILITY SETTINGS
  // =========================================

  describe('Accessibility settings', () => {
    it('displays the Reduced Motion switch', () => {
      renderSettings();

      expect(
        screen.getByRole('switch', {
          name: 'Reduced Motion',
        }),
      ).toBeInTheDocument();
    });

    it('displays the High Contrast switch', () => {
      renderSettings();

      expect(
        screen.getByRole('switch', {
          name: 'High Contrast',
        }),
      ).toBeInTheDocument();
    });

    it('displays the Colour-blind Friendly switch', () => {
      renderSettings();

      expect(
        screen.getByRole('switch', {
          name: 'Colour-blind Friendly',
        }),
      ).toBeInTheDocument();
    });

    it('has accessibility options disabled by default', () => {
      renderSettings();

      expect(
        screen.getByRole('switch', {
          name: 'Reduced Motion',
        }),
      ).toHaveAttribute('aria-checked', 'false');

      expect(
        screen.getByRole('switch', {
          name: 'High Contrast',
        }),
      ).toHaveAttribute('aria-checked', 'false');

      expect(
        screen.getByRole('switch', {
          name: 'Colour-blind Friendly',
        }),
      ).toHaveAttribute('aria-checked', 'false');
    });

    it('toggles Reduced Motion', () => {
      renderSettings();

      const toggle = screen.getByRole('switch', {
        name: 'Reduced Motion',
      });

      fireEvent.click(toggle);

      expect(toggle).toHaveAttribute(
        'aria-checked',
        'true',
      );
    });

    it('toggles High Contrast', () => {
      renderSettings();

      const toggle = screen.getByRole('switch', {
        name: 'High Contrast',
      });

      fireEvent.click(toggle);

      expect(toggle).toHaveAttribute(
        'aria-checked',
        'true',
      );
    });

    it('toggles Colour-blind Friendly', () => {
      renderSettings();

      const toggle = screen.getByRole('switch', {
        name: 'Colour-blind Friendly',
      });

      fireEvent.click(toggle);

      expect(toggle).toHaveAttribute(
        'aria-checked',
        'true',
      );
    });
  });

  // =========================================
  // MAP SETTINGS
  // =========================================

  describe('Map settings', () => {
    it('displays the Telemetry Size setting', () => {
      renderSettings();

      expect(
        screen.getByText('Telemetry Size'),
      ).toBeInTheDocument();
    });

    it('displays the Satellite Icon Size setting', () => {
      renderSettings();

      expect(
        screen.getByText('Satellite Icon Size'),
      ).toBeInTheDocument();
    });

    it('uses the default telemetry size initially', () => {
      renderSettings();

      const mapSection = getSettingsSection('map');

      const defaultButton = within(
        mapSection,
      ).getByRole('button', {
        name: 'Default',
      });

      expect(defaultButton).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

    it('changes the telemetry size', () => {
      renderSettings();

      const mapSection = getSettingsSection('map');

      const compactButton = within(
        mapSection,
      ).getByRole('button', {
        name: 'Compact',
      });

      fireEvent.click(compactButton);

      expect(compactButton).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

    it('changes the satellite icon size', () => {
      renderSettings();

      const mapSection = getSettingsSection('map');

      const largeButton = within(
        mapSection,
      ).getAllByRole('button', {
        name: 'Large',
      })[0];

      fireEvent.click(largeButton);

      expect(largeButton).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });
  });

  // =========================================
  // BEACON NOTIFICATION SETTINGS
  // =========================================

  describe('Beacon notification settings', () => {
    it('allows an individual Beacon notification preference to be disabled', async () => {
      renderSettings();

      const toggle = await getBeaconSwitch(
        'BEACON-ALPHA',
      );

      expect(toggle).toHaveAttribute(
        'aria-checked',
        'true',
      );

      fireEvent.click(toggle);

      expect(toggle).toHaveAttribute(
        'aria-checked',
        'false',
      );
    });

    it('allows an individual Beacon notification preference to be enabled again', async () => {
      renderSettings({
        notificationEnabledByBeacon: {
          [BEACON_ALPHA_UID]: false,
        },
      });

      const toggle = await getBeaconSwitch(
        'BEACON-ALPHA',
      );

      fireEvent.click(toggle);

      expect(toggle).toHaveAttribute(
        'aria-checked',
        'true',
      );
    });

    it('displays the Select All button', () => {
      renderSettings();

      expect(
        screen.getByRole('button', {
          name: /^SELECT ALL$/,
        }),
      ).toBeInTheDocument();
    });

    it('displays the Deselect All button', () => {
      renderSettings();

      expect(
        screen.getByRole('button', {
          name: /^DESELECT ALL$/,
        }),
      ).toBeInTheDocument();
    });

    it('enables all Beacon notifications when Select All is clicked', async () => {
      renderSettings();

      await getBeaconSwitch('BEACON-ALPHA');

      fireEvent.click(
        screen.getByRole('button', {
          name: /^SELECT ALL$/,
        }),
      );

      for (const alias of [
        'BEACON-ALPHA',
        'BEACON-BETA',
        'BEACON-GAMMA',
      ]) {
        expect(
          await getBeaconSwitch(alias),
        ).toHaveAttribute('aria-checked', 'true');
      }
    });

    it('disables all Beacon notifications when Deselect All is clicked', async () => {
      renderSettings();

      await getBeaconSwitch('BEACON-ALPHA');

      fireEvent.click(
        screen.getByRole('button', {
          name: /^DESELECT ALL$/,
        }),
      );

      for (const alias of [
        'BEACON-ALPHA',
        'BEACON-BETA',
        'BEACON-GAMMA',
      ]) {
        expect(
          await getBeaconSwitch(alias),
        ).toHaveAttribute('aria-checked', 'false');
      }
    });
  });

  // =========================================
  // NOTIFICATION FILTERING
  // =========================================

  describe('Notification filtering', () => {
    it('provides a Team filter', () => {
      renderSettings();

      expect(
        screen.getByRole('combobox', {
          name: 'Filter notification settings by Team',
        }),
      ).toBeInTheDocument();
    });

    it('provides a Satellite filter', () => {
      renderSettings();

      expect(
        screen.getByRole('combobox', {
          name: 'Filter notification settings by Satellite',
        }),
      ).toBeInTheDocument();
    });

    it('filters Beacon settings by Team', async () => {
      renderSettings();

      await getBeaconSwitch('BEACON-ALPHA');

      fireEvent.change(
        screen.getByRole('combobox', {
          name: 'Filter notification settings by Team',
        }),
        {
          target: {
            value: 'team-001',
          },
        },
      );

      expect(
        screen.getByRole('switch', {
          name: 'Notifications for BEACON-ALPHA',
        }),
      ).toBeInTheDocument();

      expect(
        screen.getByRole('switch', {
          name: 'Notifications for BEACON-BETA',
        }),
      ).toBeInTheDocument();

      expect(
        screen.queryByRole('switch', {
          name: 'Notifications for BEACON-GAMMA',
        }),
      ).not.toBeInTheDocument();
    });

    it('filters Beacon settings by Satellite', async () => {
      renderSettings();

      await getBeaconSwitch('BEACON-ALPHA');

      fireEvent.change(
        screen.getByRole('combobox', {
          name: 'Filter notification settings by Satellite',
        }),
        {
          target: {
            value: 'satellite-001',
          },
        },
      );

      expect(
        screen.getByRole('switch', {
          name: 'Notifications for BEACON-ALPHA',
        }),
      ).toBeInTheDocument();

      expect(
        screen.queryByRole('switch', {
          name: 'Notifications for BEACON-BETA',
        }),
      ).not.toBeInTheDocument();
    });
  });

  // =========================================
  // NOTIFICATION CONFIGURATION
  // =========================================

  describe('Notification configuration', () => {
    it('displays the Notification duration setting', () => {
      renderSettings();

      expect(
        screen.getByRole('combobox', {
          name: 'Notification duration',
        }),
      ).toBeInTheDocument();
    });

    it('displays the Notification position setting', () => {
      renderSettings();

      expect(
        screen.getByRole('combobox', {
          name: 'Notification position',
        }),
      ).toBeInTheDocument();
    });

    it('uses three seconds as the default notification duration', () => {
      renderSettings();

      expect(
        screen.getByRole('combobox', {
          name: 'Notification duration',
        }),
      ).toHaveValue('3');
    });

    it('allows the notification duration to be changed', () => {
      renderSettings();

      const durationSelect = screen.getByRole(
        'combobox',
        {
          name: 'Notification duration',
        },
      );

      fireEvent.change(durationSelect, {
        target: {
          value: '10',
        },
      });

      expect(durationSelect).toHaveValue('10');
    });

    it('allows notifications to remain until dismissed', () => {
      renderSettings();

      const durationSelect = screen.getByRole(
        'combobox',
        {
          name: 'Notification duration',
        },
      );

      fireEvent.change(durationSelect, {
        target: {
          value: '0',
        },
      });

      expect(durationSelect).toHaveValue('0');
    });

    it('uses top-right as the default notification position', () => {
      renderSettings();

      expect(
        screen.getByRole('combobox', {
          name: 'Notification position',
        }),
      ).toHaveValue('top-right');
    });

    it('allows the notification position to be changed', () => {
      renderSettings();

      const positionSelect = screen.getByRole(
        'combobox',
        {
          name: 'Notification position',
        },
      );

      fireEvent.change(positionSelect, {
        target: {
          value: 'bottom-left',
        },
      });

      expect(positionSelect).toHaveValue(
        'bottom-left',
      );
    });
  });

  // =========================================
  // SAVING SETTINGS
  // =========================================

  describe('Saving settings', () => {
    it('saves changed settings to localStorage when Save All is clicked', () => {
      renderSettings();

      fireEvent.click(
        screen.getByRole('switch', {
          name: 'Reduced Motion',
        }),
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Save All',
        }),
      );

      expect(
        getStoredSettings().accessibility.reducedMotion,
      ).toBe(true);
    });

    it('saves visual settings to localStorage', () => {
      renderSettings();

      const visualSection = getSettingsSection('visual');

      const largeButton = within(
        visualSection,
      ).getAllByRole('button', {
        name: 'Large',
      })[0];

      fireEvent.click(largeButton);

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Save All',
        }),
      );

      expect(
        getStoredSettings().visual.textSize,
      ).toBe('large');
    });

    it('saves map settings to localStorage', () => {
      renderSettings();

      const mapSection = getSettingsSection('map');

      const compactButton = within(
        mapSection,
      ).getByRole('button', {
        name: 'Compact',
      });

      fireEvent.click(compactButton);

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Save All',
        }),
      );

      expect(
        getStoredSettings().map.telemetrySize,
      ).toBe('compact');
    });

    it('saves individual Beacon notification preferences', async () => {
      const onSaveNotificationSettings = vi.fn();

      renderSettings({
        onSaveNotificationSettings,
      });

      const toggle = await getBeaconSwitch(
        'BEACON-ALPHA',
      );

      fireEvent.click(toggle);

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Save All',
        }),
      );

      expect(
        onSaveNotificationSettings,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          [BEACON_ALPHA_UID]: false,
        }),
      );

      expect(
        getStoredSettings().notifications.enabledByBeacon[
          BEACON_ALPHA_UID
        ],
      ).toBe(false);
    });

    it('does not throw when the notification save callback is not provided', () => {
      expect(() => {
        renderSettings();
      }).not.toThrow();
    });

    it('does not save changed settings before Save All is clicked', () => {
      saveTestSettings(createSettings());

      renderSettings();

      fireEvent.click(
        screen.getByRole('switch', {
          name: 'Reduced Motion',
        }),
      );

      expect(
        getStoredSettings().accessibility.reducedMotion,
      ).toBe(false);
    });
  });

  // =========================================
  // RESTORING DEFAULT SETTINGS
  // =========================================

  describe('Restoring defaults', () => {
    it('restores all settings to their default values in the interface', () => {
      saveTestSettings(
        createSettings({
          accessibility: {
            reducedMotion: true,
            highContrast: true,
            colourBlindFriendly: true,
          },
        }),
      );

      renderSettings();

      const reducedMotion = screen.getByRole(
        'switch',
        {
          name: 'Reduced Motion',
        },
      );

      expect(reducedMotion).toHaveAttribute(
        'aria-checked',
        'true',
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Restore All Defaults',
        }),
      );

      expect(reducedMotion).toHaveAttribute(
        'aria-checked',
        'false',
      );
    });

    it('does not persist restored defaults until Save All is clicked', () => {
      saveTestSettings(
        createSettings({
          accessibility: {
            reducedMotion: true,
            highContrast: true,
            colourBlindFriendly: false,
          },
        }),
      );

      renderSettings();

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Restore All Defaults',
        }),
      );

      expect(
        getStoredSettings().accessibility.reducedMotion,
      ).toBe(true);
    });

    it('persists restored defaults after Save All is clicked', () => {
      saveTestSettings(
        createSettings({
          accessibility: {
            reducedMotion: true,
            highContrast: true,
            colourBlindFriendly: false,
          },
        }),
      );

      renderSettings();

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Restore All Defaults',
        }),
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Save All',
        }),
      );

      expect(
        getStoredSettings().accessibility.reducedMotion,
      ).toBe(false);

      expect(
        getStoredSettings().accessibility.highContrast,
      ).toBe(false);
    });

    it('restores Beacon notification preferences to enabled', async () => {
      renderSettings({
        notificationEnabledByBeacon: {
          [BEACON_ALPHA_UID]: false,
          [BEACON_BETA_UID]: false,
        },
      });

      const alphaSwitch = await getBeaconSwitch(
        'BEACON-ALPHA',
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Restore All Defaults',
        }),
      );

      expect(alphaSwitch).toHaveAttribute(
        'aria-checked',
        'true',
      );
    });
  });

  // =========================================
  // ACCESSIBILITY AND DOCUMENT SETTINGS
  // =========================================

  describe('Accessibility and document settings', () => {
    it('applies the default appearance to the document', async () => {
      renderSettings();

      await waitFor(() => {
        expect(
          document.documentElement.dataset.dashboardAppearance,
        ).toBe('dark');
      });
    });

    it('applies High Contrast to the document after saving', async () => {
      renderSettings();

      fireEvent.click(
        screen.getByRole('switch', {
          name: 'High Contrast',
        }),
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Save All',
        }),
      );

      await waitFor(() => {
        expect(
          document.documentElement.dataset.dashboardHighContrast,
        ).toBe('true');
      });
    });

    it('applies Reduced Motion to the document after saving', async () => {
      renderSettings();

      fireEvent.click(
        screen.getByRole('switch', {
          name: 'Reduced Motion',
        }),
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Save All',
        }),
      );

      await waitFor(() => {
        expect(
          document.documentElement.dataset.dashboardReduceAnimations,
        ).toBe('true');
      });
    });

    it('applies the selected notification position to the document after saving', async () => {
      renderSettings();

      fireEvent.change(
        screen.getByRole('combobox', {
          name: 'Notification position',
        }),
        {
          target: {
            value: 'bottom-left',
          },
        },
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Save All',
        }),
      );

      await waitFor(() => {
        expect(
          document.documentElement.dataset.dashboardNotificationPosition,
        ).toBe('bottom-left');
      });
    });
  });
});
