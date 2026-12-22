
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

const YELLOW = 'rgb(242, 205, 88)';
const MAP_LAYOUT_TRANSITION_MS = 650;
const MAX_MAP_ZOOM = 5;
const TILE_SIZE = 256;

const MOVEMENT_SPEED = 350;
const SHIFT_SPEED_MULTIPLIER = 2.5;
const ZOOM_STEP = 0.5;
const ZOOM_DURATION = 0.35;

interface WorldMapProps {
  beacons: Beacon[];
  selectedBeaconUid: string | null;
  hoveredBeaconUid: string | null;
  focusRequest: number;
  onSelectBeacon: (uid: string) => void;
  onHoverBeacon: (uid: string | null) => void;
  onClearSelection: () => void;
}

/**
 * Calculates the minimum zoom required to keep
 * the world at least as large as the visible map area.
 */
function calculateMinimumZoom(
  mapWidth: number,
  mapHeight: number
) {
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

/**
 * Dynamically adjusts the minimum map zoom
 * whenever the map container changes dimensions.
 */
function ResponsiveMapZoom() {
  const map = useMap();

  const previousMinimumZoom = useRef<number | null>(null);

  useEffect(() => {
    let resizeTimeout: ReturnType<typeof setTimeout>;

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

    const handleResize = () => {
      clearTimeout(resizeTimeout);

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
      clearTimeout(resizeTimeout);
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
    };
  }, [map]);

  return null;
}

/**
 * Centres the selected Beacon after the map layout
 * has finished transitioning.
 *
 * Uses the nearest repeated world copy to avoid
 * unnecessary jumps across the map.
 */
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
      longitude === null
    ) {
      return;
    }

    const focusTimeout = setTimeout(() => {
      map.invalidateSize({ pan: false });

      const currentLongitude = map.getCenter().lng;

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

/**
 * Keyboard navigation.
 *
 * A / Left Arrow  = Move map left
 * D / Right Arrow = Move map right
 * W / Up Arrow    = Move map up
 * S / Down Arrow  = Move map down
 *
 * Combine keys for diagonal movement.
 *
 * Q = Smooth zoom in
 * E = Smooth zoom out
 *
 * Hold Shift to move faster.
 */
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

    const animateMovement = (time: number) => {
      if (previousFrameTime === 0) {
        previousFrameTime = time;
      }

      const deltaTime = Math.min(
        (time - previousFrameTime) / 1000,
        0.05
      );

      previousFrameTime = time;

      // Determine horizontal direction.
      // A / Left = -1, D / Right = +1.
      const movingLeft =
        pressedKeys.has('KeyA') ||
        pressedKeys.has('ArrowLeft');

      const movingRight =
        pressedKeys.has('KeyD') ||
        pressedKeys.has('ArrowRight');

      // Determine vertical direction.
      // W / Up = -1, S / Down = +1.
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
        // Normalize movement so diagonal movement
        // has exactly the same speed as straight movement.
        const magnitude = Math.sqrt(
          horizontal * horizontal +
          vertical * vertical
        );

        horizontal /= magnitude;
        vertical /= magnitude;

        // Shift increases movement speed.
        const speed = pressedKeys.has('ShiftLeft') ||
          pressedKeys.has('ShiftRight')
          ? MOVEMENT_SPEED * SHIFT_SPEED_MULTIPLIER
          : MOVEMENT_SPEED;

        const distance = speed * deltaTime;

        // Move the map image in the same direction
        // as the pressed key.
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

      if (pressedKeys.size > 0) {
        animationFrame = requestAnimationFrame(
          animateMovement
        );
      } else {
        animationFrame = null;
        previousFrameTime = 0;
      }
    };

    const startMovement = () => {
      if (animationFrame !== null) return;

      previousFrameTime = 0;

      animationFrame = requestAnimationFrame(
        animateMovement
      );
    };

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

      // Avoid repeatedly triggering zoom while held.
      if (event.repeat) return;

      // Q = Smooth zoom in.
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

      // E = Smooth zoom out.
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

    const handleKeyUp = (event: KeyboardEvent) => {
      pressedKeys.delete(event.code);
    };

    const handleWindowBlur = () => {
      pressedKeys.clear();

      if (animationFrame !== null) {
        cancelAnimationFrame(animationFrame);
        animationFrame = null;
      }

      previousFrameTime = 0;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);

      if (animationFrame !== null) {
        cancelAnimationFrame(animationFrame);
      }

      pressedKeys.clear();
    };
  }, [map]);

  return null;
}

/**
 * Detects clicks on the map background.
 *
 * Clicking an empty area clears the selected Beacon.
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
 * Calculates which repeated world copies should
 * have Beacon markers rendered around the map centre.
 */
function getWorldCopyOffsets(
  map: ReturnType<typeof useMap>
) {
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

/**
 * Renders Beacon markers on repeated world copies.
 *
 * The same Beacon is displayed at longitude offsets
 * of -360, +360, and further multiples as needed.
 */
function WorldMapMarkers({
  beacons,
  activeBeaconUid,
  onSelectBeacon,
  onHoverBeacon,
}: {
  beacons: Beacon[];
  activeBeaconUid: string | null;
  onSelectBeacon: (uid: string) => void;
  onHoverBeacon: (uid: string | null) => void;
}) {
  const map = useMap();

  const [worldCopyOffsets, setWorldCopyOffsets] =
    useState<number[]>([0]);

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
          !Number.isFinite(longitude)
        ) {
          return null;
        }

        const isHovered =
          activeBeaconUid === beacon.uid;

        const isDimmed =
          activeBeaconUid !== null && !isHovered;

        const beaconName =
          beacon.alias || 'Unnamed Beacon';

        const icon = createBeaconIcon(
          beaconName,
          isHovered,
          isDimmed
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

/**
 * Main World Map component.
 */
function WorldMap({
  beacons,
  selectedBeaconUid,
  hoveredBeaconUid,
  focusRequest,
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
        onSelectBeacon={onSelectBeacon}
        onHoverBeacon={onHoverBeacon}
      />
    </MapContainer>
  );
}

export default WorldMap;
