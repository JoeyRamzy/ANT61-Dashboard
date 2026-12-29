
/*
 * Beacon Panel Tests
 *
 * Verifies Beacon rendering, grouping, filtering, selection,
 * notifications, collapse controls and display states.
 */

import { describe, it, expect, vi } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { ComponentProps } from 'react';

import BeaconPanel from '../../components/BeaconPanel';
import type { Beacon } from '../../api/telemetry';

type BeaconPanelTestProps = ComponentProps<typeof BeaconPanel>;

const teamOne = '11111111-1111-1111-1111-111111111111';
const teamTwo = '22222222-2222-2222-2222-222222222222';

const satelliteOne = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const satelliteTwo = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

const beaconOne: Beacon = {
  uid: '985141ba-f0f6-44bd-81ff-31a91fdf1925',
  alias: 'Beacon Alpha',
  status: 'activated',
  team_uid: teamOne,
  satellite_uid: satelliteOne,
  location: null,
};

const beaconTwo: Beacon = {
  uid: '25d452c2-c52a-49f5-bfc0-5c0000000002',
  alias: 'Beacon Beta',
  status: 'deactivated',
  team_uid: teamOne,
  satellite_uid: satelliteOne,
  location: null,
};

const beaconThree: Beacon = {
  uid: '33333333-3333-3333-3333-333333333333',
  alias: 'Beacon Gamma',
  status: 'activated',
  team_uid: teamTwo,
  satellite_uid: satelliteTwo,
  location: null,
};

const defaultBeacons = [
  beaconOne,
  beaconTwo,
  beaconThree,
];

function createProps(
  overrides: Partial<BeaconPanelTestProps> = {}
): BeaconPanelTestProps {
  return {
    beacons: defaultBeacons,
    filteredBeacons: defaultBeacons,

    selectedBeaconUid: null,
    hoveredBeaconUid: null,

    teamFilter: 'all',
    satelliteFilter: 'all',

    onTeamFilterChange: vi.fn(),
    onSatelliteFilterChange: vi.fn(),

    onSelectBeacon: vi.fn(),
    onHoverBeacon: vi.fn(),
    onClearSelection: vi.fn(),

    hideOtherBeacons: false,
    onHideOtherBeaconsChange: vi.fn(),

    unseenCountsByBeacon: {},
    onMarkAllSeen: vi.fn(),

    loading: false,
    error: null,

    ...overrides,
  };
}

function renderBeaconPanel(
  overrides: Partial<BeaconPanelTestProps> = {}
) {
  const props = createProps(overrides);

  const result = render(
    <BeaconPanel {...props} />
  );

  return {
    ...result,
    props,
  };
}

