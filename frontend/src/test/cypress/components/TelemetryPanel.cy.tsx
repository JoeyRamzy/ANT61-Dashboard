
/**
 * TelemetryPanel.cy.tsx
 *
 * Cypress component tests for Beacon telemetry display, operational
 * warnings, unavailable readings and Satellite information.
 */

import { mount } from 'cypress/react';

import TelemetryPanel from '../../../components/TelemetryPanel';

import type {
  Beacon,
  BeaconTelemetry,
  Satellite,
} from '../../../api/telemetry';

const beaconFixture: Beacon = {
  uid: '985141ba-f0f6-44bd-81ff-31a91fdf1925',
  alias: 'Beacon Alpha',
  status: 'activated',
  team_uid: '11111111-1111-1111-1111-111111111111',
  satellite_uid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  location: null,
  beacon_type: 'M',
};

const telemetryFixture: BeaconTelemetry = {
  uid: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  beacon_uid: beaconFixture.uid,
  created_at: '2026-12-30T10:00:00.000Z',
  updated_at: '2026-12-30T10:00:00.000Z',

  battery_charging: false,
  battery_remaining: 75.5,

  firmware_version: '1.2.0',

  imu_acc_precision: 0.01,
  imu_acc_x: 0.123,
  imu_acc_y: 0.456,
  imu_acc_z: 0.789,

  imu_rot_precision: 0.01,
  imu_rot_x: 1.123,
  imu_rot_y: 2.456,
  imu_rot_z: 3.789,

  latency: 120,

  location_altitude: 550,
  location_latitude: -33.8688,
  location_longitude: 151.2093,
  location_precision: 5,
  location_timestamp: '2026-12-30T09:59:00.000Z',

  orientation_precision: 0.1,
  orientation_x: 45.5,
  orientation_y: 90.25,

  signal_quality: 8,
  temperature: 25.5,

  crc_verified: true,
};

const satelliteFixture: Satellite = {
  uid: beaconFixture.satellite_uid!,
  name: 'ANT61 Test Satellite',
  status: 'active',
  team_uid: beaconFixture.team_uid,
  satcat_id: '12345',
  launch_date: '2026-06-15',
  launch_location: 'Vandenberg Space Force Base',
  launch_permit_date: '2026-03-01',
  orbit_p_altitude: 550,
  orbit_p_anode: 45.5,
  orbit_p_apogee: 570,
  orbit_p_inclination: 97.6,
  orbit_p_missionDuration: 365,
  orbit_p_perigee: 530,
};

/**
 * Mounts the TelemetryPanel with the supplied Beacon and telemetry data.
 */
function mountTelemetryPanel(
  telemetry: BeaconTelemetry | null = telemetryFixture,
  beacon: Beacon = beaconFixture,
) {
  return mount(
    <TelemetryPanel
      beacon={beacon}
      telemetry={telemetry}
    />,
  );
}

/**
 * Returns a metric card containing the supplied heading.
 */
function getMetricCard(label: string) {
  return cy.contains('.telemetry-panel__metric-card', label);
}

/**
 * Checks the exact number of occurrences of text within the current
 * Cypress subject, or within the mounted component when no subject exists.
 */
function expectTextCount(text: string, count: number) {
  const escapedText = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const expression = new RegExp(escapedText, 'g');

  cy.get('[data-cy-root]').should(($root) => {
    const matches = $root.text().match(expression);
    expect(matches).to.have.length(count);
  });
}

/**
 * Opens the Satellite tab.
 */
function openSatelliteTab() {
  cy.contains('[role="tab"]', 'Satellite').click();
}

