
import { mount } from 'cypress/react';
import NotificationContainer from '../../../components/NotificationContainer';
import type { NotificationItem } from '../../../components/NotificationContainer';
import {
  DashboardSettingsProvider,
  DASHBOARD_SETTINGS_STORAGE_KEY,
  DEFAULT_DASHBOARD_SETTINGS,
  type DashboardSettings,
} from '../../../Context/DashboardSettingsContext';

// =========================================
// TEST DATA
// =========================================

const BEACON_UID = 'beacon-001';
const BEACON_ALIAS = 'TEST-BEACON';

const MESSAGE_001 = 'message-001';
const MESSAGE_002 = 'message-002';
const MESSAGE_003 = 'message-003';

const createNotification = (
  overrides: Partial<NotificationItem> = {},
): NotificationItem => ({
  messageUid: MESSAGE_001,
  beaconUid: BEACON_UID,
  beaconAlias: BEACON_ALIAS,
  createdAt: '2026-12-29T10:00:00.000Z',
  ...overrides,
});

const NOTIFICATION_001 = createNotification({
  messageUid: MESSAGE_001,
  createdAt: '2026-12-29T10:00:00.000Z',
});

const NOTIFICATION_002 = createNotification({
  messageUid: MESSAGE_002,
  beaconAlias: 'SECOND-BEACON',
  createdAt: '2026-12-29T10:01:00.000Z',
});

const NOTIFICATION_003 = createNotification({
  messageUid: MESSAGE_003,
  beaconAlias: 'THIRD-BEACON',
  createdAt: '2026-12-29T10:02:00.000Z',
});

// =========================================
// SETTINGS HELPERS
// =========================================

const createSettings = (
  overrides: Partial<DashboardSettings> = {},
): DashboardSettings => ({
  ...DEFAULT_DASHBOARD_SETTINGS,
  ...overrides,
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
});

interface MountOptions {
  notifications?: NotificationItem[];
  duration?: number;
  position?: DashboardSettings['notifications']['position'];
  onDismiss?: (messageUid: string) => void;
  onClearAll?: () => void;
  onOpen?: (notification: NotificationItem) => void;
}

const mountNotificationContainer = (
  options: MountOptions = {},
) => {
  const {
    notifications = [NOTIFICATION_001],
    duration = 3,
    position = 'top-right',
    onDismiss = () => {},
    onClearAll = () => {},
    onOpen = () => {},
  } = options;

  const settings = createSettings({
    notifications: {
      ...DEFAULT_DASHBOARD_SETTINGS.notifications,
      duration,
      position,
    },
  });

  window.localStorage.setItem(
    DASHBOARD_SETTINGS_STORAGE_KEY,
    JSON.stringify(settings),
  );

  mount(
    <DashboardSettingsProvider>
      <NotificationContainer
        notifications={notifications}
        onDismiss={onDismiss}
        onClearAll={onClearAll}
        onOpen={onOpen}
      />
    </DashboardSettingsProvider>,
  );
};

// =========================================
// TESTS
// =========================================

