
import type { ComponentProps } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Beacon } from '../../api/telemetry';
import WorldMap from '../../components/WorldMap';

// =========================================
// MOCK LEAFLET MAP
// =========================================

const leafletMocks = vi.hoisted(() => ({
  map: {
    invalidateSize: vi.fn(),
    getSize: vi.fn(() => ({ x: 800, y: 500 })),
    getZoom: vi.fn(() => 2),
    setMinZoom: vi.fn(),
    setZoom: vi.fn(),
    getCenter: vi.fn(() => ({ lat: 0, lng: 0 })),
    setView: vi.fn(),
    panBy: vi.fn(),
    getMaxZoom: vi.fn(() => 5),
    getMinZoom: vi.fn(() => 0),
    getContainer: vi.fn(() => document.createElement('div')),
  },
  eventHandlers: {} as Record<string, (event: any) => void>,
}));

vi.mock('leaflet', () => ({
  divIcon: vi.fn((options) => ({ options })),
}));

vi.mock('react-leaflet', async () => {
  const React = await import('react');

  return {
    MapContainer: ({
      children,
      ...props
    }: {
      children?: React.ReactNode;
      [key: string]: any;
    }) =>
      React.createElement(
        'div',
        {
          'data-testid': 'map-container',
          style: props.style,
        },
        children
      ),

    TileLayer: () => null,

    Marker: ({
      position,
      icon,
      eventHandlers,
    }: {
      position: [number, number];
      icon: { options: { html: string } };
      eventHandlers: Record<string, () => void>;
    }) =>
      React.createElement(
        'button',
        {
          type: 'button',
          'data-testid': 'mock-marker',
          'data-position': position.join(','),
          onClick: eventHandlers.click,
          onMouseEnter: eventHandlers.mouseover,
          onMouseLeave: eventHandlers.mouseout,
        },
        React.createElement('span', {
          dangerouslySetInnerHTML: {
            __html: icon.options.html,
          },
        })
      ),

    useMap: () => leafletMocks.map,

    useMapEvents: (
      handlers: Record<string, (event: any) => void>
    ) => {
      React.useEffect(() => {
        Object.assign(leafletMocks.eventHandlers, handlers);

        return () => {
          Object.keys(handlers).forEach((eventName) => {
            delete leafletMocks.eventHandlers[eventName];
          });
        };
      }, [handlers]);
    },
  };
});

// =========================================
// TEST DATA
// =========================================

const beaconOne: Beacon = {
  uid: '985141ba-f0f6-44bd-81ff-31a91fdf1925',
  alias: 'Beacon Alpha',
  status: 'activated',
  team_uid: '11111111-1111-1111-1111-111111111111',
  satellite_uid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  location: {
    uid: 'location-one',
    beacon_uid: '985141ba-f0f6-44bd-81ff-31a91fdf1925',
    created_at: '2026-12-30T00:00:00.000Z',
    location_timestamp: '2026-12-30T00:00:00.000Z',
    location_latitude: 10,
    location_longitude: 20,
    location_altitude: 400,
  },
};

const beaconTwo: Beacon = {
  uid: '25d452c2-c52a-49f5-bfc0-5c0000000002',
  alias: 'Beacon Beta',
  status: 'activated',
  team_uid: '11111111-1111-1111-1111-111111111111',
  satellite_uid: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  location: {
    uid: 'location-two',
    beacon_uid: '25d452c2-c52a-49f5-bfc0-5c0000000002',
    created_at: '2026-12-30T00:00:00.000Z',
    location_timestamp: '2026-12-30T00:00:00.000Z',
    location_latitude: -20,
    location_longitude: -30,
    location_altitude: 500,
  },
};

const beaconWithoutLocation: Beacon = {
  uid: '35d452c2-c52a-49f5-bfc0-5c0000000003',
  alias: 'Beacon Gamma',
  status: 'deactivated',
  team_uid: '22222222-2222-2222-2222-222222222222',
  satellite_uid: null,
  location: null,
};

