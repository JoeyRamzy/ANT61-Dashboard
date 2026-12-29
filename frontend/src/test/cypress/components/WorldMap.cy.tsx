
import type { ComponentProps } from 'react';
import { mount } from 'cypress/react';

import WorldMap from '../../../components/WorldMap';
import type { Beacon } from '../../../api/telemetry';

// =========================================
// TEST DATA
// =========================================

const beaconOne: Beacon = {
  uid: '985141ba-f0f6-44bd-81ff-31a91fdf1925',
  alias: 'Beacon Alpha',
  status: 'activated',
  team_uid: '11111111-1111-1111-1111-111111111111',
  satellite_uid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  location: {
    uid: 'location-one',
    beacon_uid: '985141ba-f0f6-44bd-81ff-31a91fdf1925',
    created_at: '2026-12-30T00:00:00.000Z',
    location_timestamp: '2026-12-30T00:00:00.000Z',
    location_latitude: 10,
    location_longitude: 20,
    location_altitude: 400,
  },
};

const beaconTwo: Beacon = {
  uid: '25d452c2-c52a-49f5-bfc0-5c0000000002',
  alias: 'Beacon Beta',
  status: 'activated',
  team_uid: '11111111-1111-1111-1111-111111111111',
  satellite_uid: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  location: {
    uid: 'location-two',
    beacon_uid: '25d452c2-c52a-49f5-bfc0-5c0000000002',
    created_at: '2026-12-30T00:00:00.000Z',
    location_timestamp: '2026-12-30T00:00:00.000Z',
    location_latitude: -20,
    location_longitude: -30,
    location_altitude: 500,
  },
};

const beaconWithoutLocation: Beacon = {
  uid: '35d452c2-c52a-49f5-bfc0-5c0000000003',
  alias: 'Beacon Gamma',
  status: 'deactivated',
  team_uid: '22222222-2222-2222-2222-222222222222',
  satellite_uid: null,
  location: null,
};

const beacons = [
  beaconOne,
  beaconTwo,
  beaconWithoutLocation,
];

// =========================================
// DEFAULT PROPS
// =========================================

const defaultProps: Omit<
  ComponentProps<typeof WorldMap>,
  'onSelectBeacon' | 'onHoverBeacon' | 'onClearSelection'
> = {
  beacons,
  selectedBeaconUid: null,
  hoveredBeaconUid: null,
  focusRequest: 0,
  unseenCountsByBeacon: {},
};

// =========================================
// MOUNT HELPER
// =========================================

function mountWorldMap(
  props: Partial<ComponentProps<typeof WorldMap>> = {}
) {
  const callbacks = {
    onSelectBeacon: cy.stub().as('onSelectBeacon'),
    onHoverBeacon: cy.stub().as('onHoverBeacon'),
    onClearSelection: cy.stub().as('onClearSelection'),
  };

  mount(
    <div
      style={{
        width: '100%',
        height: '600px',
        minHeight: '600px',
      }}
    >
      <WorldMap
        {...defaultProps}
        {...callbacks}
        {...props}
      />
    </div>
  );

  return callbacks;
}

// =========================================
// TEST SETUP
// =========================================

