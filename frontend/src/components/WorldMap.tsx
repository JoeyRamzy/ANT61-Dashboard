
import { useEffect, useRef } from 'react';

import {
  MapContainer,
  TileLayer,
  Marker,
  useMap,
  useMapEvents,
} from 'react-leaflet';

import { divIcon } from 'leaflet';
import { renderToString } from 'react-dom/server';
import SatelliteAltIcon from '@mui/icons-material/SatelliteAlt';

import type { Beacon } from '../api/telemetry';

import './WorldMap.css';

const YELLOW = 'rgb(242, 205, 88)';
const MAP_LAYOUT_TRANSITION_MS = 650;

interface WorldMapProps {
  beacons: Beacon[];
  selectedBeaconUid: string | null;
  hoveredBeaconUid: string | null;
  onSelectBeacon: (uid: string) => void;
  onHoverBeacon: (uid: string | null) => void;
  onClearSelection: () => void;
}

/**
 * Dynamically adjusts the minimum map zoom
 * according to the map container's available height.
 */
function ResponsiveMapZoom() {
  const map = useMap();

  const previousMinimumZoom = useRef<number | null>(null);

  useEffect(() => {
    let resizeTimeout: ReturnType<typeof setTimeout>;

    const updateMinimumZoom = () => {
      map.invalidateSize({ pan: false });

      const mapHeight = map.getSize().y;

      if (mapHeight <= 0) return;

      // At zoom 0, the projected world map is 256px high.
      const requiredZoom = Math.log2(mapHeight / 256);

      const minimumZoom = Math.max(0, requiredZoom);

      const currentZoom = map.getZoom();
      const previousMinimum = previousMinimumZoom.current;

      map.setMinZoom(minimumZoom);

      if (previousMinimum === null) {
        map.setZoom(minimumZoom, { animate: false });
      } else if (
        currentZoom <= previousMinimum + 0.05
      ) {
        map.setZoom(minimumZoom, { animate: false });
      } else if (currentZoom < minimumZoom) {
        map.setZoom(minimumZoom, { animate: false });
      }

      previousMinimumZoom.current = minimumZoom;
    };

    const handleResize = () => {
      clearTimeout(resizeTimeout);

      resizeTimeout = setTimeout(updateMinimumZoom, 100);
    };

    updateMinimumZoom();

    const resizeObserver = new ResizeObserver(handleResize);

    resizeObserver.observe(map.getContainer());

    window.addEventListener('resize', handleResize);

    return () => {
      clearTimeout(resizeTimeout);
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
    };
  }, [map]);

  return null;
}

/**
 * Centres the selected Beacon after the map layout
 * has finished transitioning to its new dimensions.
 */
function SelectedBeaconFocus({
  beacons,
  selectedBeaconUid,
}: {
  beacons: Beacon[];
  selectedBeaconUid: string | null;
}) {
  const map = useMap();

  const selectedBeacon = beacons.find(
    (beacon) => beacon.uid === selectedBeaconUid
  );

  const latitude =
    selectedBeacon?.location?.location_latitude ?? null;

  const longitude =
    selectedBeacon?.location?.location_longitude ?? null;

  useEffect(() => {
    if (
      !selectedBeaconUid ||
      latitude === null ||
      longitude === null
    ) {
      return;
    }

    const target: [number, number] = [
      latitude,
      longitude,
    ];

    // Wait for the dashboard's map resize transition to finish.
    const focusTimeout = setTimeout(() => {
      // Make Leaflet recalculate the final map dimensions.
      map.invalidateSize({ pan: false });

      // Centre the selected Beacon using the final map dimensions.
      map.setView(target, map.getZoom(), {
        animate: true,
        duration: 0.6,
      });
    }, MAP_LAYOUT_TRANSITION_MS);

    return () => {
      clearTimeout(focusTimeout);
    };
  }, [
    map,
    selectedBeaconUid,
    latitude,
    longitude,
  ]);

  return null;
}

/**
 * Detects clicks on the map background.
 *
 * Clicking an empty area of the map clears
 * the currently selected Beacon.
 */
function MapBackgroundClick({
  onClearSelection,
}: {
  onClearSelection: () => void;
}) {
  useMapEvents({
    click: (event) => {
      const target = event.originalEvent.target;

      if (!(target instanceof Element)) return;

      // Ignore clicks on markers and map controls.
      if (
        target.closest(
          '.leaflet-marker-icon, .leaflet-control'
        )
      ) {
        return;
      }

      onClearSelection();
    },
  });

  return null;
}

/**
 * Creates the custom Beacon marker.
 */
function createBeaconIcon(
  beaconName: string,
  isHovered: boolean,
  isDimmed: boolean
) {
  const iconHTML = renderToString(
    <div
      className={[
        'beacon-marker-content',
        isHovered ? 'is-hovered' : '',
        isDimmed ? 'is-dimmed' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <SatelliteAltIcon
        className="beacon-icon"
        style={{
          color: YELLOW,
          fontSize: '32px',
        }}
      />

      <span className="beacon-label">
        {beaconName}
      </span>
    </div>
  );

  return divIcon({
    className: 'beacon-map-icon',
    html: iconHTML,
    iconSize: [100, 58],
    iconAnchor: [50, 16],
  });
}

/**
 * Main World Map component.
 */
function WorldMap({
  beacons,
  selectedBeaconUid,
  hoveredBeaconUid,
  onSelectBeacon,
  onHoverBeacon,
  onClearSelection,
}: WorldMapProps) {
  // Determine which Beacon should be highlighted.
  const activeBeaconUid =
    hoveredBeaconUid ?? selectedBeaconUid;

  return (
    <MapContainer
      center={[0, 0]}
      zoom={2}
      minZoom={0}
      maxZoom={5}
      zoomSnap={0.1}
      zoomControl={true}
      maxBounds={[
        [-85, -Infinity],
        [85, Infinity],
      ]}
      maxBoundsViscosity={1.0}
      style={{
        height: '100%',
        width: '100%',
        backgroundColor: '#1a1a1a',
      }}
    >
      {/* Responsive zoom controller */}
      <ResponsiveMapZoom />

      {/* Centre the selected Beacon after resizing */}
      <SelectedBeaconFocus
        beacons={beacons}
        selectedBeaconUid={selectedBeaconUid}
      />

      {/* Detect clicks on the map background */}
      <MapBackgroundClick
        onClearSelection={onClearSelection}
      />

      {/* Base map layer */}
      <TileLayer
        attribution="Tiles &copy; Esri — Sources: Esri, HERE, Garmin, OpenStreetMap contributors"
        url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
        maxZoom={16}
      />

      {/* Map labels and geographical references */}
      <TileLayer
        url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}"
        maxZoom={16}
      />

      {/* Beacon markers */}
      {beacons.map((beacon) => {
        if (!beacon.location) return null;

        const isHovered =
          activeBeaconUid === beacon.uid;

        const isDimmed =
          activeBeaconUid !== null && !isHovered;

        const beaconName =
          beacon.alias || 'Unnamed Beacon';

        return (
          <Marker
            key={beacon.uid}
            position={[
              beacon.location.location_latitude,
              beacon.location.location_longitude,
            ]}
            icon={createBeaconIcon(
              beaconName,
              isHovered,
              isDimmed
            )}
            eventHandlers={{
              mouseover: () => {
                onHoverBeacon(beacon.uid);
              },

              mouseout: () => {
                onHoverBeacon(null);
              },

              click: () => {
                onSelectBeacon(beacon.uid);
              },
            }}
          />
        );
      })}
    </MapContainer>
  );
}

export default WorldMap;
