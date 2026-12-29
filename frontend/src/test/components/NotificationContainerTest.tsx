
/**
 * NotificationContainerTest.tsx
 *
 * Tests floating notification rendering, Beacon information,
 * notification ordering, interactions, automatic dismissal,
 * notification positioning and accessibility.
 */

import {
  act,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import NotificationContainer from '../../components/NotificationContainer';

import type { NotificationItem } from '../../components/NotificationContainer';

import {
  DashboardSettingsProvider,
  DASHBOARD_SETTINGS_STORAGE_KEY,
  DEFAULT_DASHBOARD_SETTINGS,
  type DashboardSettings,
} from '../../Context/DashboardSettingsContext';

// =========================================
// FIXTURES
// =========================================

const BEACON_UID = 'beacon-001';
const BEACON_ALIAS = 'TEST-BEACON';

const MESSAGE_UID_001 = 'message-001';
const MESSAGE_UID_002 = 'message-002';
const MESSAGE_UID_003 = 'message-003';

const notificationFixture: NotificationItem = {
  messageUid: MESSAGE_UID_001,
  beaconUid: BEACON_UID,
  beaconAlias: BEACON_ALIAS,
  createdAt: '2026-12-30T10:00:00.000Z',
};

const secondNotificationFixture: NotificationItem = {
  messageUid: MESSAGE_UID_002,
  beaconUid: BEACON_UID,
  beaconAlias: 'BEACON-BETA',
  createdAt: '2026-12-30T10:01:00.000Z',
};

const thirdNotificationFixture: NotificationItem = {
  messageUid: MESSAGE_UID_003,
  beaconUid: 'beacon-003',
  beaconAlias: 'BEACON-GAMMA',
  createdAt: '2026-12-30T10:02:00.000Z',
};

const notificationFixtures: NotificationItem[] = [
  notificationFixture,
  secondNotificationFixture,
  thirdNotificationFixture,
];

// =========================================
// SETTINGS HELPERS
// =========================================

const DEFAULT_SETTINGS_NOTIFICATIONS =
  DEFAULT_DASHBOARD_SETTINGS.notifications;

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
      ...DEFAULT_SETTINGS_NOTIFICATIONS,
      ...overrides.notifications,

      enabledByBeacon: {
        ...DEFAULT_SETTINGS_NOTIFICATIONS.enabledByBeacon,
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

// =========================================
// RENDER HELPERS
// =========================================

function renderNotificationContainer(
  options: {
    notifications?: NotificationItem[];
    duration?: number;
    position?:
      | 'top-right'
      | 'top-left'
      | 'bottom-right'
      | 'bottom-left';
    onDismiss?: (messageUid: string) => void;
    onClearAll?: () => void;
    onOpen?: (notification: NotificationItem) => void;
  } = {},
) {
  const onDismiss = options.onDismiss || vi.fn();
  const onClearAll = options.onClearAll || vi.fn();
  const onOpen = options.onOpen || vi.fn();

  const notifications =
    options.notifications ?? notificationFixtures;

  const settings = createSettings({
    notifications: {
      ...DEFAULT_SETTINGS_NOTIFICATIONS,
      duration: options.duration ?? 3,
      position: options.position ?? 'top-right',
    },
  });

  saveTestSettings(settings);

  const rendered = render(
    <DashboardSettingsProvider>
      <NotificationContainer
        notifications={notifications}
        onDismiss={onDismiss}
        onClearAll={onClearAll}
        onOpen={onOpen}
      />
    </DashboardSettingsProvider>,
  );

  return {
    ...rendered,
    onDismiss,
    onClearAll,
    onOpen,
  };
}

// =========================================
// TESTS
// =========================================

describe('NotificationContainer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  // =========================================
  // INITIAL RENDERING
  // =========================================

  describe('Initial rendering', () => {
    it('renders the notification container', () => {
      renderNotificationContainer();

      expect(
        screen.getByRole('region', {
          name: 'Incoming message notifications',
        }),
      ).toBeInTheDocument();
    });

    it('displays the notification heading', () => {
      renderNotificationContainer();

      expect(
        screen.getByText('Notifications'),
      ).toBeInTheDocument();
    });

    it('displays the current notification count', () => {
      renderNotificationContainer();

      expect(
        screen.getByText('3'),
      ).toBeInTheDocument();
    });

    it('displays the correct number of notification cards', () => {
      renderNotificationContainer();

      expect(
        document.querySelectorAll('.notification-card'),
      ).toHaveLength(3);
    });

    it('does not render the container when there are no notifications', () => {
      renderNotificationContainer({
        notifications: [],
      });

      expect(
        screen.queryByRole('region', {
          name: 'Incoming message notifications',
        }),
      ).not.toBeInTheDocument();
    });

    it('does not display the notification heading when empty', () => {
      renderNotificationContainer({
        notifications: [],
      });

      expect(
        screen.queryByText('Notifications'),
      ).not.toBeInTheDocument();
    });

    it('does not display the Clear All button when there are no notifications', () => {
      renderNotificationContainer({
        notifications: [],
      });

      expect(
        screen.queryByRole('button', {
          name: 'Clear all floating notifications',
        }),
      ).not.toBeInTheDocument();
    });

    it('displays a single notification correctly', () => {
      renderNotificationContainer({
        notifications: [notificationFixture],
      });

      expect(
        screen.getByText('Notifications'),
      ).toBeInTheDocument();

      expect(
        screen.getByText('1'),
      ).toBeInTheDocument();

      expect(
        screen.getByText(BEACON_ALIAS),
      ).toBeInTheDocument();
    });
  });

  // =========================================
  // NOTIFICATION INFORMATION
  // =========================================

  describe('Notification information', () => {
    it('displays the incoming message title', () => {
      renderNotificationContainer({
        notifications: [notificationFixture],
      });

      expect(
        screen.getByText('Incoming satellite message'),
      ).toBeInTheDocument();
    });

    it('displays the Beacon alias', () => {
      renderNotificationContainer({
        notifications: [notificationFixture],
      });

      const description = document.querySelector(
        '.notification-card__description',
      );

      expect(description).toHaveTextContent(
        `A new message has been received from Beacon ${BEACON_ALIAS}.`,
      );
    });

    it('displays the Beacon UID when no alias is available', () => {
      const notification = {
        ...notificationFixture,
        beaconAlias: null,
      };

      renderNotificationContainer({
        notifications: [notification],
      });

      const description = document.querySelector(
        '.notification-card__description',
      );

      expect(description).toHaveTextContent(
        `A new message has been received from Beacon ${BEACON_UID}.`,
      );
    });

    it('uses the Beacon UID in the notification open button label when no alias exists', () => {
      const notification = {
        ...notificationFixture,
        beaconAlias: null,
      };

      renderNotificationContainer({
        notifications: [notification],
      });

      expect(
        screen.getByRole('button', {
          name: `Open incoming message from Beacon ${BEACON_UID}`,
        }),
      ).toBeInTheDocument();
    });

    it('displays the Beacon alias in the notification open button label', () => {
      renderNotificationContainer({
        notifications: [notificationFixture],
      });

      expect(
        screen.getByRole('button', {
          name: `Open incoming message from Beacon ${BEACON_ALIAS}`,
        }),
      ).toBeInTheDocument();
    });

    it('displays the formatted notification time', () => {
      const notification = {
        ...notificationFixture,
        createdAt: '2026-12-30T10:00:00.000Z',
      };

      renderNotificationContainer({
        notifications: [notification],
      });

      const expectedTime = new Date(
        notification.createdAt,
      ).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });

      expect(
        screen.getByText(expectedTime),
      ).toBeInTheDocument();
    });

    it('does not display a time when the timestamp is invalid', () => {
      const notification = {
        ...notificationFixture,
        createdAt: 'invalid-date',
      };

      renderNotificationContainer({
        notifications: [notification],
      });

      const card = document.querySelector(
        '.notification-card',
      );

      expect(card).toBeInTheDocument();

      expect(
        card?.querySelector('.notification-card__time'),
      ).toHaveTextContent('');
    });

    it('renders multiple notifications with their respective Beacon information', () => {
      renderNotificationContainer();

      expect(
        screen.getByText('BEACON-BETA'),
      ).toBeInTheDocument();

      expect(
        screen.getByText('BEACON-GAMMA'),
      ).toBeInTheDocument();
    });
  });

  // =========================================
  // NOTIFICATION ORDERING
  // =========================================

  describe('Notification ordering', () => {
    it('displays the newest notification first', () => {
      renderNotificationContainer({
        notifications: notificationFixtures,
      });

      const cards = document.querySelectorAll(
        '.notification-card',
      );

      expect(cards).toHaveLength(3);

      expect(cards[0]).toHaveTextContent('BEACON-GAMMA');
      expect(cards[1]).toHaveTextContent('BEACON-BETA');
      expect(cards[2]).toHaveTextContent('TEST-BEACON');
    });

    it('sorts notifications independently of their original array order', () => {
      renderNotificationContainer({
        notifications: [
          thirdNotificationFixture,
          notificationFixture,
          secondNotificationFixture,
        ],
      });

      const cards = document.querySelectorAll(
        '.notification-card',
      );

      expect(cards).toHaveLength(3);

      expect(cards[0]).toHaveTextContent('BEACON-GAMMA');
      expect(cards[1]).toHaveTextContent('BEACON-BETA');
      expect(cards[2]).toHaveTextContent('TEST-BEACON');
    });

    it('does not remove notifications with invalid timestamps', () => {
      const invalidNotification = {
        ...notificationFixture,
        messageUid: 'invalid-message',
        beaconAlias: 'INVALID-BEACON',
        createdAt: 'invalid-date',
      };

      renderNotificationContainer({
        notifications: [
          notificationFixture,
          invalidNotification,
          secondNotificationFixture,
        ],
      });

      expect(
        document.querySelectorAll('.notification-card'),
      ).toHaveLength(3);

      expect(
        screen.getByText('INVALID-BEACON'),
      ).toBeInTheDocument();
    });
  });

  // =========================================
  // NOTIFICATION DISMISSAL
  // =========================================

  describe('Individual dismissal', () => {
    it('displays a dismiss button for each notification', () => {
      renderNotificationContainer();

      expect(
        screen.getByRole('button', {
          name: 'Dismiss notification from Beacon TEST-BEACON',
        }),
      ).toBeInTheDocument();

      expect(
        screen.getByRole('button', {
          name: 'Dismiss notification from Beacon BEACON-BETA',
        }),
      ).toBeInTheDocument();

      expect(
        screen.getByRole('button', {
          name: 'Dismiss notification from Beacon BEACON-GAMMA',
        }),
      ).toBeInTheDocument();
    });

    it('calls onDismiss with the correct message UID', () => {
      const onDismiss = vi.fn();

      renderNotificationContainer({
        notifications: [notificationFixture],
        onDismiss,
      });

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Dismiss notification from Beacon TEST-BEACON',
        }),
      );

      expect(onDismiss).toHaveBeenCalledTimes(1);

      expect(onDismiss).toHaveBeenCalledWith(
        MESSAGE_UID_001,
      );
    });

    it('does not dismiss another notification when one is dismissed', () => {
      const onDismiss = vi.fn();

      renderNotificationContainer({
        notifications: notificationFixtures,
        onDismiss,
      });

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Dismiss notification from Beacon BEACON-BETA',
        }),
      );

      expect(onDismiss).toHaveBeenCalledTimes(1);

      expect(onDismiss).toHaveBeenCalledWith(
        MESSAGE_UID_002,
      );
    });

    it('does not call onDismiss when the notification card is opened', () => {
      const onDismiss = vi.fn();

      renderNotificationContainer({
        notifications: [notificationFixture],
        onDismiss,
      });

      fireEvent.click(
        screen.getByRole('button', {
          name: `Open incoming message from Beacon ${BEACON_ALIAS}`,
        }),
      );

      expect(onDismiss).not.toHaveBeenCalled();
    });
  });

  // =========================================
  // CLEAR ALL
  // =========================================

  describe('Clear All', () => {
    it('displays the Clear All button', () => {
      renderNotificationContainer();

      expect(
        screen.getByRole('button', {
          name: 'Clear all floating notifications',
        }),
      ).toBeInTheDocument();
    });

    it('calls onClearAll when Clear All is clicked', () => {
      const onClearAll = vi.fn();

      renderNotificationContainer({
        onClearAll,
      });

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Clear all floating notifications',
        }),
      );

      expect(onClearAll).toHaveBeenCalledTimes(1);
    });

    it('does not call individual dismissal callbacks when Clear All is clicked', () => {
      const onDismiss = vi.fn();
      const onClearAll = vi.fn();

      renderNotificationContainer({
        onDismiss,
        onClearAll,
      });

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Clear all floating notifications',
        }),
      );

      expect(onClearAll).toHaveBeenCalledTimes(1);

      expect(onDismiss).not.toHaveBeenCalled();
    });
  });

  // =========================================
  // OPEN NOTIFICATIONS
  // =========================================

  describe('Opening notifications', () => {
    it('opens a notification when its card button is clicked', () => {
      const onOpen = vi.fn();

      renderNotificationContainer({
        notifications: [notificationFixture],
        onOpen,
      });

      fireEvent.click(
        screen.getByRole('button', {
          name: `Open incoming message from Beacon ${BEACON_ALIAS}`,
        }),
      );

      expect(onOpen).toHaveBeenCalledTimes(1);

      expect(onOpen).toHaveBeenCalledWith(
        notificationFixture,
      );
    });

    it('passes the correct notification when opening a specific card', () => {
      const onOpen = vi.fn();

      renderNotificationContainer({
        notifications: notificationFixtures,
        onOpen,
      });

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Open incoming message from Beacon BEACON-BETA',
        }),
      );

      expect(onOpen).toHaveBeenCalledWith(
        secondNotificationFixture,
      );
    });

    it('does not call onOpen when the dismiss button is clicked', () => {
      const onOpen = vi.fn();

      renderNotificationContainer({
        notifications: [notificationFixture],
        onOpen,
      });

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Dismiss notification from Beacon TEST-BEACON',
        }),
      );

      expect(onOpen).not.toHaveBeenCalled();
    });
  });

  // =========================================
  // AUTOMATIC DISMISSAL
  // =========================================

  describe('Automatic dismissal', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    it('automatically dismisses a notification after its configured duration', () => {
      const onDismiss = vi.fn();

      renderNotificationContainer({
        notifications: [notificationFixture],
        duration: 3,
        onDismiss,
      });

      expect(onDismiss).not.toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(3000);
      });

      expect(onDismiss).toHaveBeenCalledTimes(1);

      expect(onDismiss).toHaveBeenCalledWith(
        MESSAGE_UID_001,
      );
    });

    it('does not automatically dismiss a notification before its configured duration', () => {
      const onDismiss = vi.fn();

      renderNotificationContainer({
        notifications: [notificationFixture],
        duration: 3,
        onDismiss,
      });

      act(() => {
        vi.advanceTimersByTime(2000);
      });

      expect(onDismiss).not.toHaveBeenCalled();
    });

    it('uses the configured notification duration', () => {
      const onDismiss = vi.fn();

      renderNotificationContainer({
        notifications: [notificationFixture],
        duration: 5,
        onDismiss,
      });

      act(() => {
        vi.advanceTimersByTime(3000);
      });

      expect(onDismiss).not.toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(2000);
      });

      expect(onDismiss).toHaveBeenCalledWith(
        MESSAGE_UID_001,
      );
    });

    it('does not automatically dismiss notifications when duration is zero', () => {
      const onDismiss = vi.fn();

      renderNotificationContainer({
        notifications: [notificationFixture],
        duration: 0,
        onDismiss,
      });

      act(() => {
        vi.advanceTimersByTime(10000);
      });

      expect(onDismiss).not.toHaveBeenCalled();
    });

    it('starts the fade animation before automatic dismissal', () => {
      const onDismiss = vi.fn();

      renderNotificationContainer({
        notifications: [notificationFixture],
        duration: 3,
        onDismiss,
      });

      const card = document.querySelector(
        '.notification-card',
      ) as HTMLElement;

      expect(card).toBeInTheDocument();

      expect(card.style.opacity).not.toBe('0');

      act(() => {
        vi.advanceTimersByTime(2600);
      });

      expect(card.style.opacity).toBe('0');

      expect(card.style.transform).toBe(
        'translateX(12px)',
      );

      expect(onDismiss).not.toHaveBeenCalled();
    });

    it('automatically dismisses after the fade period completes', () => {
      const onDismiss = vi.fn();

      renderNotificationContainer({
        notifications: [notificationFixture],
        duration: 3,
        onDismiss,
      });

      act(() => {
        vi.advanceTimersByTime(2600);
      });

      expect(onDismiss).not.toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(400);
      });

      expect(onDismiss).toHaveBeenCalledWith(
        MESSAGE_UID_001,
      );
    });

    it('cleans up automatic dismissal timers when unmounted', () => {
      const onDismiss = vi.fn();

      const { unmount } = renderNotificationContainer({
        notifications: [notificationFixture],
        duration: 3,
        onDismiss,
      });

      unmount();

      act(() => {
        vi.advanceTimersByTime(5000);
      });

      expect(onDismiss).not.toHaveBeenCalled();
    });

    it('cleans up fade timers when unmounted', () => {
      const onDismiss = vi.fn();

      const { unmount } = renderNotificationContainer({
        notifications: [notificationFixture],
        duration: 3,
        onDismiss,
      });

      unmount();

      act(() => {
        vi.advanceTimersByTime(5000);
      });

      expect(onDismiss).not.toHaveBeenCalled();
    });
  });

  // =========================================
  // NOTIFICATION POSITIONING
  // =========================================

  describe('Notification positioning', () => {
    it('uses top-right positioning by default', () => {
      renderNotificationContainer({
        notifications: [notificationFixture],
      });

      const container = document.querySelector(
        '.notification-container',
      ) as HTMLElement;

      expect(container.style.top).toBe('24px');
      expect(container.style.right).toBe('24px');
      expect(container.style.bottom).toBe('auto');
      expect(container.style.left).toBe('auto');
    });

    it('positions notifications in the top-right corner', () => {
      renderNotificationContainer({
        notifications: [notificationFixture],
        position: 'top-right',
      });

      const container = document.querySelector(
        '.notification-container',
      ) as HTMLElement;

      expect(container.style.top).toBe('24px');
      expect(container.style.right).toBe('24px');
      expect(container.style.bottom).toBe('auto');
      expect(container.style.left).toBe('auto');
    });

    it('positions notifications in the top-left corner', () => {
      renderNotificationContainer({
        notifications: [notificationFixture],
        position: 'top-left',
      });

      const container = document.querySelector(
        '.notification-container',
      ) as HTMLElement;

      expect(container.style.top).toBe('24px');
      expect(container.style.left).toBe('24px');
      expect(container.style.bottom).toBe('auto');
      expect(container.style.right).toBe('auto');
    });

    it('positions notifications in the bottom-right corner', () => {
      renderNotificationContainer({
        notifications: [notificationFixture],
        position: 'bottom-right',
      });

      const container = document.querySelector(
        '.notification-container',
      ) as HTMLElement;

      expect(container.style.bottom).toBe('24px');
      expect(container.style.right).toBe('24px');
      expect(container.style.top).toBe('auto');
      expect(container.style.left).toBe('auto');
    });

    it('positions notifications in the bottom-left corner', () => {
      renderNotificationContainer({
        notifications: [notificationFixture],
        position: 'bottom-left',
      });

      const container = document.querySelector(
        '.notification-container',
      ) as HTMLElement;

      expect(container.style.bottom).toBe('24px');
      expect(container.style.left).toBe('24px');
      expect(container.style.top).toBe('auto');
      expect(container.style.right).toBe('auto');
    });
  });

  // =========================================
  // ACCESSIBILITY
  // =========================================

  describe('Accessibility', () => {
    it('provides an accessible region label', () => {
      renderNotificationContainer();

      expect(
        screen.getByRole('region', {
          name: 'Incoming message notifications',
        }),
      ).toBeInTheDocument();
    });

    it('provides an accessible label for the notification open button', () => {
      renderNotificationContainer({
        notifications: [notificationFixture],
      });

      expect(
        screen.getByRole('button', {
          name: `Open incoming message from Beacon ${BEACON_ALIAS}`,
        }),
      ).toBeInTheDocument();
    });

    it('provides an accessible label for the dismiss button', () => {
      renderNotificationContainer({
        notifications: [notificationFixture],
      });

      expect(
        screen.getByRole('button', {
          name: `Dismiss notification from Beacon ${BEACON_ALIAS}`,
        }),
      ).toBeInTheDocument();
    });

    it('provides an accessible label for the Clear All button', () => {
      renderNotificationContainer();

      expect(
        screen.getByRole('button', {
          name: 'Clear all floating notifications',
        }),
      ).toBeInTheDocument();
    });

    it('uses a polite live region for notification updates', () => {
      renderNotificationContainer();

      const liveRegion = document.querySelector(
        '.notification-container__list',
      );

      expect(liveRegion).toBeInTheDocument();

      expect(liveRegion).toHaveAttribute(
        'aria-live',
        'polite',
      );
    });

    it('announces additions to the notification list', () => {
      renderNotificationContainer();

      const liveRegion = document.querySelector(
        '.notification-container__list',
      );

      expect(liveRegion).toHaveAttribute(
        'aria-relevant',
        'additions',
      );
    });
  });
});