describe('NotificationContainer', () => {
  beforeEach(() => {
    cy.clearLocalStorage();
  });

  // =========================================
  // INITIAL RENDERING
  // =========================================

  describe('Initial Rendering', () => {
    it('renders the notification container when notifications exist', () => {
      mountNotificationContainer();

      cy.get('.notification-container')
        .should('exist');
    });

    it('does not render when there are no notifications', () => {
      mountNotificationContainer({
        notifications: [],
      });

      cy.get('.notification-container')
        .should('not.exist');
    });

    it('displays the Notifications heading', () => {
      mountNotificationContainer();

      cy.get('.notification-container__heading')
        .should('be.visible')
        .and('contain.text', 'Notifications');
    });

    it('displays the correct notification count', () => {
      mountNotificationContainer({
        notifications: [
          NOTIFICATION_001,
          NOTIFICATION_002,
          NOTIFICATION_003,
        ],
      });

      cy.get('.notification-container__count')
        .should('have.text', '3');
    });

    it('renders all notification cards', () => {
      mountNotificationContainer({
        notifications: [
          NOTIFICATION_001,
          NOTIFICATION_002,
          NOTIFICATION_003,
        ],
      });

      cy.get('.notification-card')
        .should('have.length', 3);
    });

    it('displays the Clear All button', () => {
      mountNotificationContainer();

      cy.get('.notification-container__clear')
        .should('be.visible')
        .and('contain.text', 'Clear All');
    });
  });

  // =========================================
  // NOTIFICATION INFORMATION
  // =========================================

  describe('Notification Information', () => {
    it('displays the Beacon alias', () => {
      mountNotificationContainer();

      cy.get('.notification-card')
        .should('contain.text', BEACON_ALIAS);
    });

    it('displays the incoming message description', () => {
      mountNotificationContainer();

      cy.get('.notification-card__description')
        .should('be.visible')
        .and(
          'contain.text',
          `A new message has been received from Beacon ${BEACON_ALIAS}.`,
        );
    });

    it('displays the notification time', () => {
      mountNotificationContainer();

      cy.get('.notification-card')
        .find('.notification-card__time')
        .should('exist')
        .and('not.be.empty');
    });

    it('displays the Beacon UID when the Beacon alias is null', () => {
      mountNotificationContainer({
        notifications: [
          createNotification({
            beaconAlias: null,
          }),
        ],
      });

      cy.get('.notification-card')
        .should('exist')
        .and('contain.text', BEACON_UID);
    });
  });

  // =========================================
  // NOTIFICATION ORDERING
  // =========================================

  describe('Notification Ordering', () => {
    it('displays the newest notification first', () => {
      mountNotificationContainer({
        notifications: [
          NOTIFICATION_001,
          NOTIFICATION_003,
          NOTIFICATION_002,
        ],
      });

      cy.get('.notification-card__open')
        .eq(0)
        .should('have.attr', 'aria-label')
        .and('include', 'THIRD-BEACON');

      cy.get('.notification-card__open')
        .eq(1)
        .should('have.attr', 'aria-label')
        .and('include', 'SECOND-BEACON');

      cy.get('.notification-card__open')
        .eq(2)
        .should('have.attr', 'aria-label')
        .and('include', 'TEST-BEACON');
    });

    it('does not change the original notifications array', () => {
      const notifications = [
        NOTIFICATION_001,
        NOTIFICATION_003,
        NOTIFICATION_002,
      ];

      const originalOrder = notifications.map(
        (notification) => notification.messageUid,
      );

      mountNotificationContainer({
        notifications,
      });

      expect(
        notifications.map((notification) => notification.messageUid),
      ).to.deep.equal(originalOrder);
    });
  });

  // =========================================
  // INDIVIDUAL DISMISSAL
  // =========================================

  describe('Individual Dismissal', () => {
    it('calls onDismiss with the correct message UID', () => {
      const onDismiss = cy.stub().as('onDismiss');

      mountNotificationContainer({
        notifications: [NOTIFICATION_001],
        onDismiss,
      });

      cy.get(
        `[aria-label="Dismiss notification from Beacon ${BEACON_ALIAS}"]`,
      ).click();

      cy.get('@onDismiss')
        .should('have.been.calledOnceWith', MESSAGE_001);
    });

    it('calls onDismiss with the UID of the selected notification', () => {
      const onDismiss = cy.stub().as('onDismiss');

      mountNotificationContainer({
        notifications: [
          NOTIFICATION_001,
          NOTIFICATION_002,
        ],
        onDismiss,
      });

      cy.get(
        '[aria-label="Dismiss notification from Beacon SECOND-BEACON"]',
      ).click();

      cy.get('@onDismiss')
        .should('have.been.calledOnceWith', MESSAGE_002);
    });

    it('does not call onClearAll when an individual notification is dismissed', () => {
      const onDismiss = cy.stub().as('onDismiss');
      const onClearAll = cy.stub().as('onClearAll');

      mountNotificationContainer({
        onDismiss,
        onClearAll,
      });

      cy.get(
        `[aria-label="Dismiss notification from Beacon ${BEACON_ALIAS}"]`,
      ).click();

      cy.get('@onDismiss').should('have.been.calledOnce');
      cy.get('@onClearAll').should('not.have.been.called');
    });
  });

  // =========================================
  // CLEAR ALL
  // =========================================

  describe('Clear All', () => {
    it('calls onClearAll when Clear All is clicked', () => {
      const onClearAll = cy.stub().as('onClearAll');

      mountNotificationContainer({
        notifications: [
          NOTIFICATION_001,
          NOTIFICATION_002,
          NOTIFICATION_003,
        ],
        onClearAll,
      });

      cy.get('.notification-container__clear')
        .click();

      cy.get('@onClearAll')
        .should('have.been.calledOnce');
    });

    it('does not call onDismiss for individual notifications when Clear All is clicked', () => {
      const onDismiss = cy.stub().as('onDismiss');
      const onClearAll = cy.stub().as('onClearAll');

      mountNotificationContainer({
        notifications: [
          NOTIFICATION_001,
          NOTIFICATION_002,
        ],
        onDismiss,
        onClearAll,
      });

      cy.get('.notification-container__clear')
        .click();

      cy.get('@onClearAll').should('have.been.calledOnce');
      cy.get('@onDismiss').should('not.have.been.called');
    });
  });

  // =========================================
  // OPENING NOTIFICATIONS
  // =========================================

  describe('Opening Notifications', () => {
    it('calls onOpen with the selected notification', () => {
      const onOpen = cy.stub().as('onOpen');

      mountNotificationContainer({
        notifications: [NOTIFICATION_001],
        onOpen,
      });

      cy.get(
        `[aria-label="Open incoming message from Beacon ${BEACON_ALIAS}"]`,
      ).click();

      cy.get('@onOpen')
        .should('have.been.calledOnce');

      cy.get('@onOpen')
        .its('firstCall.args.0')
        .should('deep.equal', NOTIFICATION_001);
    });

    it('passes the correct notification when multiple notifications exist', () => {
      const onOpen = cy.stub().as('onOpen');

      mountNotificationContainer({
        notifications: [
          NOTIFICATION_001,
          NOTIFICATION_002,
        ],
        onOpen,
      });

      cy.get(
        '[aria-label="Open incoming message from Beacon SECOND-BEACON"]',
      ).click();

      cy.get('@onOpen')
        .its('firstCall.args.0')
        .should('deep.equal', NOTIFICATION_002);
    });

    it('does not call onDismiss when a notification is opened', () => {
      const onOpen = cy.stub().as('onOpen');
      const onDismiss = cy.stub().as('onDismiss');

      mountNotificationContainer({
        onOpen,
        onDismiss,
      });

      cy.get(
        `[aria-label="Open incoming message from Beacon ${BEACON_ALIAS}"]`,
      ).click();

      cy.get('@onOpen').should('have.been.calledOnce');
      cy.get('@onDismiss').should('not.have.been.called');
    });
  });

  // =========================================
  // AUTOMATIC DISMISSAL
  // =========================================

  describe('Automatic Dismissal', () => {
    it('automatically dismisses a notification after its configured duration', () => {
      const onDismiss = cy.stub().as('onDismiss');

      mountNotificationContainer({
        duration: 3,
        onDismiss,
      });

      cy.get('.notification-card').should('exist');

      cy.wait(3500);

      cy.get('@onDismiss')
        .should('have.been.calledOnceWith', MESSAGE_001);
    });

    it('does not dismiss before the configured duration', () => {
      const onDismiss = cy.stub().as('onDismiss');

      mountNotificationContainer({
        duration: 3,
        onDismiss,
      });

      cy.wait(1500);

      cy.get('@onDismiss')
        .should('not.have.been.called');
    });

    it('uses the configured notification duration', () => {
      const onDismiss = cy.stub().as('onDismiss');

      mountNotificationContainer({
        duration: 5,
        onDismiss,
      });

      cy.wait(3000);

      cy.get('@onDismiss')
        .should('not.have.been.called');

      cy.wait(2500);

      cy.get('@onDismiss')
        .should('have.been.calledOnceWith', MESSAGE_001);
    });

    it('does not automatically dismiss when duration is zero', () => {
      const onDismiss = cy.stub().as('onDismiss');

      mountNotificationContainer({
        duration: 0,
        onDismiss,
      });

      cy.wait(1500);

      cy.get('@onDismiss')
        .should('not.have.been.called');
    });
  });

  // =========================================
  // POSITIONING
  // =========================================

  describe('Positioning', () => {
    it('positions notifications in the top-right by default', () => {
      mountNotificationContainer();

      cy.get('.notification-container')
        .should('have.css', 'top', '24px')
        .and('have.css', 'right', '24px');
    });

    it('positions notifications in the top-left', () => {
      mountNotificationContainer({
        position: 'top-left',
      });

      cy.get('.notification-container')
        .should('have.css', 'top', '24px')
        .and('have.css', 'left', '24px');
    });

    it('positions notifications in the bottom-right', () => {
      mountNotificationContainer({
        position: 'bottom-right',
      });

      cy.get('.notification-container')
        .should('have.css', 'bottom', '24px')
        .and('have.css', 'right', '24px');
    });

    it('positions notifications in the bottom-left', () => {
      mountNotificationContainer({
        position: 'bottom-left',
      });

      cy.get('.notification-container')
        .should('have.css', 'bottom', '24px')
        .and('have.css', 'left', '24px');
    });
  });

  // =========================================
  // ACCESSIBILITY
  // =========================================

  describe('Accessibility', () => {
    it('has the correct region role', () => {
      mountNotificationContainer();

      cy.get('.notification-container')
        .should('have.attr', 'role', 'region');
    });

    it('has an accessible region label', () => {
      mountNotificationContainer();

      cy.get('.notification-container')
        .should(
          'have.attr',
          'aria-label',
          'Incoming message notifications',
        );
    });

    it('has a polite live region for notification updates', () => {
      mountNotificationContainer();

      cy.get('.notification-container__list')
        .should('have.attr', 'aria-live', 'polite');
    });

    it('has the correct live region relevance', () => {
      mountNotificationContainer();

      cy.get('.notification-container__list')
        .should('have.attr', 'aria-relevant', 'additions');
    });

    it('provides accessible labels for open buttons', () => {
      mountNotificationContainer();

      cy.get(
        `[aria-label="Open incoming message from Beacon ${BEACON_ALIAS}"]`,
      ).should('be.visible');
    });

    it('provides accessible labels for dismiss buttons', () => {
      mountNotificationContainer();

      cy.get(
        `[aria-label="Dismiss notification from Beacon ${BEACON_ALIAS}"]`,
      ).should('be.visible');
    });
  });
});
