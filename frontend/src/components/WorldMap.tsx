
/**
 * WorldMap.tsx
 *
 * Purpose:
 * Displays the interactive world map used to locate and select Beacons.
 *
 * Responsibilities:
 * - Render Beacon locations using custom Leaflet markers.
 * - Display Beacon names and unseen-message notification badges.
 * - Support repeated world copies across the map.
 * - Highlight selected and hovered Beacons.
 * - Focus the map on a selected Beacon.
 * - Provide keyboard controls for map movement and zooming.
 * - Adjust the minimum zoom when the map container is resized.
 * - Clear the selected Beacon when the map background is clicked.
 *
 * Notes:
 * - Beacon locations are provided by Dashboard.tsx.
 * - Marker styling is managed by WorldMap.css.
 * - Map icon sizing uses the shared dashboard CSS variables.
 */

import { useEffect, useRef, useState } from 'react';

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

// =========================================
// CONSTANTS
// =========================================

const YELLOW = 'rgb(242, 205, 88)';

const MAP_LAYOUT_TRANSITION_MS = 650;
const MAX_MAP_ZOOM = 5;
const TILE_SIZE = 256;

const MOVEMENT_SPEED = 350;
const SHIFT_SPEED_MULTIPLIER = 2.5;

const ZOOM_STEP = 0.5;
const ZOOM_DURATION = 0.35;

// =========================================
// TYPES
// =========================================

interface WorldMapProps {
  beacons: Beacon[];
  selectedBeaconUid: string | null;
  hoveredBeaconUid: string | null;
  focusRequest: number;
  unseenCountsByBeacon: Record<string, number>;
  onSelectBeacon: (uid: string) => void;
  onHoverBeacon: (uid: string | null) => void;
  onClearSelection: () => void;
}

// =========================================
// MAP ZOOM
// =========================================

// Calculates the minimum zoom required to keep the world at least as large as the visible map area.
function calculateMinimumZoom(
  mapWidth: number,
  mapHeight: number
): number {
  const requiredDimension = Math.max(
    mapWidth,
    mapHeight
  );

  const minimumZoom = Math.log2(
    requiredDimension / TILE_SIZE
  );

  return Math.min(
    MAX_MAP_ZOOM,
    Math.max(0, minimumZoom)
  );
}

// Dynamically adjusts the minimum map zoom whenever the map container changes dimensions.
function ResponsiveMapZoom() {
  const map = useMap();

  const previousMinimumZoom = useRef<number | null>(null);

  useEffect(() => {
    let resizeTimeout: ReturnType<typeof setTimeout> | undefined;

    // Updates the map size and recalculates its minimum zoom.
    const updateMinimumZoom = () => {
      map.invalidateSize({ pan: false });

      const mapSize = map.getSize();

      if (mapSize.x <= 0 || mapSize.y <= 0) return;

      const minimumZoom = calculateMinimumZoom(
        mapSize.x,
        mapSize.y
      );

      const currentZoom = map.getZoom();
      const previousMinimum = previousMinimumZoom.current;

      map.setMinZoom(minimumZoom);

      if (
        previousMinimum === null ||
        currentZoom < minimumZoom
      ) {
        map.setZoom(minimumZoom, {
          animate: false,
        });
      } else if (
        currentZoom <= previousMinimum + 0.05
      ) {
        map.setZoom(minimumZoom, {
          animate: false,
        });
      }

      previousMinimumZoom.current = minimumZoom;
    };

    // Debounces resize events to avoid repeatedly recalculating the map dimensions.
    const handleResize = () => {
      if (resizeTimeout !== undefined) {
        clearTimeout(resizeTimeout);
      }

      resizeTimeout = setTimeout(
        updateMinimumZoom,
        100
      );
    };

    updateMinimumZoom();

    const resizeObserver = new ResizeObserver(
      handleResize
    );

    resizeObserver.observe(map.getContainer());

    window.addEventListener('resize', handleResize);

    return () => {
      if (resizeTimeout !== undefined) {
        clearTimeout(resizeTimeout);
      }

      resizeObserver.disconnect();

      window.removeEventListener(
        'resize',
        handleResize
      );
    };
  }, [map]);

  return null;
}