describe('TelemetryPanel', () => {
  beforeEach(() => {
    cy.intercept(
      'GET',
      '**/api/satellites/*',
      {
        statusCode: 200,
        body: satelliteFixture,
      },
    ).as('getSatellite');
  });

  describe('Beacon information', () => {
    it('renders the panel header and Beacon alias', () => {
      mountTelemetryPanel();

      cy.contains('h2', 'ASSET INFORMATION').should('be.visible');
      expectTextCount('Beacon Alpha', 2);
    });

    it('displays Beacon identification and assignment information', () => {
      mountTelemetryPanel();

      cy.contains('Beacon Name').should('be.visible');
      cy.contains('Beacon ID').should('be.visible');

      cy.contains('985141ba').should('be.visible');
      cy.contains('activated').should('be.visible');

      cy.contains('Team Assignment').should('be.visible');
      cy.contains('11111111').should('be.visible');

      cy.contains('Satellite Assignment').should('be.visible');
      cy.contains('aaaaaaaa').should('be.visible');
    });

    it('displays fallback text when the Beacon has no alias', () => {
      const beacon: Beacon = {
        ...beaconFixture,
        alias: '',
      };

      mountTelemetryPanel(telemetryFixture, beacon);

      expectTextCount('Unnamed Beacon', 2);
    });

    it('displays unassigned information when assignment IDs are unavailable', () => {
      const beacon = {
        ...beaconFixture,
        team_uid: null,
        satellite_uid: null,
      } as unknown as Beacon;

      mountTelemetryPanel(telemetryFixture, beacon);

      cy.contains('Team Assignment').should('be.visible');
      cy.contains('Satellite Assignment').should('be.visible');

      expectTextCount('Unassigned', 2);
    });
  });

  describe('Telemetry availability', () => {
    it('displays the waiting message when telemetry is unavailable', () => {
      mountTelemetryPanel(null);

      cy.contains(
        'Waiting for the first telemetry reading from this Beacon...',
      ).should('be.visible');

      cy.contains('AWAITING DATA').should('be.visible');
    });

    it('displays the received indicator when telemetry is available', () => {
      mountTelemetryPanel();

      cy.contains('DATA RECEIVED').should('be.visible');
      cy.contains('BEACON TELEMETRY').should('be.visible');
    });

    it('does not display telemetry metric cards while waiting for data', () => {
      mountTelemetryPanel(null);

      cy.contains('BATTERY').should('not.exist');
      cy.contains('SIGNAL QUALITY').should('not.exist');
      cy.contains('LATENCY').should('not.exist');
      cy.contains('CRC VALIDATION').should('not.exist');
    });
  });

  describe('Normal telemetry readings', () => {
    it('displays the battery percentage and normal status', () => {
      mountTelemetryPanel();

      getMetricCard('BATTERY').within(() => {
        cy.contains('75.5%').should('be.visible');
        cy.contains('Normal').should('be.visible');
      });
    });

    it('displays signal quality and normal status', () => {
      mountTelemetryPanel();

      getMetricCard('SIGNAL QUALITY').within(() => {
        cy.contains('8/10').should('be.visible');
        cy.contains('Normal').should('be.visible');
      });
    });

    it('displays latency and normal status', () => {
      mountTelemetryPanel();

      getMetricCard('LATENCY').within(() => {
        cy.contains('120 ms').should('be.visible');
        cy.contains('Normal').should('be.visible');
      });
    });

    it('displays a verified CRC status', () => {
      mountTelemetryPanel();

      getMetricCard('CRC VALIDATION').within(() => {
        cy.contains('Verified').should('be.visible');
      });
    });

    it('displays temperature and the Beacon M operating-range status', () => {
      mountTelemetryPanel();

      cy.contains('Temperature').should('be.visible');
      cy.contains('25.5 °C').should('be.visible');
      cy.contains('Within operating range').should('be.visible');
    });

    it('displays the available movement and orientation readings', () => {
      mountTelemetryPanel();

      cy.contains('LINEAR ACCELERATION').should('be.visible');
      cy.contains('ANGULAR VELOCITY').should('be.visible');
      cy.contains('ORIENTATION').should('be.visible');

      cy.contains('0.123').should('be.visible');
      cy.contains('0.456').should('be.visible');
      cy.contains('0.789').should('be.visible');

      cy.contains('45.50°').should('be.visible');
      cy.contains('90.25°').should('be.visible');
    });

    it('displays firmware information', () => {
      mountTelemetryPanel();

      cy.contains('Firmware Version').should('be.visible');
      cy.contains('1.2.0').should('be.visible');
    });
  });

  describe('Operational warnings', () => {
    it('displays a low-battery warning when battery is at the threshold', () => {
      const telemetry = {
        ...telemetryFixture,
        battery_remaining: 10,
      };

      mountTelemetryPanel(telemetry);

      getMetricCard('BATTERY').within(() => {
        cy.contains('10.0%').should('be.visible');
        cy.contains('LOW BATTERY').should('be.visible');
        cy.contains('Low battery').should('not.exist');
      });

      expectTextCount('LOW BATTERY', 1);
    });

    it('does not display a low-battery warning while charging', () => {
      const telemetry = {
        ...telemetryFixture,
        battery_remaining: 5,
        battery_charging: true,
      };

      mountTelemetryPanel(telemetry);

      getMetricCard('BATTERY').within(() => {
        cy.contains('5.0%').should('be.visible');
        cy.contains('Charging').should('be.visible');
        cy.contains('LOW BATTERY').should('not.exist');
        cy.contains('Low battery').should('not.exist');
      });
    });

    it('displays a poor-signal warning at the threshold', () => {
      const telemetry = {
        ...telemetryFixture,
        signal_quality: 2,
      };

      mountTelemetryPanel(telemetry);

      getMetricCard('SIGNAL QUALITY').within(() => {
        cy.contains('2/10').should('be.visible');
        cy.contains('POOR SIGNAL QUALITY').should('be.visible');
        cy.contains('Poor signal').should('not.exist');
      });

      expectTextCount('POOR SIGNAL QUALITY', 1);
    });

    it('displays a high-latency warning at the threshold', () => {
      const telemetry = {
        ...telemetryFixture,
        latency: 3000,
      };

      mountTelemetryPanel(telemetry);

      getMetricCard('LATENCY').within(() => {
        cy.contains('3000 ms').should('be.visible');
        cy.contains('HIGH COMMUNICATION DELAY').should('be.visible');
        cy.contains('High latency').should('not.exist');
      });

      expectTextCount('HIGH COMMUNICATION DELAY', 1);
    });

    it('displays a failed CRC warning when validation fails', () => {
      const telemetry = {
        ...telemetryFixture,
        crc_verified: false,
      };

      mountTelemetryPanel(telemetry);

      getMetricCard('CRC VALIDATION').within(() => {
        cy.contains('Failed').should('be.visible');
        cy.contains('INTEGRITY CHECK FAILED').should('be.visible');
      });

      expectTextCount('INTEGRITY CHECK FAILED', 1);
    });

    it('displays a high-temperature warning above the Beacon M maximum', () => {
      const telemetry = {
        ...telemetryFixture,
        temperature: 71,
      };

      mountTelemetryPanel(telemetry);

      cy.contains('71.0 °C').should('be.visible');
      cy.contains('TEMPERATURE TOO HIGH').should('be.visible');
      cy.contains('Outside operating range').should('not.exist');
      expectTextCount('TEMPERATURE TOO HIGH', 1);
    });

    it('displays a low-temperature warning below the Beacon M minimum', () => {
      const telemetry = {
        ...telemetryFixture,
        temperature: -46,
      };

      mountTelemetryPanel(telemetry);

      cy.contains('-46.0 °C').should('be.visible');
      cy.contains('TEMPERATURE TOO LOW').should('be.visible');
      cy.contains('Outside operating range').should('not.exist');
      expectTextCount('TEMPERATURE TOO LOW', 1);
    });

    it('does not apply Beacon M temperature limits to other Beacon types', () => {
      const beacon = {
        ...beaconFixture,
        beacon_type: 'L',
      } as Beacon;

      const telemetry = {
        ...telemetryFixture,
        temperature: 100,
      };

      mountTelemetryPanel(telemetry, beacon);

      cy.contains('Reading available').should('be.visible');
      cy.contains('TEMPERATURE TOO HIGH').should('not.exist');
      cy.contains('TEMPERATURE TOO LOW').should('not.exist');
    });

    it('accepts the minimum Beacon M operating temperature', () => {
      const telemetry = {
        ...telemetryFixture,
        temperature: -45,
      };

      mountTelemetryPanel(telemetry);

      cy.contains('Within operating range').should('be.visible');
    });

    it('accepts the maximum Beacon M operating temperature', () => {
      const telemetry = {
        ...telemetryFixture,
        temperature: 70,
      };

      mountTelemetryPanel(telemetry);

      cy.contains('Within operating range').should('be.visible');
    });
  });

  describe('Unavailable and invalid readings', () => {
    it('displays N/A for unavailable metric values', () => {
      const telemetry = {
        ...telemetryFixture,
        battery_remaining: null,
        signal_quality: null,
        latency: null,
        temperature: null,
      };

      mountTelemetryPanel(telemetry);

      getMetricCard('BATTERY').contains('N/A').should('be.visible');
      getMetricCard('SIGNAL QUALITY').contains('N/A').should('be.visible');
      getMetricCard('LATENCY').contains('N/A').should('be.visible');

      cy.contains('Temperature').should('be.visible');
      expectTextCount('Unavailable', 4);
    });

    it('displays a failed CRC status when validation fails', () => {
      const telemetry = {
        ...telemetryFixture,
        crc_verified: false,
      };

      mountTelemetryPanel(telemetry);

      getMetricCard('CRC VALIDATION')
        .contains('Failed')
        .should('be.visible');
    });

    it('rejects battery percentages outside the valid range', () => {
      const telemetry = {
        ...telemetryFixture,
        battery_remaining: 120,
      };

      mountTelemetryPanel(telemetry);

      getMetricCard('BATTERY').within(() => {
        cy.contains('N/A').should('be.visible');
        cy.contains('Unavailable').should('be.visible');
      });
    });

    it('rejects signal quality outside the valid range', () => {
      const telemetry = {
        ...telemetryFixture,
        signal_quality: 15,
      };

      mountTelemetryPanel(telemetry);

      getMetricCard('SIGNAL QUALITY').within(() => {
        cy.contains('N/A').should('be.visible');
        cy.contains('Unavailable').should('be.visible');
      });
    });

    it('displays negative latency as unavailable', () => {
      const telemetry = {
        ...telemetryFixture,
        latency: -10,
      };

      mountTelemetryPanel(telemetry);

      getMetricCard('LATENCY').within(() => {
        cy.contains('-10 ms').should('be.visible');
        cy.contains('Unavailable').should('be.visible');
      });
    });

    it('displays N/A for invalid numeric sensor readings', () => {
      const telemetry = {
        ...telemetryFixture,
        imu_acc_x: null,
        imu_rot_y: null,
        orientation_x: null,
        location_altitude: null,
      };

      mountTelemetryPanel(telemetry);

      cy.contains('N/A').should('exist');
    });

    it('displays an unavailable location message when coordinates are missing', () => {
      const telemetry = {
        ...telemetryFixture,
        location_latitude: null,
        location_longitude: null,
      };

      mountTelemetryPanel(telemetry);

      cy.contains(
        'No valid location readings are available.',
      ).should('be.visible');

      cy.contains('Latitude').should('not.exist');
      cy.contains('Longitude').should('not.exist');
    });

    it('displays an unavailable location message when coordinates are invalid', () => {
      const telemetry = {
        ...telemetryFixture,
        location_latitude: Number.NaN,
        location_longitude: 151.2093,
      };

      mountTelemetryPanel(telemetry);

      cy.contains(
        'No valid location readings are available.',
      ).should('be.visible');
    });

    it('displays valid location coordinates', () => {
      mountTelemetryPanel();

      cy.contains('LATEST LOCATION').should('be.visible');

      cy.contains('-33.86880').should('be.visible');
      cy.contains('151.20930').should('be.visible');
      cy.contains('5.0 m').should('be.visible');
    });
  });

  describe('Beacon and Satellite tabs', () => {
    it('shows the Beacon tab by default', () => {
      mountTelemetryPanel();

      cy.contains('[role="tab"]', 'Beacon')
        .should('have.attr', 'aria-selected', 'true');

      cy.get('[role="tabpanel"]').should('be.visible');
    });

    it('switches to the Satellite tab when clicked', () => {
      mountTelemetryPanel();

      openSatelliteTab();

      cy.contains('[role="tab"]', 'Satellite')
        .should('have.attr', 'aria-selected', 'true');

      cy.wait('@getSatellite');

      cy.contains('ANT61 Test Satellite').should('be.visible');
    });

    it('displays an empty state when the Beacon has no Satellite assignment', () => {
      const beacon = {
        ...beaconFixture,
        satellite_uid: null,
      } as unknown as Beacon;

      mountTelemetryPanel(telemetryFixture, beacon);

      openSatelliteTab();

      cy.contains('No Satellite Assigned').should('be.visible');

      cy.get('@getSatellite.all').should('have.length', 0);
    });

    it('retrieves and displays the associated Satellite record', () => {
      mountTelemetryPanel();

      openSatelliteTab();

      cy.wait('@getSatellite').then(({ request }) => {
        expect(request.url).to.include(
          `/api/satellites/${beaconFixture.satellite_uid}`,
        );
      });

      cy.contains('ANT61 Test Satellite').should('be.visible');
      cy.contains('12345').should('be.visible');
      cy.contains('Active').should('be.visible');
      cy.contains('SATELLITE INFORMATION').should('be.visible');
    });

    it('displays Satellite launch information', () => {
      mountTelemetryPanel();

      openSatelliteTab();

      cy.wait('@getSatellite');

      cy.contains('Vandenberg Space Force Base').should('be.visible');
      cy.contains('LAUNCH INFORMATION').should('be.visible');
      cy.contains('ORBITAL PARAMETERS').should('be.visible');
      cy.contains('MISSION INFORMATION').should('be.visible');
    });

    it('displays an error when no Satellite record is found', () => {
      cy.intercept(
        'GET',
        '**/api/satellites/*',
        {
          statusCode: 404,
          body: {
            message: 'Satellite not found',
          },
        },
      ).as('satelliteNotFound');

      mountTelemetryPanel();

      openSatelliteTab();

      cy.wait('@satelliteNotFound');

      cy.get('[role="alert"]')
        .should('be.visible')
        .and('contain.text', 'Satellite not found');
    });

    it('displays an error when the Satellite request fails', () => {
      cy.intercept(
        'GET',
        '**/api/satellites/*',
        {
          statusCode: 500,
          body: {
            message: 'Satellite API unavailable',
          },
        },
      ).as('satelliteRequestFailed');

      mountTelemetryPanel();

      openSatelliteTab();

      cy.wait('@satelliteRequestFailed');

      cy.get('[role="alert"]')
        .should('be.visible')
        .and('contain.text', 'Satellite API unavailable');
    });
  });
});
