
/*
 * Beacon Panel Cypress Tests
 *
 * Verifies Beacon rendering and user interactions
 * using Cypress Component Testing.
 */

import { mount } from 'cypress/react';

import BeaconPanel from '../../../components/BeaconPanel';
import type { Beacon } from '../../../api/telemetry';

const teamOne = '11111111-1111-1111-1111-111111111111';
const satelliteOne = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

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

const beacons = [beaconOne, beaconTwo];

describe('BeaconPanel - Cypress Component Tests', () => {
  it('renders the Beacon panel and its Beacons', () => {
    mount(
      <BeaconPanel
        beacons={beacons}
        filteredBeacons={beacons}
        selectedBeaconUid={null}
        hoveredBeaconUid={null}
        teamFilter="all"
        satelliteFilter="all"
        onTeamFilterChange={() => {}}
        onSatelliteFilterChange={() => {}}
        onSelectBeacon={() => {}}
        onHoverBeacon={() => {}}
        onClearSelection={() => {}}
        hideOtherBeacons={false}
        onHideOtherBeaconsChange={() => {}}
        unseenCountsByBeacon={{}}
        onMarkAllSeen={() => {}}
        loading={false}
        error={null}
      />
    );

    cy.contains('BEACON CONTROL').should('be.visible');
    cy.contains('Beacon Alpha').should('be.visible');
    cy.contains('Beacon Beta').should('be.visible');
    cy.contains('2 of 2 Beacons').should('be.visible');
  });

  it('calls the selection callback when a Beacon is clicked', () => {
    const onSelectBeacon = cy.stub();

    mount(
      <BeaconPanel
        beacons={beacons}
        filteredBeacons={beacons}
        selectedBeaconUid={null}
        hoveredBeaconUid={null}
        teamFilter="all"
        satelliteFilter="all"
        onTeamFilterChange={() => {}}
        onSatelliteFilterChange={() => {}}
        onSelectBeacon={onSelectBeacon}
        onHoverBeacon={() => {}}
        onClearSelection={() => {}}
        hideOtherBeacons={false}
        onHideOtherBeaconsChange={() => {}}
        unseenCountsByBeacon={{}}
        onMarkAllSeen={() => {}}
        loading={false}
        error={null}
      />
    );

    cy.contains('Beacon Alpha').click();

    cy.wrap(onSelectBeacon).should(
      'have.been.calledWith',
      beaconOne.uid
    );
  });
});
