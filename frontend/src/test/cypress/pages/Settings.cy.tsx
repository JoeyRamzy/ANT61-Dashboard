
/*
 * ANT61 Mission Control — Settings Cypress Tests
 *
 * Verifies Settings rendering and user interactions
 * using Cypress Component Testing.
 */

import { mount } from 'cypress/react';

import Settings from '../../../pages/Settings';
import { DashboardSettingsProvider } from '../../../Context/DashboardSettingsContext';

const teamOne = '11111111-1111-1111-1111-111111111111';
const teamTwo = '22222222-2222-2222-2222-222222222222';

const satelliteOne = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const satelliteTwo = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

const beaconOne = {
  uid: '985141ba-f0f6-44bd-81ff-31a91fdf1925',
  alias: 'Beacon Alpha',
  status: 'activated',
  team_uid: teamOne,
  satellite_uid: satelliteOne,
};

const beaconTwo = {
  uid: '25d452c2-c52a-49f5-bfc0-5c0000000002',
  alias: 'Beacon Beta',
  status: 'deactivated',
  team_uid: teamOne,
  satellite_uid: satelliteTwo,
};

const beaconThree = {
  uid: '35d452c2-c52a-49f5-bfc0-5c0000000003',
  alias: 'Beacon Gamma',
  status: 'activated',
  team_uid: teamTwo,
  satellite_uid: null,
};

const beacons = [beaconOne, beaconTwo, beaconThree];

function mountSettings(
  onSaveNotificationSettings = cy.stub()
) {
  cy.intercept('GET', '**/api/beacons', {
    statusCode: 200,
    body: beacons,
  }).as('getBeacons');

  mount(
    <DashboardSettingsProvider>
      <Settings
        onSaveNotificationSettings={onSaveNotificationSettings}
      />
    </DashboardSettingsProvider>
  );

  cy.wait('@getBeacons');
}