const beaconWithInvalidLatitude: Beacon = {
  ...beaconOne,
  uid: 'invalid-latitude',
  alias: 'Invalid Latitude',
  location: {
    ...beaconOne.location!,
    beacon_uid: 'invalid-latitude',
    location_latitude: 100,
  },
};

const beaconWithInvalidLongitude: Beacon = {
  ...beaconOne,
  uid: 'invalid-longitude',
  alias: 'Invalid Longitude',
  location: {
    ...beaconOne.location!,
    beacon_uid: 'invalid-longitude',
    location_longitude: Number.NaN,
  },
};

const beacons = [
  beaconOne,
  beaconTwo,
  beaconWithoutLocation,
];

// =========================================
// TEST HELPERS
// =========================================

const defaultProps: ComponentProps<typeof WorldMap> = {
  beacons,
  selectedBeaconUid: null,
  hoveredBeaconUid: null,
  focusRequest: 0,
  unseenCountsByBeacon: {},
  onSelectBeacon: vi.fn(),
  onHoverBeacon: vi.fn(),
  onClearSelection: vi.fn(),
};

function renderWorldMap(
  props: Partial<ComponentProps<typeof WorldMap>> = {}
) {
  return render(
    <WorldMap
      {...defaultProps}
      {...props}
    />
  );
}

function resetMapMocks() {
  Object.values(leafletMocks.map).forEach((mock) => {
    if (typeof mock === 'function' && 'mockReset' in mock) {
      mock.mockReset();
    }
  });

  leafletMocks.map.getSize.mockReturnValue({
    x: 800,
    y: 500,
  });

  leafletMocks.map.getZoom.mockReturnValue(2);

  leafletMocks.map.getCenter.mockReturnValue({
    lat: 0,
    lng: 0,
  });

  leafletMocks.map.getMaxZoom.mockReturnValue(5);
  leafletMocks.map.getMinZoom.mockReturnValue(0);

  leafletMocks.map.getContainer.mockReturnValue(
    document.createElement('div')
  );

  Object.keys(leafletMocks.eventHandlers).forEach((key) => {
    delete leafletMocks.eventHandlers[key];
  });
}

// =========================================
// TEST SETUP
// =========================================