// =========================================
// SELECTED BEACON FOCUS
// =========================================

// Centres the map on the selected Beacon after the dashboard layout transition has finished.
function SelectedBeaconFocus({
  beacons,
  selectedBeaconUid,
  focusRequest,
}: {
  beacons: Beacon[];
  selectedBeaconUid: string | null;
  focusRequest: number;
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
      longitude === null ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90
    ) {
      return;
    }

    // Delays map focusing until the surrounding dashboard panels have finished transitioning.
    const focusTimeout = setTimeout(() => {
      map.invalidateSize({ pan: false });

      const currentLongitude = map.getCenter().lng;

      // Uses the nearest repeated world copy to avoid unnecessary jumps across the map.
      const nearestLongitude =
        longitude +
        360 *
          Math.round(
            (currentLongitude - longitude) / 360
          );

      map.setView(
        [latitude, nearestLongitude],
        map.getZoom(),
        {
          animate: true,
          duration: 0.6,
        }
      );
    }, MAP_LAYOUT_TRANSITION_MS);

    return () => {
      clearTimeout(focusTimeout);
    };
  }, [
    map,
    selectedBeaconUid,
    latitude,
    longitude,
    focusRequest,
  ]);

  return null;
}

// =========================================
// KEYBOARD MAP CONTROLS
// =========================================

// Provides keyboard movement and zoom controls for the map.
function KeyboardMapControls() {
  const map = useMap();

  useEffect(() => {
    const pressedKeys = new Set<string>();

    let animationFrame: number | null = null;
    let previousFrameTime = 0;

    const movementCodes = new Set([
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
    ]);

    // Prevents map shortcuts from interfering with typing or interactive controls.
    const isTyping = (target: EventTarget | null) => {
      return (
        target instanceof HTMLElement &&
        (
          target.isContentEditable ||
          !!target.closest(
            'input, textarea, select, button, [contenteditable="true"], .leaflet-control'
          )
        )
      );
    };

    // Checks whether at least one movement key is currently held.
    const hasMovementKeyPressed = () => {
      return Array.from(pressedKeys).some(
        (code) => movementCodes.has(code)
      );
    };

    // Stops the movement animation when no movement keys remain pressed.
    const stopMovement = () => {
      if (animationFrame !== null) {
        cancelAnimationFrame(animationFrame);
        animationFrame = null;
      }

      previousFrameTime = 0;
    };

    // Moves the map continuously while movement keys are held.
    const animateMovement = (time: number) => {
      if (previousFrameTime === 0) {
        previousFrameTime = time;
      }

      const deltaTime = Math.min(
        (time - previousFrameTime) / 1000,
        0.05
      );

      previousFrameTime = time;

      const movingLeft =
        pressedKeys.has('KeyA') ||
        pressedKeys.has('ArrowLeft');

      const movingRight =
        pressedKeys.has('KeyD') ||
        pressedKeys.has('ArrowRight');

      const movingUp =
        pressedKeys.has('KeyW') ||
        pressedKeys.has('ArrowUp');

      const movingDown =
        pressedKeys.has('KeyS') ||
        pressedKeys.has('ArrowDown');

      let horizontal =
        Number(movingRight) - Number(movingLeft);

      let vertical =
        Number(movingDown) - Number(movingUp);

      if (horizontal !== 0 || vertical !== 0) {
        const magnitude = Math.sqrt(
          horizontal * horizontal +
          vertical * vertical
        );

        horizontal /= magnitude;
        vertical /= magnitude;

        const speed =
          pressedKeys.has('ShiftLeft') ||
          pressedKeys.has('ShiftRight')
            ? MOVEMENT_SPEED * SHIFT_SPEED_MULTIPLIER
            : MOVEMENT_SPEED;

        const distance = speed * deltaTime;

        map.panBy(
          [
            horizontal * distance,
            vertical * distance,
          ],
          {
            animate: false,
          }
        );
      }

      // Continue the animation only while a movement key is held.
      if (hasMovementKeyPressed()) {
        animationFrame = requestAnimationFrame(
          animateMovement
        );
      } else {
        animationFrame = null;
        previousFrameTime = 0;
      }
    };

    // Starts the movement animation if it is not already running.
    const startMovement = () => {
      if (animationFrame !== null) return;

      previousFrameTime = 0;

      animationFrame = requestAnimationFrame(
        animateMovement
      );
    };

    // Handles keyboard movement, speed modifiers and zoom shortcuts.
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event.target)) return;

      const code = event.code;

      if (movementCodes.has(code)) {
        event.preventDefault();

        pressedKeys.add(code);
        startMovement();

        return;
      }

      if (
        code === 'ShiftLeft' ||
        code === 'ShiftRight'
      ) {
        pressedKeys.add(code);
        return;
      }

      if (event.repeat) return;

      if (code === 'KeyQ') {
        event.preventDefault();

        const nextZoom = Math.min(
          map.getZoom() + ZOOM_STEP,
          map.getMaxZoom()
        );

        map.setZoom(nextZoom, {
          animate: true,
          duration: ZOOM_DURATION,
        });

        return;
      }

      if (code === 'KeyE') {
        event.preventDefault();

        const nextZoom = Math.max(
          map.getZoom() - ZOOM_STEP,
          map.getMinZoom()
        );

        map.setZoom(nextZoom, {
          animate: true,
          duration: ZOOM_DURATION,
        });
      }
    };

    // Releases held keys and stops movement when no movement keys remain pressed.
    const handleKeyUp = (event: KeyboardEvent) => {
      pressedKeys.delete(event.code);

      if (!hasMovementKeyPressed()) {
        stopMovement();
      }
    };

    // Clears held keys if the browser window loses focus.
    const handleWindowBlur = () => {
      pressedKeys.clear();
      stopMovement();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);

      pressedKeys.clear();
      stopMovement();
    };
  }, [map]);

  return null;
}