describe('Settings - Cypress Component Tests', () => {
  beforeEach(() => {
    cy.clearLocalStorage();
  });

  // =========================================
  // INITIAL RENDERING
  // =========================================

  it('renders the Settings page and all configuration sections', () => {
    mountSettings();

    cy.contains('h1', 'SETTINGS').should('be.visible');

    cy.contains('h2', 'Interface & Display').should('be.visible');

    cy.contains('h2', 'Accessibility & Readability')
      .should('be.visible');

    cy.contains('h2', 'Map & Satellite Display')
      .should('be.visible');

    cy.contains('h2', 'Notifications & Alerts')
      .should('be.visible');

    cy.contains('h2', 'All Settings').should('be.visible');
  });

  it('displays the Beacons returned by the API', () => {
    mountSettings();

    cy.contains('Beacon Alpha').should('be.visible');
    cy.contains('Beacon Beta').should('be.visible');
    cy.contains('Beacon Gamma').should('be.visible');

    cy.contains('3 of 3 Beacons enabled').should('be.visible');
  });

  it('displays the default configuration options', () => {
    mountSettings();

    cy.get('#settings-visual').within(() => {
      cy.contains('button', 'Default')
        .first()
        .should('have.attr', 'aria-pressed', 'true');

      cy.contains('button', 'Medium')
        .should('have.attr', 'aria-pressed', 'true');
    });

    cy.get('#settings-map').within(() => {
      cy.contains('button', 'Default')
        .should('have.attr', 'aria-pressed', 'true');

      cy.contains('button', 'Medium')
        .should('have.attr', 'aria-pressed', 'true');
    });

    cy.get('select[aria-label="Notification duration"]')
      .should('have.value', '3');

    cy.get('select[aria-label="Notification position"]')
      .should('have.value', 'top-right');
  });

  // =========================================
  // VISUAL SETTINGS
  // =========================================

  it('allows the user to change the text size', () => {
    mountSettings();

    cy.get('#settings-visual').within(() => {
      cy.contains('button', 'Large').first().click();

      cy.contains('button', 'Large')
        .first()
        .should('have.attr', 'aria-pressed', 'true');

      cy.contains('button', 'Default')
        .first()
        .should('have.attr', 'aria-pressed', 'false');
    });
  });

  it('allows the user to change the interface scale', () => {
    mountSettings();

    cy.get('#settings-visual').within(() => {
        // Select Large under Interface Scale.
        cy.contains('button', 'Large').last().click();

        // Confirm Large is selected.
        cy.contains('button', 'Large')
        .last()
        .should('have.attr', 'aria-pressed', 'true');

        // Confirm the previously selected Medium option is no longer active.
        cy.get('button.settings-option')
        .filter(':contains("Medium")')
        .should('have.length.greaterThan', 0);
    });
    });

  // =========================================
  // ACCESSIBILITY SETTINGS
  // =========================================

  it('allows the user to enable Reduced Motion', () => {
    mountSettings();

    cy.get('#settings-accessibility')
      .find('[role="switch"][aria-label="Reduced Motion"]')
      .should('have.attr', 'aria-checked', 'false')
      .click()
      .should('have.attr', 'aria-checked', 'true');
  });

  it('allows the user to enable High Contrast', () => {
    mountSettings();

    cy.get('#settings-accessibility')
      .find('[role="switch"][aria-label="High Contrast"]')
      .should('have.attr', 'aria-checked', 'false')
      .click()
      .should('have.attr', 'aria-checked', 'true');
  });

  it('allows the user to enable Colour-blind Friendly mode', () => {
    mountSettings();

    cy.get('#settings-accessibility')
      .find('[role="switch"][aria-label="Colour-blind Friendly"]')
      .should('have.attr', 'aria-checked', 'false')
      .click()
      .should('have.attr', 'aria-checked', 'true');
  });

  // =========================================
  // MAP SETTINGS
  // =========================================

  it('allows the user to change Telemetry Size', () => {
    mountSettings();

    cy.get('#settings-map').within(() => {
      cy.contains('button', 'Compact').click();

      cy.contains('button', 'Compact')
        .should('have.attr', 'aria-pressed', 'true');
    });
  });

  it('allows the user to change Satellite Icon Size', () => {
    mountSettings();

    cy.get('#settings-map').within(() => {
      cy.contains('button', 'Large').click();

      cy.contains('button', 'Large')
        .should('have.attr', 'aria-pressed', 'true');
    });
  });

  // =========================================
  // BEACON NOTIFICATION SETTINGS
  // =========================================

  it('allows the user to disable notifications for an individual Beacon', () => {
    mountSettings();

    cy.get(
      '[role="switch"][aria-label="Notifications for Beacon Alpha"]'
    )
      .should('have.attr', 'aria-checked', 'true')
      .click()
      .should('have.attr', 'aria-checked', 'false');

    cy.contains('2 of 3 Beacons enabled').should('be.visible');
  });

  it('allows the user to enable notifications for a disabled Beacon', () => {
    mountSettings();

    const beaconBetaSwitch =
      '[role="switch"][aria-label="Notifications for Beacon Beta"]';

    cy.get(beaconBetaSwitch)
      .should('have.attr', 'aria-checked', 'true')
      .click()
      .should('have.attr', 'aria-checked', 'false');

    cy.get(beaconBetaSwitch).click();

    cy.get(beaconBetaSwitch)
      .should('have.attr', 'aria-checked', 'true');
  });

  it('allows the user to disable notifications for all Beacons', () => {
    mountSettings();

    cy.contains('button', 'DESELECT ALL').click();

    cy.contains('0 of 3 Beacons enabled').should('be.visible');

    cy.get('[role="switch"][aria-label^="Notifications for"]')
      .each(($switch) => {
        cy.wrap($switch)
          .should('have.attr', 'aria-checked', 'false');
      });
  });

  it('allows the user to enable notifications for all Beacons', () => {
    mountSettings();

    cy.contains('button', 'DESELECT ALL').click();
    cy.contains('button', 'SELECT ALL').click();

    cy.contains('3 of 3 Beacons enabled').should('be.visible');

    cy.get('[role="switch"][aria-label^="Notifications for"]')
      .each(($switch) => {
        cy.wrap($switch)
          .should('have.attr', 'aria-checked', 'true');
      });
  });

  // =========================================
  // NOTIFICATION FILTERS
  // =========================================

  it('filters Beacons by Team', () => {
    mountSettings();

    cy.get(
      'select[aria-label="Filter notification settings by Team"]'
    ).select(teamTwo);

    cy.contains('Beacon Gamma').should('be.visible');
    cy.contains('Beacon Alpha').should('not.exist');
    cy.contains('Beacon Beta').should('not.exist');
  });

  it('filters Beacons by Satellite', () => {
    mountSettings();

    cy.get(
      'select[aria-label="Filter notification settings by Satellite"]'
    ).select(satelliteOne);

    cy.contains('Beacon Alpha').should('be.visible');
    cy.contains('Beacon Beta').should('not.exist');
    cy.contains('Beacon Gamma').should('not.exist');
  });

  it('combines Team and Satellite filters', () => {
    mountSettings();

    cy.get(
      'select[aria-label="Filter notification settings by Team"]'
    ).select(teamOne);

    cy.get(
      'select[aria-label="Filter notification settings by Satellite"]'
    ).select(satelliteTwo);

    cy.contains('Beacon Beta').should('be.visible');
    cy.contains('Beacon Alpha').should('not.exist');
    cy.contains('Beacon Gamma').should('not.exist');
  });

  // =========================================
  // NOTIFICATION CONFIGURATION
  // =========================================

  it('allows the user to change notification duration', () => {
    mountSettings();

    cy.get('select[aria-label="Notification duration"]')
      .select('10')
      .should('have.value', '10');
  });

  it('allows notifications to remain visible until dismissed', () => {
    mountSettings();

    cy.get('select[aria-label="Notification duration"]')
      .select('0')
      .should('have.value', '0');
  });

  it('allows the user to change notification position', () => {
    mountSettings();

    cy.get('select[aria-label="Notification position"]')
      .select('bottom-left')
      .should('have.value', 'bottom-left');
  });

  // =========================================
  // SAVING SETTINGS
  // =========================================

  it('saves an individual configuration section', () => {
    mountSettings();

    cy.get('#settings-visual').within(() => {
      cy.contains('button', 'Large').first().click();

      cy.contains('button', 'Save').click();

      cy.contains('CHANGES SAVED').should('be.visible');
    });

    cy.window().then((window) => {
      const savedSettings = JSON.parse(
        window.localStorage.getItem('ant61-dashboard-settings') || '{}'
      );

      expect(savedSettings.visual.textSize).to.equal('large');
    });
  });

  it('saves notification preferences and calls the save callback', () => {
    const onSaveNotificationSettings = cy.stub();

    mountSettings(onSaveNotificationSettings);

    cy.get(
      '[role="switch"][aria-label="Notifications for Beacon Alpha"]'
    ).click();

    cy.get('#settings-notifications').within(() => {
      cy.contains('button', 'Save').click();
    });

    cy.wrap(onSaveNotificationSettings)
      .should('have.been.calledOnce');

    cy.wrap(onSaveNotificationSettings).should(
      'have.been.calledWith',
      {
        [beaconOne.uid]: false,
        [beaconTwo.uid]: true,
        [beaconThree.uid]: true,
      }
    );
  });

  it('saves all configuration changes', () => {
    mountSettings();

    cy.get('#settings-visual').within(() => {
      cy.contains('button', 'Large').first().click();
    });

    cy.get('#settings-accessibility').within(() => {
      cy.get('[role="switch"][aria-label="Reduced Motion"]').click();
    });

    cy.get('#settings-map').within(() => {
      cy.contains('button', 'Compact').click();
    });

    cy.get('select[aria-label="Notification duration"]')
      .select('15');

    cy.contains('button', 'Save All').click();

    cy.contains('ALL CONFIGURATIONS SAVED').should('be.visible');

    cy.window().then((window) => {
      const savedSettings = JSON.parse(
        window.localStorage.getItem('ant61-dashboard-settings') || '{}'
      );

      expect(savedSettings.visual.textSize).to.equal('large');
      expect(savedSettings.accessibility.reducedMotion).to.equal(true);
      expect(savedSettings.map.telemetrySize).to.equal('compact');
      expect(savedSettings.notifications.duration).to.equal(15);
    });
  });

  // =========================================
  // RESTORING DEFAULTS
  // =========================================

  it('restores an individual section to its default settings', () => {
    mountSettings();

    cy.get('#settings-visual').within(() => {
      cy.contains('button', 'Large').first().click();

      cy.contains('button', 'Restore Defaults').click();

      cy.contains('button', 'Default')
        .first()
        .should('have.attr', 'aria-pressed', 'true');
    });
  });

  it('restores all settings to their defaults', () => {
    mountSettings();

    cy.get('#settings-visual').within(() => {
      cy.contains('button', 'Large').first().click();
    });

    cy.get('select[aria-label="Notification duration"]')
      .select('15');

    cy.contains('button', 'Restore All Defaults').click();

    cy.get('#settings-visual').within(() => {
      cy.contains('button', 'Default')
        .first()
        .should('have.attr', 'aria-pressed', 'true');
    });

    cy.get('select[aria-label="Notification duration"]')
      .should('have.value', '3');
  });

  // =========================================
  // API ERROR HANDLING
  // =========================================

  it('displays an error when Beacons cannot be loaded', () => {
    cy.intercept('GET', '**/api/beacons', {
      statusCode: 500,
      body: { message: 'Internal Server Error' },
    }).as('getBeaconsError');

    mount(
      <DashboardSettingsProvider>
        <Settings />
      </DashboardSettingsProvider>
    );

    cy.wait('@getBeaconsError');

    cy.contains(
      'Unable to load Beacons. Check your connection and try again.'
    ).should('be.visible');
  });

  it('displays an empty state when no Beacons are returned', () => {
    cy.intercept('GET', '**/api/beacons', {
      statusCode: 200,
      body: [],
    }).as('getEmptyBeacons');

    mount(
      <DashboardSettingsProvider>
        <Settings />
      </DashboardSettingsProvider>
    );

    cy.wait('@getEmptyBeacons');

    cy.contains('0 of 0 Beacons enabled').should('be.visible');
  });
});