beforeEach(() => {
  vi.clearAllMocks();
  resetMapMocks();

  class MockResizeObserver {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  }

  vi.stubGlobal('ResizeObserver', MockResizeObserver);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// =========================================
// MAP RENDERING
// =========================================

describe('WorldMap', () => {
  describe('Map rendering', () => {
    it('renders the Leaflet map container', () => {
      renderWorldMap();

      expect(
        screen.getByTestId('map-container')
      ).toBeInTheDocument();
    });

    it('renders markers for Beacons with valid locations', () => {
      renderWorldMap();

      expect(
        screen.getAllByTestId('mock-marker').length
      ).toBeGreaterThan(0);

      expect(
        screen.getAllByText('Beacon Alpha').length
      ).toBeGreaterThan(0);

      expect(
        screen.getAllByText('Beacon Beta').length
      ).toBeGreaterThan(0);
    });

    it('does not render a marker for a Beacon without a location', () => {
      renderWorldMap();

      expect(
        screen.queryByText('Beacon Gamma')
      ).not.toBeInTheDocument();
    });

    it('does not render markers with invalid latitude values', () => {
      renderWorldMap({
        beacons: [
          beaconOne,
          beaconWithInvalidLatitude,
        ],
      });

      expect(
        screen.getAllByTestId('mock-marker').length
      ).toBeGreaterThan(0);

      expect(
        screen.queryByText('Invalid Latitude')
      ).not.toBeInTheDocument();
    });

    it('does not render markers with invalid longitude values', () => {
      renderWorldMap({
        beacons: [
          beaconOne,
          beaconWithInvalidLongitude,
        ],
      });

      expect(
        screen.getAllByTestId('mock-marker').length
      ).toBeGreaterThan(0);

      expect(
        screen.queryByText('Invalid Longitude')
      ).not.toBeInTheDocument();
    });

    it('renders no markers when the Beacon list is empty', () => {
      renderWorldMap({
        beacons: [],
      });

      expect(
        screen.queryAllByTestId('mock-marker')
      ).toHaveLength(0);
    });

    it('uses an unnamed label when a Beacon has no alias', () => {
      renderWorldMap({
        beacons: [
          {
            ...beaconOne,
            alias: '',
          },
        ],
      });

      expect(
        screen.getAllByText('Unnamed Beacon').length
      ).toBeGreaterThan(0);
    });
  });

  // =========================================
  // BEACON MARKER INTERACTIONS
  // =========================================

  describe('Beacon marker interactions', () => {
    it('selects a Beacon when its marker is clicked', () => {
      const onSelectBeacon = vi.fn();

      renderWorldMap({
        onSelectBeacon,
      });

      fireEvent.click(
        screen.getAllByTestId('mock-marker')[0]
      );

      expect(onSelectBeacon).toHaveBeenCalledWith(
        beaconOne.uid
      );
    });

    it('notifies the dashboard when a Beacon marker is hovered', () => {
      const onHoverBeacon = vi.fn();

      renderWorldMap({
        onHoverBeacon,
      });

      fireEvent.mouseEnter(
        screen.getAllByTestId('mock-marker')[0]
      );

      expect(onHoverBeacon).toHaveBeenCalledWith(
        beaconOne.uid
      );
    });

    it('clears the hovered Beacon when the pointer leaves its marker', () => {
      const onHoverBeacon = vi.fn();

      renderWorldMap({
        onHoverBeacon,
      });

      fireEvent.mouseLeave(
        screen.getAllByTestId('mock-marker')[0]
      );

      expect(onHoverBeacon).toHaveBeenCalledWith(null);
    });

    it('does not select a Beacon when only hovering over its marker', () => {
      const onSelectBeacon = vi.fn();
      const onHoverBeacon = vi.fn();

      renderWorldMap({
        onSelectBeacon,
        onHoverBeacon,
      });

      fireEvent.mouseEnter(
        screen.getAllByTestId('mock-marker')[0]
      );

      expect(onHoverBeacon).toHaveBeenCalledWith(
        beaconOne.uid
      );

      expect(onSelectBeacon).not.toHaveBeenCalled();
    });
  });

  // =========================================
  // SELECTED AND HOVERED STATES
  // =========================================

  describe('Beacon marker states', () => {
    it('highlights the hovered Beacon marker', () => {
      renderWorldMap({
        hoveredBeaconUid: beaconOne.uid,
      });

      const markers = screen.getAllByRole('img', {
        name: 'Beacon Alpha',
      });

      expect(markers.length).toBeGreaterThan(0);

      markers.forEach((marker) => {
        expect(marker).toHaveClass('is-hovered');
      });
    });

    it('highlights the selected Beacon when no Beacon is hovered', () => {
      renderWorldMap({
        selectedBeaconUid: beaconOne.uid,
      });

      const markers = screen.getAllByRole('img', {
        name: 'Beacon Alpha',
      });

      expect(markers.length).toBeGreaterThan(0);

      markers.forEach((marker) => {
        expect(marker).toHaveClass('is-hovered');
      });
    });

    it('dims other Beacons when a Beacon is active', () => {
      renderWorldMap({
        selectedBeaconUid: beaconOne.uid,
      });

      const alphaMarkers = screen.getAllByRole('img', {
        name: 'Beacon Alpha',
      });

      const betaMarkers = screen.getAllByRole('img', {
        name: 'Beacon Beta',
      });

      alphaMarkers.forEach((marker) => {
        expect(marker).not.toHaveClass('is-dimmed');
      });

      betaMarkers.forEach((marker) => {
        expect(marker).toHaveClass('is-dimmed');
      });
    });

    it('uses the hovered Beacon instead of the selected Beacon as active', () => {
      renderWorldMap({
        selectedBeaconUid: beaconOne.uid,
        hoveredBeaconUid: beaconTwo.uid,
      });

      const alphaMarkers = screen.getAllByRole('img', {
        name: 'Beacon Alpha',
      });

      const betaMarkers = screen.getAllByRole('img', {
        name: 'Beacon Beta',
      });

      alphaMarkers.forEach((marker) => {
        expect(marker).toHaveClass('is-dimmed');
      });

      betaMarkers.forEach((marker) => {
        expect(marker).toHaveClass('is-hovered');
      });
    });

    it('does not dim markers when no Beacon is active', () => {
      renderWorldMap();

      const alphaMarkers = screen.getAllByRole('img', {
        name: 'Beacon Alpha',
      });

      const betaMarkers = screen.getAllByRole('img', {
        name: 'Beacon Beta',
      });

      alphaMarkers.forEach((marker) => {
        expect(marker).not.toHaveClass('is-dimmed');
      });

      betaMarkers.forEach((marker) => {
        expect(marker).not.toHaveClass('is-dimmed');
      });
    });
  });

  // =========================================
  // UNSEEN MESSAGE BADGES
  // =========================================

  describe('Unseen message badges', () => {
    it('does not display a badge when a Beacon has no unseen messages', () => {
      renderWorldMap();

      expect(
        document.querySelectorAll('.beacon-notification-badge')
      ).toHaveLength(0);
    });

    it('displays the unseen message count for a Beacon', () => {
      renderWorldMap({
        unseenCountsByBeacon: {
          [beaconOne.uid]: 3,
        },
      });

      const badges = screen.getAllByText('3', {
        selector: '.beacon-notification-badge',
      });

      expect(badges.length).toBeGreaterThan(0);
    });

    it('includes the unseen count in the marker accessible label', () => {
      renderWorldMap({
        unseenCountsByBeacon: {
          [beaconOne.uid]: 4,
        },
      });

      const markers = screen.getAllByRole('img', {
        name: 'Beacon Alpha, 4 unseen messages',
      });

      expect(markers.length).toBeGreaterThan(0);
    });

    it('displays 99+ when a Beacon has more than 99 unseen messages', () => {
      renderWorldMap({
        unseenCountsByBeacon: {
          [beaconOne.uid]: 120,
        },
      });

      const badges = screen.getAllByText('99+', {
        selector: '.beacon-notification-badge',
      });

      expect(badges.length).toBeGreaterThan(0);
    });

    it('does not display a badge for a zero unseen count', () => {
      renderWorldMap({
        unseenCountsByBeacon: {
          [beaconOne.uid]: 0,
        },
      });

      expect(
        document.querySelector('.beacon-notification-badge')
      ).not.toBeInTheDocument();
    });
  });

  // =========================================
  // MAP BACKGROUND INTERACTION
  // =========================================

  describe('Map background interaction', () => {
    it('clears the selected Beacon when the map background is clicked', () => {
      const onClearSelection = vi.fn();

      renderWorldMap({
        onClearSelection,
      });

      const clickHandler =
        leafletMocks.eventHandlers.click;

      expect(clickHandler).toBeDefined();

      act(() => {
        clickHandler({
          originalEvent: {
            target: document.createElement('div'),
          },
        });
      });

      expect(onClearSelection).toHaveBeenCalledTimes(1);
    });

    it('does not clear the selection when a marker is clicked', () => {
      const onClearSelection = vi.fn();

      renderWorldMap({
        onClearSelection,
      });

      const markerElement = document.createElement('div');
      markerElement.className = 'leaflet-marker-icon';

      act(() => {
        leafletMocks.eventHandlers.click({
          originalEvent: {
            target: markerElement,
          },
        });
      });

      expect(onClearSelection).not.toHaveBeenCalled();
    });

    it('does not clear the selection when a Leaflet control is clicked', () => {
      const onClearSelection = vi.fn();

      renderWorldMap({
        onClearSelection,
      });

      const controlElement = document.createElement('button');
      controlElement.className = 'leaflet-control';

      act(() => {
        leafletMocks.eventHandlers.click({
          originalEvent: {
            target: controlElement,
          },
        });
      });

      expect(onClearSelection).not.toHaveBeenCalled();
    });

    it('does not clear the selection when the event target is not an Element', () => {
      const onClearSelection = vi.fn();

      renderWorldMap({
        onClearSelection,
      });

      act(() => {
        leafletMocks.eventHandlers.click({
          originalEvent: {
            target: null,
          },
        });
      });

      expect(onClearSelection).not.toHaveBeenCalled();
    });
  });

  // =========================================
  // SELECTED BEACON FOCUS
  // =========================================

  describe('Selected Beacon focus', () => {
    it('focuses the map on the selected Beacon after the layout transition', () => {
      vi.useFakeTimers();

      renderWorldMap({
        selectedBeaconUid: beaconOne.uid,
        focusRequest: 1,
      });

      expect(
        leafletMocks.map.setView
      ).not.toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(650);
      });

      expect(
        leafletMocks.map.setView
      ).toHaveBeenCalledWith(
        [10, 20],
        2,
        {
          animate: true,
          duration: 0.6,
        }
      );
    });

    it('does not focus the map when no Beacon is selected', () => {
      vi.useFakeTimers();

      renderWorldMap();

      act(() => {
        vi.advanceTimersByTime(650);
      });

      expect(
        leafletMocks.map.setView
      ).not.toHaveBeenCalled();
    });

    it('does not focus the map when the selected Beacon has no location', () => {
      vi.useFakeTimers();

      renderWorldMap({
        selectedBeaconUid: beaconWithoutLocation.uid,
      });

      act(() => {
        vi.advanceTimersByTime(650);
      });

      expect(
        leafletMocks.map.setView
      ).not.toHaveBeenCalled();
    });

    it('does not focus the map when the selected latitude is invalid', () => {
      vi.useFakeTimers();

      renderWorldMap({
        beacons: [beaconWithInvalidLatitude],
        selectedBeaconUid: beaconWithInvalidLatitude.uid,
      });

      act(() => {
        vi.advanceTimersByTime(650);
      });

      expect(
        leafletMocks.map.setView
      ).not.toHaveBeenCalled();
    });

    it('uses the nearest repeated world copy when focusing a Beacon', () => {
      vi.useFakeTimers();

      leafletMocks.map.getCenter.mockReturnValue({
        lat: 0,
        lng: 370,
      });

      renderWorldMap({
        selectedBeaconUid: beaconOne.uid,
      });

      act(() => {
        vi.advanceTimersByTime(650);
      });

      expect(
        leafletMocks.map.setView
      ).toHaveBeenCalledWith(
        [10, 380],
        2,
        {
          animate: true,
          duration: 0.6,
        }
      );
    });

    it('cleans up the previous focus timer when the selected Beacon changes', () => {
      vi.useFakeTimers();

      const { rerender } = render(
        <WorldMap
          {...defaultProps}
          selectedBeaconUid={beaconOne.uid}
        />
      );

      rerender(
        <WorldMap
          {...defaultProps}
          selectedBeaconUid={beaconTwo.uid}
        />
      );

      act(() => {
        vi.advanceTimersByTime(650);
      });

      expect(
        leafletMocks.map.setView
      ).toHaveBeenCalledTimes(1);

      expect(
        leafletMocks.map.setView
      ).toHaveBeenCalledWith(
        [-20, -30],
        2,
        {
          animate: true,
          duration: 0.6,
        }
      );
    });
  });

  // =========================================
  // RESPONSIVE MAP ZOOM
  // =========================================

  describe('Responsive map zoom', () => {
    it('invalidates the map size when mounted', () => {
      renderWorldMap();

      expect(
        leafletMocks.map.invalidateSize
      ).toHaveBeenCalledWith({
        pan: false,
      });
    });

    it('sets the minimum zoom based on the map dimensions', () => {
      renderWorldMap();

      expect(
        leafletMocks.map.setMinZoom
      ).toHaveBeenCalledWith(
        Math.log2(800 / 256)
      );
    });

    it('does not calculate the minimum zoom when the map has no dimensions', () => {
      leafletMocks.map.getSize.mockReturnValue({
        x: 0,
        y: 0,
      });

      renderWorldMap();

      expect(
        leafletMocks.map.setMinZoom
      ).not.toHaveBeenCalled();
    });

    it('sets the initial zoom when the current zoom is below the minimum', () => {
      leafletMocks.map.getZoom.mockReturnValue(0);

      renderWorldMap();

      expect(
        leafletMocks.map.setZoom
      ).toHaveBeenCalledWith(
        Math.log2(800 / 256),
        {
          animate: false,
        }
      );
    });
  });

  // =========================================
  // KEYBOARD CONTROLS
  // =========================================

  describe('Keyboard controls', () => {
    it('zooms in when Q is pressed', () => {
      renderWorldMap();

      // Ignore the initial zoom adjustment from ResponsiveMapZoom.
      leafletMocks.map.setZoom.mockClear();

      fireEvent.keyDown(window, {
        code: 'KeyQ',
        repeat: false,
      });

      expect(
        leafletMocks.map.setZoom
      ).toHaveBeenCalledWith(
        2.5,
        {
          animate: true,
          duration: 0.35,
        }
      );
    });

    it('zooms out when E is pressed', () => {
      renderWorldMap();

      leafletMocks.map.setZoom.mockClear();

      fireEvent.keyDown(window, {
        code: 'KeyE',
        repeat: false,
      });

      expect(
        leafletMocks.map.setZoom
      ).toHaveBeenCalledWith(
        1.5,
        {
          animate: true,
          duration: 0.35,
        }
      );
    });

    it('does not zoom beyond the maximum zoom level', () => {
      leafletMocks.map.getZoom.mockReturnValue(5);

      renderWorldMap();

      leafletMocks.map.setZoom.mockClear();

      fireEvent.keyDown(window, {
        code: 'KeyQ',
        repeat: false,
      });

      expect(
        leafletMocks.map.setZoom
      ).toHaveBeenCalledWith(
        5,
        {
          animate: true,
          duration: 0.35,
        }
      );
    });

    it('does not zoom below the minimum zoom level', () => {
      leafletMocks.map.getZoom.mockReturnValue(0);
      leafletMocks.map.getMinZoom.mockReturnValue(0);

      renderWorldMap();

      leafletMocks.map.setZoom.mockClear();

      fireEvent.keyDown(window, {
        code: 'KeyE',
        repeat: false,
      });

      expect(
        leafletMocks.map.setZoom
      ).toHaveBeenCalledWith(
        0,
        {
          animate: true,
          duration: 0.35,
        }
      );
    });

    it('does not zoom when a key event is a repeat', () => {
      renderWorldMap();

      leafletMocks.map.setZoom.mockClear();

      fireEvent.keyDown(window, {
        code: 'KeyQ',
        repeat: true,
      });

      expect(
        leafletMocks.map.setZoom
      ).not.toHaveBeenCalled();
    });

    it('does not trigger map shortcuts when typing in an input', () => {
      renderWorldMap();

      leafletMocks.map.setZoom.mockClear();

      const input = document.createElement('input');
      document.body.appendChild(input);

      fireEvent.keyDown(input, {
        code: 'KeyQ',
        repeat: false,
      });

      expect(
        leafletMocks.map.setZoom
      ).not.toHaveBeenCalled();

      input.remove();
    });

    it('does not trigger map shortcuts when a button has focus', () => {
      renderWorldMap();

      leafletMocks.map.setZoom.mockClear();

      const button = document.createElement('button');
      document.body.appendChild(button);

      fireEvent.keyDown(button, {
        code: 'KeyQ',
        repeat: false,
      });

      expect(
        leafletMocks.map.setZoom
      ).not.toHaveBeenCalled();

      button.remove();
    });
  });
});
