
/**
 * TelemetryPanelTest.tsx
 *
 * Tests Beacon telemetry display, operational warnings,
 * unavailable readings and Satellite information.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';

import TelemetryPanel from '../../components/TelemetryPanel';

import type {
  Beacon,
  BeaconTelemetry,
  Satellite,
} from '../../api/telemetry';

import { getSatelliteByUid } from '../../api/telemetry';

vi.mock('../../api/telemetry', () => ({
  getSatelliteByUid: vi.fn(),
}));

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
 * Renders the TelemetryPanel using the supplied Beacon and telemetry fixtures.
 */
function renderTelemetryPanel(
  telemetry: BeaconTelemetry | null = telemetryFixture,
  beacon: Beacon = beaconFixture,
) {
  return render(
    <TelemetryPanel
      beacon={beacon}
      telemetry={telemetry}
    />,
  );
}

/**
 * Finds a telemetry metric card by its heading.
 */
function getMetricCard(label: string) {
  const heading = screen.getByText(label);
  const card = heading.closest(
    '.telemetry-panel__metric-card',
  ) as HTMLElement | null;

  if (!card) {
    throw new Error(`Could not find metric card: ${label}`);
  }

  return within(card);
}

describe('TelemetryPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(getSatelliteByUid).mockResolvedValue(
      satelliteFixture,
    );
  });

  describe('Beacon information', () => {
    it('renders the panel header and Beacon alias', () => {
      renderTelemetryPanel();

      expect(
        screen.getByRole('heading', {
          name: 'ASSET INFORMATION',
        }),
      ).toBeInTheDocument();

      expect(
        screen.getAllByText('Beacon Alpha'),
      ).toHaveLength(2);
    });

    it('displays Beacon identification and assignment information', () => {
      renderTelemetryPanel();

      expect(screen.getByText('Beacon Name')).toBeInTheDocument();
      expect(screen.getByText('Beacon ID')).toBeInTheDocument();

      expect(screen.getByText('985141ba')).toBeInTheDocument();
      expect(screen.getByText('activated')).toBeInTheDocument();

      expect(screen.getByText('Team Assignment')).toBeInTheDocument();
      expect(screen.getByText('11111111')).toBeInTheDocument();

      expect(screen.getByText('Satellite Assignment')).toBeInTheDocument();
      expect(screen.getByText('aaaaaaaa')).toBeInTheDocument();
    });

    it('displays fallback text when the Beacon has no alias', () => {
      const beacon = {
        ...beaconFixture,
        alias: '',
      };

      renderTelemetryPanel(telemetryFixture, beacon);

      expect(
        screen.getAllByText('Unnamed Beacon'),
      ).toHaveLength(2);
    });

    it('displays unassigned information when assignment IDs are unavailable', () => {
      const beacon = {
        ...beaconFixture,
        team_uid: null,
        satellite_uid: null,
      } as unknown as Beacon;

      renderTelemetryPanel(telemetryFixture, beacon);

      expect(screen.getByText('Team Assignment')).toBeInTheDocument();
      expect(screen.getByText('Satellite Assignment')).toBeInTheDocument();

      expect(screen.getAllByText('Unassigned')).toHaveLength(2);
    });
  });

  describe('Telemetry availability', () => {
    it('displays the waiting message when telemetry is unavailable', () => {
      renderTelemetryPanel(null);

      expect(
        screen.getByText(
          'Waiting for the first telemetry reading from this Beacon...',
        ),
      ).toBeInTheDocument();

      expect(screen.getByText('AWAITING DATA')).toBeInTheDocument();
    });

    it('displays the received indicator when telemetry is available', () => {
      renderTelemetryPanel();

      expect(screen.getByText('DATA RECEIVED')).toBeInTheDocument();

      expect(
        screen.getByText('BEACON TELEMETRY'),
      ).toBeInTheDocument();
    });

    it('does not display telemetry metric cards while waiting for data', () => {
      renderTelemetryPanel(null);

      expect(screen.queryByText('BATTERY')).not.toBeInTheDocument();
      expect(screen.queryByText('SIGNAL QUALITY')).not.toBeInTheDocument();
      expect(screen.queryByText('LATENCY')).not.toBeInTheDocument();
      expect(screen.queryByText('CRC VALIDATION')).not.toBeInTheDocument();
    });
  });

  describe('Normal telemetry readings', () => {
    it('displays the battery percentage and normal status', () => {
      renderTelemetryPanel();

      const battery = getMetricCard('BATTERY');

      expect(battery.getByText('75.5%')).toBeInTheDocument();
      expect(battery.getByText('Normal')).toBeInTheDocument();
    });

    it('displays signal quality and normal status', () => {
      renderTelemetryPanel();

      const signal = getMetricCard('SIGNAL QUALITY');

      expect(signal.getByText('8/10')).toBeInTheDocument();
      expect(signal.getByText('Normal')).toBeInTheDocument();
    });

    it('displays latency and normal status', () => {
      renderTelemetryPanel();

      const latency = getMetricCard('LATENCY');

      expect(latency.getByText('120 ms')).toBeInTheDocument();
      expect(latency.getByText('Normal')).toBeInTheDocument();
    });

    it('displays a verified CRC status', () => {
      renderTelemetryPanel();

      const crc = getMetricCard('CRC VALIDATION');

      expect(crc.getByText('Verified')).toBeInTheDocument();
    });

    it('displays temperature and the Beacon M operating-range status', () => {
      renderTelemetryPanel();

      expect(screen.getByText('Temperature')).toBeInTheDocument();
      expect(screen.getByText('25.5 °C')).toBeInTheDocument();

      expect(
        screen.getByText('Within operating range'),
      ).toBeInTheDocument();
    });

    it('displays the available movement and orientation readings', () => {
      renderTelemetryPanel();

      expect(screen.getByText('LINEAR ACCELERATION')).toBeInTheDocument();
      expect(screen.getByText('ANGULAR VELOCITY')).toBeInTheDocument();
      expect(screen.getByText('ORIENTATION')).toBeInTheDocument();

      expect(screen.getByText('0.123')).toBeInTheDocument();
      expect(screen.getByText('0.456')).toBeInTheDocument();
      expect(screen.getByText('0.789')).toBeInTheDocument();

      expect(screen.getByText('45.50°')).toBeInTheDocument();
      expect(screen.getByText('90.25°')).toBeInTheDocument();
    });

    it('displays firmware information', () => {
      renderTelemetryPanel();

      expect(screen.getByText('Firmware Version')).toBeInTheDocument();
      expect(screen.getByText('1.2.0')).toBeInTheDocument();
    });
  });

  describe('Operational warnings', () => {
    it('displays a low-battery warning when battery is at the threshold', () => {
      const telemetry = {
        ...telemetryFixture,
        battery_remaining: 10,
      };

      renderTelemetryPanel(telemetry);

      const battery = getMetricCard('BATTERY');

      expect(battery.getByText('10.0%')).toBeInTheDocument();

      expect(
        battery.getAllByText('LOW BATTERY'),
      ).toHaveLength(1);
      expect(battery.queryByText('Low battery')).not.toBeInTheDocument();
    });

    it('does not display a low-battery warning while charging', () => {
      const telemetry = {
        ...telemetryFixture,
        battery_remaining: 5,
        battery_charging: true,
      };

      renderTelemetryPanel(telemetry);

      const battery = getMetricCard('BATTERY');

      expect(battery.getByText('5.0%')).toBeInTheDocument();
      expect(battery.getByText('Charging')).toBeInTheDocument();
      expect(battery.queryByText('LOW BATTERY')).not.toBeInTheDocument();
      expect(battery.queryByText('Low battery')).not.toBeInTheDocument();
    });

    it('displays a poor-signal warning at the threshold', () => {
      const telemetry = {
        ...telemetryFixture,
        signal_quality: 2,
      };

      renderTelemetryPanel(telemetry);

      const signal = getMetricCard('SIGNAL QUALITY');

      expect(signal.getByText('2/10')).toBeInTheDocument();
      expect(
        signal.getAllByText('POOR SIGNAL QUALITY'),
      ).toHaveLength(1);
      expect(signal.queryByText('Poor signal')).not.toBeInTheDocument();
    });

    it('displays a high-latency warning at the threshold', () => {
      const telemetry = {
        ...telemetryFixture,
        latency: 3000,
      };

      renderTelemetryPanel(telemetry);

      const latency = getMetricCard('LATENCY');

      expect(latency.getByText('3000 ms')).toBeInTheDocument();
      expect(
        latency.getAllByText('HIGH COMMUNICATION DELAY'),
      ).toHaveLength(1);
      expect(latency.queryByText('High latency')).not.toBeInTheDocument();
    });

    it('displays a failed CRC warning when validation fails', () => {
      const telemetry = {
        ...telemetryFixture,
        crc_verified: false,
      };

      renderTelemetryPanel(telemetry);

      const crc = getMetricCard('CRC VALIDATION');

      expect(crc.getByText('Failed')).toBeInTheDocument();
      expect(
        crc.getAllByText('INTEGRITY CHECK FAILED'),
      ).toHaveLength(1);
    });

    it('displays a high-temperature warning above the Beacon M maximum', () => {
      const telemetry = {
        ...telemetryFixture,
        temperature: 71,
      };

      renderTelemetryPanel(telemetry);

      expect(screen.getByText('71.0 °C')).toBeInTheDocument();
      expect(
        screen.getAllByText('TEMPERATURE TOO HIGH'),
      ).toHaveLength(1);
      expect(
        screen.queryByText('Outside operating range'),
      ).not.toBeInTheDocument();
    });

    it('displays a low-temperature warning below the Beacon M minimum', () => {
      const telemetry = {
        ...telemetryFixture,
        temperature: -46,
      };

      renderTelemetryPanel(telemetry);

      expect(screen.getByText('-46.0 °C')).toBeInTheDocument();
      expect(
        screen.getAllByText('TEMPERATURE TOO LOW'),
      ).toHaveLength(1);
      expect(
        screen.queryByText('Outside operating range'),
      ).not.toBeInTheDocument();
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

      renderTelemetryPanel(telemetry, beacon);

      expect(
        screen.getByText('Reading available'),
      ).toBeInTheDocument();

      expect(
        screen.queryByText('TEMPERATURE TOO HIGH'),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText('TEMPERATURE TOO LOW'),
      ).not.toBeInTheDocument();
    });

    it('accepts the minimum Beacon M operating temperature', () => {
      const telemetry = {
        ...telemetryFixture,
        temperature: -45,
      };

      renderTelemetryPanel(telemetry);

      expect(
        screen.getByText('Within operating range'),
      ).toBeInTheDocument();
    });

    it('accepts the maximum Beacon M operating temperature', () => {
      const telemetry = {
        ...telemetryFixture,
        temperature: 70,
      };

      renderTelemetryPanel(telemetry);

      expect(
        screen.getByText('Within operating range'),
      ).toBeInTheDocument();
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

      renderTelemetryPanel(telemetry);

      expect(
        getMetricCard('BATTERY').getByText('N/A'),
      ).toBeInTheDocument();

      expect(
        getMetricCard('SIGNAL QUALITY').getByText('N/A'),
      ).toBeInTheDocument();

      expect(
        getMetricCard('LATENCY').getByText('N/A'),
      ).toBeInTheDocument();

      expect(screen.getByText('Temperature')).toBeInTheDocument();

      expect(
        screen.getAllByText('Unavailable'),
      ).toHaveLength(4);
    });

    it('displays a failed CRC status when validation fails', () => {
      const telemetry = {
        ...telemetryFixture,
        crc_verified: false,
      };

      renderTelemetryPanel(telemetry);

      expect(
        getMetricCard('CRC VALIDATION').getByText('Failed'),
      ).toBeInTheDocument();
    });

    it('rejects battery percentages outside the valid range', () => {
      const telemetry = {
        ...telemetryFixture,
        battery_remaining: 120,
      };

      renderTelemetryPanel(telemetry);

      expect(
        getMetricCard('BATTERY').getByText('N/A'),
      ).toBeInTheDocument();

      expect(
        getMetricCard('BATTERY').getByText('Unavailable'),
      ).toBeInTheDocument();
    });

    it('rejects signal quality outside the valid range', () => {
      const telemetry = {
        ...telemetryFixture,
        signal_quality: 15,
      };

      renderTelemetryPanel(telemetry);

      expect(
        getMetricCard('SIGNAL QUALITY').getByText('N/A'),
      ).toBeInTheDocument();

      expect(
        getMetricCard('SIGNAL QUALITY').getByText('Unavailable'),
      ).toBeInTheDocument();
    });

    it('displays negative latency as unavailable', () => {
      const telemetry = {
        ...telemetryFixture,
        latency: -10,
      };

      renderTelemetryPanel(telemetry);

      const latency = getMetricCard('LATENCY');

      expect(
        latency.getByText('-10 ms'),
      ).toBeInTheDocument();

      expect(
        latency.getByText('Unavailable'),
      ).toBeInTheDocument();
    });

    it('displays N/A for invalid numeric sensor readings', () => {
      const telemetry = {
        ...telemetryFixture,
        imu_acc_x: null,
        imu_rot_y: null,
        orientation_x: null,
        location_altitude: null,
      };

      renderTelemetryPanel(telemetry);

      expect(screen.getAllByText('N/A').length).toBeGreaterThan(0);
    });

    it('displays an unavailable location message when coordinates are missing', () => {
      const telemetry = {
        ...telemetryFixture,
        location_latitude: null,
        location_longitude: null,
      };

      renderTelemetryPanel(telemetry);

      expect(
        screen.getByText('No valid location readings are available.'),
      ).toBeInTheDocument();

      expect(screen.queryByText('Latitude')).not.toBeInTheDocument();
      expect(screen.queryByText('Longitude')).not.toBeInTheDocument();
    });

    it('displays an unavailable location message when coordinates are invalid', () => {
      const telemetry = {
        ...telemetryFixture,
        location_latitude: Number.NaN,
        location_longitude: 151.2093,
      };

      renderTelemetryPanel(telemetry);

      expect(
        screen.getByText('No valid location readings are available.'),
      ).toBeInTheDocument();
    });

    it('displays valid location coordinates', () => {
      renderTelemetryPanel();

      expect(screen.getByText('LATEST LOCATION')).toBeInTheDocument();

      expect(screen.getByText('-33.86880')).toBeInTheDocument();
      expect(screen.getByText('151.20930')).toBeInTheDocument();
      expect(screen.getByText('5.0 m')).toBeInTheDocument();
    });
  });

  describe('Beacon and Satellite tabs', () => {
    it('shows the Beacon tab by default', () => {
      renderTelemetryPanel();

      expect(
        screen.getByRole('tab', { name: 'Beacon' }),
      ).toHaveAttribute('aria-selected', 'true');

      expect(
        screen.getByRole('tabpanel', {
          name: 'Beacon',
        }),
      ).toBeInTheDocument();
    });

    it('switches to the Satellite tab when clicked', async () => {
      renderTelemetryPanel();

      fireEvent.click(
        screen.getByRole('tab', { name: 'Satellite' }),
      );

      expect(
        screen.getByRole('tab', { name: 'Satellite' }),
      ).toHaveAttribute('aria-selected', 'true');

      expect(
        await screen.findByText('ANT61 Test Satellite'),
      ).toBeInTheDocument();
    });

    it('displays an empty state when the Beacon has no Satellite assignment', () => {
      const beacon = {
        ...beaconFixture,
        satellite_uid: null,
      } as unknown as Beacon;

      renderTelemetryPanel(telemetryFixture, beacon);

      fireEvent.click(
        screen.getByRole('tab', { name: 'Satellite' }),
      );

      expect(
        screen.getByRole('heading', {
          name: 'No Satellite Assigned',
        }),
      ).toBeInTheDocument();

      expect(getSatelliteByUid).not.toHaveBeenCalled();
    });

    it('retrieves and displays the associated Satellite record', async () => {
      vi.mocked(getSatelliteByUid).mockResolvedValue(
        satelliteFixture,
      );

      renderTelemetryPanel();

      fireEvent.click(
        screen.getByRole('tab', { name: 'Satellite' }),
      );

      await waitFor(() => {
        expect(getSatelliteByUid).toHaveBeenCalledWith(
          beaconFixture.satellite_uid,
        );
      });

      expect(
        await screen.findByText('ANT61 Test Satellite'),
      ).toBeInTheDocument();

      expect(screen.getByText('12345')).toBeInTheDocument();
      expect(screen.getByText('Active')).toBeInTheDocument();

      expect(
        screen.getByText('SATELLITE INFORMATION'),
      ).toBeInTheDocument();
    });

    it('displays Satellite launch information', async () => {
      vi.mocked(getSatelliteByUid).mockResolvedValue(
        satelliteFixture,
      );

      renderTelemetryPanel();

      fireEvent.click(
        screen.getByRole('tab', { name: 'Satellite' }),
      );

      expect(
        await screen.findByText('Vandenberg Space Force Base'),
      ).toBeInTheDocument();

      expect(
        screen.getByText('LAUNCH INFORMATION'),
      ).toBeInTheDocument();

      expect(
        screen.getByText('ORBITAL PARAMETERS'),
      ).toBeInTheDocument();

      expect(
        screen.getByText('MISSION INFORMATION'),
      ).toBeInTheDocument();
    });

    it('displays an error when no Satellite record is found', async () => {
      vi.mocked(getSatelliteByUid).mockRejectedValue(
        new Error('Satellite not found'),
      );

      renderTelemetryPanel();

      fireEvent.click(
        screen.getByRole('tab', { name: 'Satellite' }),
      );

      expect(
        await screen.findByRole('alert'),
      ).toHaveTextContent('Satellite not found');
    });

    it('displays an error when the Satellite request fails', async () => {
      vi.mocked(getSatelliteByUid).mockRejectedValue(
        new Error('Satellite API unavailable'),
      );

      renderTelemetryPanel();

      fireEvent.click(
        screen.getByRole('tab', { name: 'Satellite' }),
      );

      expect(
        await screen.findByRole('alert'),
      ).toHaveTextContent('Satellite API unavailable');
    });
  });
});