// =========================================
// MAP BACKGROUND INTERACTION
// =========================================

// Clears the selected Beacon when the user clicks an empty area of the map.
function MapBackgroundClick({
  onClearSelection,
}: {
  onClearSelection: () => void;
}) {
  useMapEvents({
    click: (event) => {
      const target = event.originalEvent.target;

      if (!(target instanceof Element)) return;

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

// =========================================
// BEACON MARKER ICON
// =========================================

// Creates the custom Beacon marker with its name, hover state and unseen-message badge.
function createBeaconIcon(
  beaconName: string,
  isHovered: boolean,
  isDimmed: boolean,
  unseenCount: number
) {
  const accessibleLabel =
    unseenCount > 0
      ? `${beaconName}, ${unseenCount} unseen messages`
      : beaconName;

  const iconHTML = renderToString(
    <div
      className={[
        'beacon-marker-content',
        isHovered ? 'is-hovered' : '',
        isDimmed ? 'is-dimmed' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      role="img"
      aria-label={accessibleLabel}
    >
      <SatelliteAltIcon
        className="beacon-icon"
        style={{
          color: YELLOW,
          fontSize:
            'var(--dashboard-map-satellite-icon-size, 24px)',
        }}
      />

      <span className="beacon-label">
        {beaconName}
      </span>

      {unseenCount > 0 && (
        <span
          className="beacon-notification-badge"
          aria-hidden="true"
        >
          {unseenCount > 99 ? '99+' : unseenCount}
        </span>
      )}
    </div>
  );

  return divIcon({
    className: 'beacon-map-icon',
    html: iconHTML,
    iconSize: [100, 58],
    iconAnchor: [50, 16],
  });
}

// =========================================
// REPEATED WORLD COPIES
// =========================================

// Calculates which repeated world copies should have Beacon markers rendered around the map centre.
function getWorldCopyOffsets(
  map: ReturnType<typeof useMap>
): number[] {
  const centerLongitude = map.getCenter().lng;

  const worldWidth =
    TILE_SIZE * 2 ** map.getZoom();

  const mapWidth = map.getSize().x;

  const copiesNeeded =
    Math.ceil(mapWidth / worldWidth) + 2;

  const centerCopy = Math.round(
    centerLongitude / 360
  );

  const offsets: number[] = [];

  for (
    let copy = centerCopy - copiesNeeded;
    copy <= centerCopy + copiesNeeded;
    copy++
  ) {
    offsets.push(copy);
  }

  return offsets;
}

// =========================================
// BEACON MARKERS
// =========================================

// Renders Beacon markers on repeated world copies so they remain visible when wrapping around the map.
function WorldMapMarkers({
  beacons,
  activeBeaconUid,
  unseenCountsByBeacon,
  onSelectBeacon,
  onHoverBeacon,
}: {
  beacons: Beacon[];
  activeBeaconUid: string | null;
  unseenCountsByBeacon: Record<string, number>;
  onSelectBeacon: (uid: string) => void;
  onHoverBeacon: (uid: string | null) => void;
}) {
  const map = useMap();

  const [worldCopyOffsets, setWorldCopyOffsets] =
    useState<number[]>([0]);

  // Updates the repeated world copies when the map moves, zooms or resizes.
  const updateWorldCopies = () => {
    const nextOffsets = getWorldCopyOffsets(map);

    setWorldCopyOffsets((currentOffsets) => {
      if (
        currentOffsets.length === nextOffsets.length &&
        currentOffsets.every(
          (offset, index) =>
            offset === nextOffsets[index]
        )
      ) {
        return currentOffsets;
      }

      return nextOffsets;
    });
  };

  useMapEvents({
    move: updateWorldCopies,
    zoomend: updateWorldCopies,
    resize: updateWorldCopies,
  });

  useEffect(() => {
    updateWorldCopies();
  }, [map]);

  return (
    <>
      {beacons.map((beacon) => {
        if (!beacon.location) return null;

        const latitude =
          beacon.location.location_latitude;

        const longitude =
          beacon.location.location_longitude;

        if (
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude) ||
          latitude < -90 ||
          latitude > 90
        ) {
          return null;
        }

        const isHovered =
          activeBeaconUid === beacon.uid;

        const isDimmed =
          activeBeaconUid !== null && !isHovered;

        const beaconName =
          beacon.alias || 'Unnamed Beacon';

        const unseenCount =
          unseenCountsByBeacon[beacon.uid] ?? 0;

        const icon = createBeaconIcon(
          beaconName,
          isHovered,
          isDimmed,
          unseenCount
        );

        return worldCopyOffsets.map((worldCopy) => {
          const repeatedLongitude =
            longitude + worldCopy * 360;

          return (
            <Marker
              key={`${beacon.uid}-${worldCopy}`}
              position={[
                latitude,
                repeatedLongitude,
              ]}
              icon={icon}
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
        });
      })}
    </>
  );
}

// =========================================
// MAIN WORLD MAP
// =========================================

// Displays the interactive world map and connects its controls to the dashboard.
function WorldMap({
  beacons,
  selectedBeaconUid,
  hoveredBeaconUid,
  focusRequest,
  unseenCountsByBeacon,
  onSelectBeacon,
  onHoverBeacon,
  onClearSelection,
}: WorldMapProps) {
  const activeBeaconUid =
    hoveredBeaconUid ?? selectedBeaconUid;

  return (
    <MapContainer
      center={[0, 0]}
      zoom={2}
      minZoom={0}
      maxZoom={MAX_MAP_ZOOM}
      zoomSnap={0.1}
      zoomControl={true}
      worldCopyJump={false}
      maxBounds={[
        [-85, -Infinity],
        [85, Infinity],
      ]}
      maxBoundsViscosity={1}
      style={{
        height: '100%',
        width: '100%',
        backgroundColor: '#1a1a1a',
      }}
    >
      <ResponsiveMapZoom />

      <KeyboardMapControls />

      <SelectedBeaconFocus
        beacons={beacons}
        selectedBeaconUid={selectedBeaconUid}
        focusRequest={focusRequest}
      />

      <MapBackgroundClick
        onClearSelection={onClearSelection}
      />

      <TileLayer
        attribution="Tiles &copy; Esri — Sources: Esri, HERE, Garmin, OpenStreetMap contributors"
        url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
        maxZoom={16}
        noWrap={false}
      />

      <WorldMapMarkers
        beacons={beacons}
        activeBeaconUid={activeBeaconUid}
        unseenCountsByBeacon={unseenCountsByBeacon}
        onSelectBeacon={onSelectBeacon}
        onHoverBeacon={onHoverBeacon}
      />
    </MapContainer>
  );
}

export default WorldMap;
