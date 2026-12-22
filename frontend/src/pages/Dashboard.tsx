
import { useEffect, useMemo, useState } from 'react';

import WorldMap from '../components/WorldMap';
import BeaconPanel from '../components/BeaconPanel';
import TelemetryPanel from '../components/TelemetryPanel';
import MissionControlPanel from '../components/MissionControlPanel';

import {
  getBeaconLocations,
  type Beacon,
} from '../api/telemetry';

import './Dashboard.css';

const ALL_FILTER = 'all';
const UNASSIGNED_FILTER = '__unassigned__';

function Dashboard() {
  const [beacons, setBeacons] = useState<Beacon[]>([]);

  const [selectedBeaconUid, setSelectedBeaconUid] =
    useState<string | null>(null);

  const [hoveredBeaconUid, setHoveredBeaconUid] =
    useState<string | null>(null);

  const [teamFilter, setTeamFilter] = useState(ALL_FILTER);
  const [satelliteFilter, setSatelliteFilter] = useState(ALL_FILTER);

  const [hideOtherBeacons, setHideOtherBeacons] =
    useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch Beacon locations.
  useEffect(() => {
    async function fetchBeacons() {
      try {
        const data = await getBeaconLocations();

        setBeacons(data);
        setError(null);
      } catch (err) {
        console.error('Error fetching Beacon locations:', err);

        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load Beacon locations.'
        );
      } finally {
        setLoading(false);
      }
    }

    fetchBeacons();
  }, []);

  // Apply Team and Satellite filters.
  const filteredBeacons = useMemo(() => {
    return beacons.filter((beacon) => {
      const matchesTeam =
        teamFilter === ALL_FILTER ||
        (teamFilter === UNASSIGNED_FILTER
          ? beacon.team_uid === null
          : beacon.team_uid === teamFilter);

      const matchesSatellite =
        satelliteFilter === ALL_FILTER ||
        (satelliteFilter === UNASSIGNED_FILTER
          ? beacon.satellite_uid === null
          : beacon.satellite_uid === satelliteFilter);

      return matchesTeam && matchesSatellite;
    });
  }, [beacons, teamFilter, satelliteFilter]);

  // Determine which Beacons should appear on the map.
  const mapBeacons = useMemo(() => {
    if (!hideOtherBeacons || !selectedBeaconUid) {
      return filteredBeacons;
    }

    return filteredBeacons.filter(
      (beacon) => beacon.uid === selectedBeaconUid
    );
  }, [
    filteredBeacons,
    hideOtherBeacons,
    selectedBeaconUid,
  ]);

  // Get the complete selected Beacon object.
  const selectedBeacon = useMemo(
    () =>
      beacons.find(
        (beacon) => beacon.uid === selectedBeaconUid
      ) ?? null,
    [beacons, selectedBeaconUid]
  );

  const isBeaconSelected = selectedBeacon !== null;

  // Toggle Beacon selection.
  const handleSelectBeacon = (uid: string) => {
    setSelectedBeaconUid((currentUid) =>
      currentUid === uid ? null : uid
    );
  };

  // Return to the original map view.
  const handleClearSelection = () => {
    setSelectedBeaconUid(null);
    setHoveredBeaconUid(null);
    setHideOtherBeacons(false);
  };

  // Reset the switch when no Beacon is selected.
  useEffect(() => {
    if (!selectedBeaconUid) {
      setHideOtherBeacons(false);
    }
  }, [selectedBeaconUid]);

  // Clear selection and hover if a Beacon is filtered out.
  useEffect(() => {
    if (
      selectedBeaconUid &&
      !filteredBeacons.some(
        (beacon) => beacon.uid === selectedBeaconUid
      )
    ) {
      setSelectedBeaconUid(null);
    }

    if (
      hoveredBeaconUid &&
      !filteredBeacons.some(
        (beacon) => beacon.uid === hoveredBeaconUid
      )
    ) {
      setHoveredBeaconUid(null);
    }
  }, [
    filteredBeacons,
    selectedBeaconUid,
    hoveredBeaconUid,
  ]);

  return (
    <div
      className={`dashboard ${
        isBeaconSelected ? 'dashboard--selected' : ''
      }`}
    >
      {/* Map */}
      <div className="dashboard__map">
        <WorldMap
          beacons={mapBeacons}
          selectedBeaconUid={selectedBeaconUid}
          hoveredBeaconUid={hoveredBeaconUid}
          onSelectBeacon={handleSelectBeacon}
          onHoverBeacon={setHoveredBeaconUid}
          onClearSelection={handleClearSelection}
        />
      </div>

      {/* Beacon selection panel */}
      <BeaconPanel
        beacons={beacons}
        filteredBeacons={filteredBeacons}
        selectedBeaconUid={selectedBeaconUid}
        hoveredBeaconUid={hoveredBeaconUid}
        teamFilter={teamFilter}
        satelliteFilter={satelliteFilter}
        onTeamFilterChange={setTeamFilter}
        onSatelliteFilterChange={setSatelliteFilter}
        onSelectBeacon={handleSelectBeacon}
        onHoverBeacon={setHoveredBeaconUid}
        onClearSelection={handleClearSelection}
        hideOtherBeacons={hideOtherBeacons}
        onHideOtherBeaconsChange={setHideOtherBeacons}
        loading={loading}
        error={error}
      />

      {/* Beacon and Satellite information */}
      {selectedBeacon && (
        <TelemetryPanel beacon={selectedBeacon} />
      )}

      {/* Mission Control */}
      {selectedBeacon && (
        <MissionControlPanel beacon={selectedBeacon} />
      )}
    </div>
  );
}

export default Dashboard;
