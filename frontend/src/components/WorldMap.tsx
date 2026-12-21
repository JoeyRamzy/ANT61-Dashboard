
import { useEffect, useRef } from 'react';

import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
  useMapEvents,
} from 'react-leaflet';

import type { Marker as LeafletMarker } from 'leaflet';

import { divIcon } from 'leaflet';
import { renderToString } from 'react-dom/server';
import SatelliteAltIcon from '@mui/icons-material/SatelliteAlt';

import type { Beacon } from '../api/telemetry';

import './WorldMap.css';

const YELLOW = 'rgb(242, 205, 88)';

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
 * according to the map container's height.
 */
function ResponsiveMapZoom() {
  const map = useMap();

  useEffect(() => {
    const updateMinimumZoom = () => {
      const mapHeight = map.getSize().y;

      if (mapHeight <= 0) return;

      // At zoom level 0, Leaflet's world map is 256px high.
      const requiredZoom = Math.log2(mapHeight / 256);

      // Keep the minimum zoom at 2 or higher.
      const minimumZoom = Math.max(2, requiredZoom);

      map.setMinZoom(minimumZoom);

      // Prevent the map from remaining zoomed out
      // beyond the newly calculated minimum.
      if (map.getZoom() < minimumZoom) {
        map.setZoom(minimumZoom);
      }

      map.invalidateSize();
    };

    // Calculate the initial minimum zoom.
    updateMinimumZoom();

    // Watch for changes to the map container size.
    const resizeObserver = new ResizeObserver(() => {
      updateMinimumZoom();
    });

    resizeObserver.observe(map.getContainer());

    return () => {
      resizeObserver.disconnect();
    };
  }, [map]);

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

      // Ignore clicks on markers, popups and map controls.
      if (
        target.closest(
          '.leaflet-marker-icon, .leaflet-popup, .leaflet-control'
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
    popupAnchor: [0, -16],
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
  // Store references to the actual Leaflet markers.
  const markerRefs = useRef<
    Record<string, LeafletMarker | null>
  >({});

  // Determine which Beacon should be highlighted.
  const activeBeaconUid =
    hoveredBeaconUid ?? selectedBeaconUid;

  /**
   * Synchronise the selected Beacon with its popup.
   *
   * Selecting a Beacon opens its popup.
   * Deselecting a Beacon closes its popup.
   */
  useEffect(() => {
    // Close all previously selected marker popups.
    Object.values(markerRefs.current).forEach((marker) => {
      marker?.closePopup();
    });

    // Open the popup for the newly selected Beacon.
    if (selectedBeaconUid) {
      markerRefs.current[selectedBeaconUid]?.openPopup();
    }
  }, [selectedBeaconUid]);

  return (
    <MapContainer
      center={[0, 0]}
      zoom={2}
      minZoom={2}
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

            // Save the Leaflet marker reference.
            ref={(marker) => {
              if (marker) {
                markerRefs.current[beacon.uid] = marker;
              } else {
                delete markerRefs.current[beacon.uid];
              }
            }}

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
                // Dashboard handles selection and deselection.
                onSelectBeacon(beacon.uid);
              },
            }}
          >
            <Popup>
              <strong>{beaconName}</strong>
              <br />

              Status: {beacon.status}
              <br />

              Latitude:{' '}
              {beacon.location.location_latitude}
              <br />

              Longitude:{' '}
              {beacon.location.location_longitude}
              <br />

              Altitude:{' '}
              {beacon.location.location_altitude ?? 'N/A'} m
              <br />

              Last location update:{' '}
              {new Date(
                beacon.location.location_timestamp
              ).toLocaleString()}
              <br />

              Satellite assignment:{' '}
              {beacon.satellite_uid || 'Unassigned'}
            </Popup>
          </Marker>
        );
      })}
    </MapContainer>
  );
}

export default WorldMap;