describe('BeaconPanel', () => {
  describe('Beacon rendering', () => {
    it('renders the panel heading and Beacon count', () => {
      renderBeaconPanel();

      expect(
        screen.getByText('BEACON CONTROL')
      ).toBeInTheDocument();

      expect(
        screen.getByText('3 of 3 Beacons')
      ).toBeInTheDocument();
    });

    it('renders Beacon aliases, shortened IDs and statuses', () => {
      renderBeaconPanel();

      expect(
        screen.getByText('Beacon Alpha')
      ).toBeInTheDocument();

      expect(
        screen.getByText('Beacon ID: 985141ba')
      ).toBeInTheDocument();

      expect(
        screen.getAllByText('activated').length
      ).toBeGreaterThan(0);

      expect(
        screen.getByText('deactivated')
      ).toBeInTheDocument();
    });

    it('displays an alternative name when a Beacon has no alias', () => {
      const unnamedBeacon: Beacon = {
        ...beaconOne,
        alias: null,
      };

      renderBeaconPanel({
        beacons: [unnamedBeacon],
        filteredBeacons: [unnamedBeacon],
      });

      expect(
        screen.getByText('Unnamed Beacon')
      ).toBeInTheDocument();
    });

    it('groups Beacons by Team and Satellite', () => {
      renderBeaconPanel();

      expect(
        screen.getByText(`TEAM ${teamOne.slice(0, 8)}`)
      ).toBeInTheDocument();

      expect(
        screen.getByText(`TEAM ${teamTwo.slice(0, 8)}`)
      ).toBeInTheDocument();

      expect(
        screen.getByText(`SATELLITE ${satelliteOne.slice(0, 8)}`)
      ).toBeInTheDocument();

      expect(
        screen.getByText(`SATELLITE ${satelliteTwo.slice(0, 8)}`)
      ).toBeInTheDocument();
    });

    it('displays the unassigned Team and Satellite groups', () => {
      const unassignedBeacon: Beacon = {
        ...beaconOne,
        uid: '44444444-4444-4444-4444-444444444444',
        alias: 'Unassigned Beacon',
        team_uid: null,
        satellite_uid: null,
      };

      renderBeaconPanel({
        beacons: [unassignedBeacon],
        filteredBeacons: [unassignedBeacon],
      });

      expect(
        screen.getByText('UNASSIGNED TEAM')
      ).toBeInTheDocument();

      expect(
        screen.getByText('UNASSIGNED SATELLITE')
      ).toBeInTheDocument();
    });
  });

  describe('Beacon selection and hovering', () => {
    it('calls onSelectBeacon when a Beacon is selected', async () => {
      const user = userEvent.setup();

      const { props } = renderBeaconPanel();

      await user.click(
        screen.getByText('Beacon Alpha')
      );

      expect(props.onSelectBeacon).toHaveBeenCalledWith(
        beaconOne.uid
      );
    });

    it('calls onHoverBeacon when a Beacon is hovered', () => {
      const { props } = renderBeaconPanel();

      const beaconRow = screen.getByText(
        'Beacon Alpha'
      ).closest('.beacon-panel__beacon-row');

      expect(beaconRow).not.toBeNull();

      fireEvent.mouseEnter(beaconRow!);

      expect(props.onHoverBeacon).toHaveBeenCalledWith(
        beaconOne.uid
      );

      fireEvent.mouseLeave(beaconRow!);

      expect(props.onHoverBeacon).toHaveBeenCalledWith(null);
    });

    it('displays the Back to Map button when a Beacon is selected', () => {
      renderBeaconPanel({
        selectedBeaconUid: beaconOne.uid,
      });

      expect(
        screen.getByRole('button', {
          name: 'Back to Map',
        })
      ).toBeInTheDocument();
    });

    it('calls onClearSelection when Back to Map is clicked', async () => {
      const user = userEvent.setup();

      const { props } = renderBeaconPanel({
        selectedBeaconUid: beaconOne.uid,
      });

      await user.click(
        screen.getByRole('button', {
          name: 'Back to Map',
        })
      );

      expect(
        props.onClearSelection
      ).toHaveBeenCalledTimes(1);
    });

    it('allows the Hide other beacons setting to be changed', async () => {
      const user = userEvent.setup();

      const { props } = renderBeaconPanel({
        selectedBeaconUid: beaconOne.uid,
        hideOtherBeacons: false,
      });

      await user.click(
        screen.getByRole('switch', {
          name: 'Hide other beacons',
        })
      );

      expect(
        props.onHideOtherBeaconsChange
      ).toHaveBeenCalledWith(true);
    });
  });

  describe('Team and Satellite filters', () => {
    it('calls onTeamFilterChange when the Team filter changes', async () => {
      const user = userEvent.setup();

      const { props } = renderBeaconPanel();

      const teamFilter = screen.getAllByRole('combobox')[0];

      await user.click(teamFilter);

      await user.click(
        await screen.findByRole('option', {
          name: `Team ${teamOne.slice(0, 8)}`,
        })
      );

      expect(
        props.onTeamFilterChange
      ).toHaveBeenCalledWith(teamOne);
    });

    it('calls onSatelliteFilterChange when the Satellite filter changes', async () => {
      const user = userEvent.setup();

      const { props } = renderBeaconPanel();

      const satelliteFilter = screen.getAllByRole('combobox')[1];

      await user.click(satelliteFilter);

      await user.click(
        await screen.findByRole('option', {
          name: `Satellite ${satelliteOne.slice(0, 8)}`,
        })
      );

      expect(
        props.onSatelliteFilterChange
      ).toHaveBeenCalledWith(satelliteOne);
    });

    it('renders the Beacons supplied through filteredBeacons', () => {
      renderBeaconPanel({
        filteredBeacons: [beaconOne],
      });

      expect(
        screen.getByText('Beacon Alpha')
      ).toBeInTheDocument();

      expect(
        screen.queryByText('Beacon Beta')
      ).not.toBeInTheDocument();

      expect(
        screen.queryByText('Beacon Gamma')
      ).not.toBeInTheDocument();

      expect(
        screen.getByText('1 of 3 Beacons')
      ).toBeInTheDocument();
    });
  });

  describe('Team and Satellite group controls', () => {
    it('collapses and expands a Team group', async () => {
      const user = userEvent.setup();

      renderBeaconPanel();

      const teamHeading = screen.getByRole('button', {
        name: `Team ${teamOne.slice(0, 8)}`,
      });

      expect(
        screen.getByText('Beacon Alpha')
      ).toBeInTheDocument();

      await user.click(teamHeading);

      expect(teamHeading).toHaveAttribute(
        'aria-expanded',
        'false'
      );

      await waitFor(() => {
        expect(
          screen.queryByText('Beacon Alpha')
        ).not.toBeInTheDocument();
      });

      await user.click(teamHeading);

      expect(teamHeading).toHaveAttribute(
        'aria-expanded',
        'true'
      );

      expect(
        await screen.findByText('Beacon Alpha')
      ).toBeInTheDocument();
    });

    it('collapses and expands a Satellite group independently', async () => {
      const user = userEvent.setup();

      renderBeaconPanel();

      const satelliteHeading = screen.getByRole('button', {
        name: `Satellite ${satelliteOne.slice(0, 8)}`,
      });

      await user.click(satelliteHeading);

      expect(satelliteHeading).toHaveAttribute(
        'aria-expanded',
        'false'
      );

      await waitFor(() => {
        expect(
          screen.queryByText('Beacon Alpha')
        ).not.toBeInTheDocument();
      });

      await user.click(satelliteHeading);

      expect(satelliteHeading).toHaveAttribute(
        'aria-expanded',
        'true'
      );

      expect(
        await screen.findByText('Beacon Alpha')
      ).toBeInTheDocument();
    });

    it('supports keyboard interaction on group headings', () => {
      renderBeaconPanel();

      const teamHeading = screen.getByRole('button', {
        name: `Team ${teamOne.slice(0, 8)}`,
      });

      fireEvent.keyDown(teamHeading, {
        key: 'Enter',
      });

      expect(teamHeading).toHaveAttribute(
        'aria-expanded',
        'false'
      );
    });
  });

  describe('Unseen-message notifications', () => {
    it('displays unseen-message counts for individual Beacons', () => {
      renderBeaconPanel({
        unseenCountsByBeacon: {
          [beaconOne.uid]: 3,
          [beaconTwo.uid]: 2,
        },
      });

      expect(
        screen.getByText('MARK ALL SEEN')
      ).toBeInTheDocument();

      expect(
        screen.getByText('5')
      ).toBeInTheDocument();
    });

    it('does not display notification controls when there are no unseen messages', () => {
      renderBeaconPanel({
        unseenCountsByBeacon: {},
      });

      expect(
        screen.queryByText('MARK ALL SEEN')
      ).not.toBeInTheDocument();

      expect(
        screen.queryByRole('checkbox', {
          name: 'Show all Beacons',
        })
      ).not.toBeInTheDocument();
    });

    it('calls onMarkAllSeen when Mark All Seen is clicked', async () => {
      const user = userEvent.setup();

      const { props } = renderBeaconPanel({
        unseenCountsByBeacon: {
          [beaconOne.uid]: 3,
          [beaconTwo.uid]: 2,
        },
      });

      await user.click(
        screen.getByText('MARK ALL SEEN')
      );

      expect(
        props.onMarkAllSeen
      ).toHaveBeenCalledTimes(1);
    });

    it('shows only Beacons with unseen messages when the toggle is disabled', async () => {
      const user = userEvent.setup();

      renderBeaconPanel({
        unseenCountsByBeacon: {
          [beaconOne.uid]: 2,
        },
      });

      const showAllCheckbox = screen.getByRole(
        'checkbox',
        {
          name: 'Show all Beacons',
        }
      );

      expect(showAllCheckbox).toBeChecked();

      await user.click(showAllCheckbox);

      expect(
        screen.getByText('Beacon Alpha')
      ).toBeInTheDocument();

      expect(
        screen.queryByText('Beacon Beta')
      ).not.toBeInTheDocument();

      expect(
        screen.queryByText('Beacon Gamma')
      ).not.toBeInTheDocument();

      expect(
        screen.getByText('1 of 3 Beacons')
      ).toBeInTheDocument();
    });

    it('restores all filtered Beacons when the Show All toggle is enabled', async () => {
      const user = userEvent.setup();

      renderBeaconPanel({
        unseenCountsByBeacon: {
          [beaconOne.uid]: 2,
        },
      });

      const showAllCheckbox = screen.getByRole(
        'checkbox',
        {
          name: 'Show all Beacons',
        }
      );

      await user.click(showAllCheckbox);

      await user.click(showAllCheckbox);

      expect(
        screen.getByText('Beacon Alpha')
      ).toBeInTheDocument();

      expect(
        screen.getByText('Beacon Beta')
      ).toBeInTheDocument();

      expect(
        screen.getByText('Beacon Gamma')
      ).toBeInTheDocument();
    });

    it('automatically disables the unseen-only filter when all unseen counts become zero', async () => {
      const { rerender, props } = renderBeaconPanel({
        unseenCountsByBeacon: {
          [beaconOne.uid]: 2,
        },
      });

      const showAllCheckbox = screen.getByRole(
        'checkbox',
        {
          name: 'Show all Beacons',
        }
      );

      fireEvent.click(showAllCheckbox);

      expect(
        screen.queryByText('Beacon Beta')
      ).not.toBeInTheDocument();

      rerender(
        <BeaconPanel
          {...props}
          unseenCountsByBeacon={{}}
        />
      );

      await waitFor(() => {
        expect(
          screen.getByText('Beacon Beta')
        ).toBeInTheDocument();
      });

      expect(
        screen.getByText('3 of 3 Beacons')
      ).toBeInTheDocument();
    });
  });

  describe('Panel collapse controls', () => {
    it('collapses the panel when the collapse button is clicked', async () => {
      const user = userEvent.setup();

      const { container } = renderBeaconPanel();

      const collapseButton = screen.getByRole(
        'button',
        {
          name: 'Collapse Beacon panel',
        }
      );

      await user.click(collapseButton);

      expect(
        collapseButton
      ).toHaveAttribute('aria-expanded', 'false');

      expect(
        container.querySelector('.beacon-panel')
      ).toHaveClass('beacon-panel--collapsed');
    });

    it('expands the panel when the expand button is clicked', async () => {
      const user = userEvent.setup();

      renderBeaconPanel();

      await user.click(
        screen.getByRole('button', {
          name: 'Collapse Beacon panel',
        })
      );

      await user.click(
        screen.getByRole('button', {
          name: 'Expand Beacon panel',
        })
      );

      expect(
        screen.getByRole('button', {
          name: 'Collapse Beacon panel',
        })
      ).toHaveAttribute('aria-expanded', 'true');
    });

    it('automatically expands the panel when a Beacon becomes selected', async () => {
      const { rerender, props, container } =
        renderBeaconPanel();

      const collapseButton = screen.getByRole(
        'button',
        {
          name: 'Collapse Beacon panel',
        }
      );

      fireEvent.click(collapseButton);

      expect(
        container.querySelector('.beacon-panel')
      ).toHaveClass('beacon-panel--collapsed');

      rerender(
        <BeaconPanel
          {...props}
          selectedBeaconUid={beaconOne.uid}
        />
      );

      await waitFor(() => {
        expect(
          container.querySelector('.beacon-panel')
        ).not.toHaveClass('beacon-panel--collapsed');
      });
    });
  });

  describe('Loading, error and empty states', () => {
    it('displays a loading indicator while Beacons are loading', () => {
      renderBeaconPanel({
        loading: true,
      });

      expect(
        screen.getByRole('progressbar')
      ).toBeInTheDocument();
    });

    it('displays an error message when loading fails', () => {
      renderBeaconPanel({
        error: 'Failed to load Beacons.',
      });

      expect(
        screen.getByText('Failed to load Beacons.')
      ).toBeInTheDocument();
    });

    it('displays an empty message when no Beacons match the filters', () => {
      renderBeaconPanel({
        filteredBeacons: [],
      });

      expect(
        screen.getByText(
          'No Beacons match these filters.'
        )
      ).toBeInTheDocument();
    });

    it('displays an empty message when no Beacons have unseen messages', async () => {
      const user = userEvent.setup();

      renderBeaconPanel({
        unseenCountsByBeacon: {
          [beaconOne.uid]: 1,
        },
        filteredBeacons: [],
      });

      await user.click(
        screen.getByRole('checkbox', {
          name: 'Show all Beacons',
        })
      );

      expect(
        screen.getByText(
          'No Beacons have unseen incoming messages.'
        )
      ).toBeInTheDocument();
    });
  });
});
