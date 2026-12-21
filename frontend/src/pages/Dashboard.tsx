
import { useEffect, useMemo, useState } from 'react';

import WorldMap from '../components/WorldMap';
import BeaconPanel from '../components/BeaconPanel';

import {
  getBeaconLocations,
  type Beacon,
} from '../api/telemetry';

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

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /**
   * Fetch Beacon locations from the backend.
   */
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

  /**
   * Apply Team and Satellite filters.
   */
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

  /**
   * Toggle Beacon selection.
   *
   * Clicking the currently selected Beacon deselects it.
   * Clicking a different Beacon selects the new one.
   */
  const handleSelectBeacon = (uid: string) => {
    setSelectedBeaconUid((currentUid) =>
      currentUid === uid ? null : uid
    );
  };

  /**
   * Clear the current selection and hover.
   *
   * Used when clicking the map background.
   */
  const handleClearSelection = () => {
    setSelectedBeaconUid(null);
    setHoveredBeaconUid(null);
  };

  /**
   * Clear selection and hover if a Beacon
   * is removed from the filtered results.
   */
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
      style={{
        position: 'relative',
        width: '100%',
        height: 'calc(100dvh - 72px)',
        maxHeight: 'calc(100dvh - 72px)',
        minHeight: 0,
        overflow: 'hidden',
        margin: 0,
        padding: 0,
        backgroundColor: '#111318',
      }}
    >
      {/* World map */}
      <WorldMap
        beacons={filteredBeacons}
        selectedBeaconUid={selectedBeaconUid}
        hoveredBeaconUid={hoveredBeaconUid}
        onSelectBeacon={handleSelectBeacon}
        onHoverBeacon={setHoveredBeaconUid}
        onClearSelection={handleClearSelection}
      />

      {/* Beacon control panel */}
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
        loading={loading}
        error={error}
      />
    </div>
  );
}

export default Dashboard;