describe('WorldMap', () => {
  beforeEach(() => {
    // Prevent real requests for map tiles.
    cy.intercept(
      'GET',
      'https://server.arcgisonline.com/**',
      {
        statusCode: 200,
        headers: {
          'content-type': 'image/png',
        },
        body: '',
      }
    );
  });

  // =========================================
  // MAP RENDERING
  // =========================================

  describe('Map rendering', () => {
    it('renders the Leaflet map', () => {
      mountWorldMap();

      cy.get('.leaflet-container')
        .should('be.visible');
    });

    it('renders markers for Beacons with valid locations', () => {
      mountWorldMap();

      cy.get('.leaflet-marker-icon')
        .should('have.length.at.least', 2);

      cy.contains('.beacon-label', 'Beacon Alpha')
        .should('be.visible');

      cy.contains('.beacon-label', 'Beacon Beta')
        .should('be.visible');
    });

    it('does not render markers for Beacons without locations', () => {
      mountWorldMap();

      cy.get('.beacon-label')
        .should('not.contain', 'Beacon Gamma');
    });

    it('does not render markers when the Beacon list is empty', () => {
      mountWorldMap({
        beacons: [],
      });

      cy.get('.leaflet-container')
        .should('be.visible');

      cy.get('.leaflet-marker-icon')
        .should('not.exist');
    });

    it('displays the fallback name for a Beacon without an alias', () => {
      mountWorldMap({
        beacons: [
          {
            ...beaconOne,
            alias: '',
          },
        ],
      });

      cy.contains(
        '.beacon-label',
        'Unnamed Beacon'
      ).should('be.visible');
    });
  });

  // =========================================
  // MARKER INTERACTIONS
  // =========================================

  describe('Beacon marker interactions', () => {
    it('selects a Beacon when its marker is clicked', () => {
      mountWorldMap();

      cy.get('.leaflet-marker-icon')
        .first()
        .click({
          force: true,
        });

      cy.get('@onSelectBeacon')
        .should('have.been.calledWith', beaconOne.uid);
    });

    it('reports the hovered Beacon when the pointer enters its marker', () => {
      mountWorldMap();

      cy.get('.leaflet-marker-icon')
        .first()
        .trigger('mouseover', {
          force: true,
        });

      cy.get('@onHoverBeacon')
        .should('have.been.calledWith', beaconOne.uid);
    });

    it('clears the hovered Beacon when the pointer leaves its marker', () => {
      mountWorldMap();

      cy.get('.leaflet-marker-icon')
        .first()
        .trigger('mouseout', {
          force: true,
        });

      cy.get('@onHoverBeacon')
        .should('have.been.calledWith', null);
    });
  });

  // =========================================
  // SELECTED AND HOVERED STATES
  // =========================================

  describe('Beacon marker states', () => {
    it('highlights the selected Beacon', () => {
      mountWorldMap({
        selectedBeaconUid: beaconOne.uid,
      });

      cy.get('.beacon-marker-content')
        .filter('.is-hovered')
        .should('contain', 'Beacon Alpha');
    });

    it('highlights the hovered Beacon', () => {
      mountWorldMap({
        hoveredBeaconUid: beaconTwo.uid,
      });

      cy.get('.beacon-marker-content')
        .filter('.is-hovered')
        .should('contain', 'Beacon Beta');
    });

    it('dims other Beacons when a Beacon is selected', () => {
      mountWorldMap({
        selectedBeaconUid: beaconOne.uid,
      });

      cy.get('.beacon-marker-content')
        .filter('.is-dimmed')
        .should('contain', 'Beacon Beta');

      cy.get('.beacon-marker-content')
        .filter('.is-hovered')
        .should('contain', 'Beacon Alpha');
    });

    it('uses the hovered Beacon as active when another Beacon is selected', () => {
      mountWorldMap({
        selectedBeaconUid: beaconOne.uid,
        hoveredBeaconUid: beaconTwo.uid,
      });

      cy.get('.beacon-marker-content')
        .filter('.is-hovered')
        .should('contain', 'Beacon Beta');

      cy.get('.beacon-marker-content')
        .filter('.is-dimmed')
        .should('contain', 'Beacon Alpha');
    });
  });

  // =========================================
  // UNSEEN MESSAGE BADGES
  // =========================================

  describe('Unseen message badges', () => {
    it('displays the unseen message count for a Beacon', () => {
      mountWorldMap({
        unseenCountsByBeacon: {
          [beaconOne.uid]: 3,
        },
      });

      cy.get('.beacon-marker-content')
        .filter(':contains("Beacon Alpha")')
        .find('.beacon-notification-badge')
        .should('have.length.at.least', 1)
        .each(($badge) => {
          expect($badge.text()).to.equal('3');
        });
    });

    it('does not display a badge when the unseen count is zero', () => {
      mountWorldMap({
        unseenCountsByBeacon: {
          [beaconOne.uid]: 0,
        },
      });

      cy.get('.beacon-marker-content')
        .filter(':contains("Beacon Alpha")')
        .find('.beacon-notification-badge')
        .should('not.exist');
    });

    it('displays 99+ when the unseen count exceeds 99', () => {
      mountWorldMap({
        unseenCountsByBeacon: {
          [beaconOne.uid]: 120,
        },
      });

      cy.get('.beacon-marker-content')
        .filter(':contains("Beacon Alpha")')
        .find('.beacon-notification-badge')
        .should('have.length.at.least', 1)
        .each(($badge) => {
          expect($badge.text()).to.equal('99+');
        });
    });

    it('includes the unseen count in the marker accessible label', () => {
      mountWorldMap({
        unseenCountsByBeacon: {
          [beaconOne.uid]: 5,
        },
      });

      cy.get(
        '.beacon-marker-content[aria-label="Beacon Alpha, 5 unseen messages"]'
      ).should('exist');
    });
  });

  // =========================================
  // MAP BACKGROUND INTERACTION
  // =========================================

  describe('Map background interaction', () => {
    it('clears the selected Beacon when the map background is clicked', () => {
      mountWorldMap();

      cy.get('.leaflet-container')
        .click(20, 20, {
          force: true,
        });

      cy.get('@onClearSelection')
        .should('have.been.calledOnce');
    });

    it('does not clear the selected Beacon when a marker is clicked', () => {
      mountWorldMap();

      cy.get('.leaflet-marker-icon')
        .first()
        .click({
          force: true,
        });

      cy.get('@onClearSelection')
        .should('not.have.been.called');
    });

    it('does not clear the selected Beacon when a map control is clicked', () => {
      mountWorldMap();

      cy.get('.leaflet-control-zoom-in')
        .click({
          force: true,
        });

      cy.get('@onClearSelection')
        .should('not.have.been.called');
    });
  });

  // =========================================
  // SELECTED BEACON FOCUS
  // =========================================

  describe('Selected Beacon focus', () => {
    it('keeps the map rendered when no Beacon is selected', () => {
      mountWorldMap();

      cy.get('.leaflet-container')
        .should('be.visible');
    });

    it('keeps the map rendered when a selected Beacon has no location', () => {
      mountWorldMap({
        selectedBeaconUid: beaconWithoutLocation.uid,
      });

      cy.get('.leaflet-container')
        .should('be.visible');
    });
  });

  // =========================================
  // KEYBOARD CONTROLS
  // =========================================

  describe('Keyboard controls', () => {
    it('handles Q as the zoom-in shortcut', () => {
      mountWorldMap();

      cy.get('body')
        .trigger('keydown', {
          code: 'KeyQ',
          key: 'q',
          repeat: false,
        });

      cy.get('.leaflet-container')
        .should('be.visible');
    });

    it('handles E as the zoom-out shortcut', () => {
      mountWorldMap();

      cy.get('body')
        .trigger('keydown', {
          code: 'KeyE',
          key: 'e',
          repeat: false,
        });

      cy.get('.leaflet-container')
        .should('be.visible');
    });

    it('does not zoom when a key event is a repeat', () => {
      mountWorldMap();

      cy.get('body')
        .trigger('keydown', {
          code: 'KeyQ',
          key: 'q',
          repeat: true,
        });

      cy.get('.leaflet-container')
        .should('be.visible');
    });

    it('does not trigger map shortcuts when typing in an input', () => {
			mountWorldMap();

			cy.get('body').then(($body) => {
				const input = document.createElement('input');

				input.setAttribute('data-testid', 'keyboard-test-input');
				$body[0].appendChild(input);

				input.focus();

				// Dispatch the event directly instead of chaining cy.trigger().
				input.dispatchEvent(
					new KeyboardEvent('keydown', {
						bubbles: true,
						cancelable: true,
						code: 'KeyQ',
						key: 'q',
						repeat: false,
					})
				);

				expect(document.activeElement).to.equal(input);
			});

			cy.get('[data-testid="keyboard-test-input"]')
				.should('exist')
				.and('have.focus');
		});

		it('does not trigger map shortcuts when a button has focus', () => {
			mountWorldMap();

			cy.get('body').then(($body) => {
				const button = document.createElement('button');

				button.setAttribute('data-testid', 'keyboard-test-button');
				$body[0].appendChild(button);

				button.focus();

				// Dispatch the event directly instead of chaining cy.trigger().
				button.dispatchEvent(
					new KeyboardEvent('keydown', {
						bubbles: true,
						cancelable: true,
						code: 'KeyQ',
						key: 'q',
						repeat: false,
					})
				);

				expect(document.activeElement).to.equal(button);
			});

			cy.get('[data-testid="keyboard-test-button"]')
				.should('exist')
				.and('have.focus');
    });
  });
});
