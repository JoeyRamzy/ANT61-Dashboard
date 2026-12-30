
/**
 * TelemetryPanel.tsx
 *
 * Displays Beacon telemetry and the associated Satellite record.
 *
 * Responsibilities:
 * - Display Beacon identification and assignment information.
 * - Display real-time telemetry readings.
 * - Highlight abnormal telemetry values.
 * - Display Beacon operating-temperature warnings.
 * - Retrieve and display the associated Satellite record.
 * - Provide Beacon and Satellite information tabs.
 *
 * Notes:
 * - Battery, signal and latency thresholds are operational warning
 *   thresholds, not manufacturer-specified hardware limits.
 * - Documented temperature limits are only applied to Beacon M.
 * - Mock Satellite data can be enabled for demonstrations.
 */

import { useEffect, useState } from 'react';

import type {
  Beacon,
  BeaconTelemetry,
  Satellite,
} from '../api/telemetry';

import { getSatelliteByUid } from '../api/telemetry';

import BatteryChargingFullIcon from '@mui/icons-material/BatteryChargingFull';
import SignalCellularAltIcon from '@mui/icons-material/SignalCellularAlt';
import ThermostatIcon from '@mui/icons-material/Thermostat';
import SpeedIcon from '@mui/icons-material/Speed';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import MemoryIcon from '@mui/icons-material/Memory';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import GpsFixedIcon from '@mui/icons-material/GpsFixed';
import SensorsIcon from '@mui/icons-material/Sensors';
import ExploreIcon from '@mui/icons-material/Explore';
import SatelliteAltIcon from '@mui/icons-material/SatelliteAlt';
import RocketLaunchIcon from '@mui/icons-material/RocketLaunch';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined';

import './TelemetryPanel.css';

/* =========================================
   TYPES
========================================= */

interface TelemetryPanelProps {
  beacon: Beacon;
  telemetry: BeaconTelemetry | null;
}

type ActiveTab = 'beacon' | 'satellite';

type CrcStatus = {
  label: string;
  description: string;
  className: string;
};

type TemperatureStatus = {
  label: string;
  description: string;
  className: string;
};

type MetricStatus = {
  label: string;
  description: string;
  className: string;
};

/* =========================================
   CONFIGURATION
========================================= */

// Set to true only when deliberately demonstrating mock Satellite data.

const USE_MOCK_SATELLITE_DATA = false;

// Documented Beacon M operating temperature limits.

const BEACON_TEMPERATURE_MIN = -45;
const BEACON_TEMPERATURE_MAX = 70;

// Initial operational warning thresholds.
// These are not manufacturer-specified hardware limits.

const BATTERY_LOW_THRESHOLD = 10;
const SIGNAL_POOR_THRESHOLD = 2;
const LATENCY_HIGH_THRESHOLD = 3000;

// Temporary Satellite data used only when mock mode is enabled.

const MOCK_SATELLITE: Satellite = {
  uid: '208349fc-d3e3-4fbc-8339-a379fe2763ab',
  name: 'ANT61 Demo Satellite',
  status: 'active',
  team_uid: '7a392ddb-de34-45d2-9c86-a3d0d1e4d3ad',
  satcat_id: '99999',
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

/* =========================================
   GENERAL VALIDATION
========================================= */

// Checks whether a numeric reading is available and finite.

function isValidNumber(
  value: number | null | undefined,
): value is number {
  return (
    value !== null &&
    value !== undefined &&
    Number.isFinite(value)
  );
}

// Checks whether a battery percentage is within its valid range.

function isValidBatteryPercentage(
  value: number | null | undefined,
): value is number {
  return (
    isValidNumber(value) &&
    value >= 0 &&
    value <= 100
  );
}

// Checks whether signal quality is within its documented display scale.

function isValidSignalQuality(
  value: number | null | undefined,
): value is number {
  return (
    isValidNumber(value) &&
    value >= 0 &&
    value <= 10
  );
}

/* =========================================
   BATTERY STATUS
========================================= */

// Determines whether the battery should display a low-power warning.

function isBatteryLow(
  batteryRemaining: number | null | undefined,
  batteryCharging: boolean | null | undefined,
): boolean {
  if (
    !isValidBatteryPercentage(batteryRemaining) ||
    batteryCharging === true
  ) {
    return false;
  }

  return batteryRemaining <= BATTERY_LOW_THRESHOLD;
}

// Returns the appropriate battery status for display.

function getBatteryStatus(
  batteryRemaining: number | null | undefined,
  batteryCharging: boolean | null | undefined,
): MetricStatus {
  if (!isValidBatteryPercentage(batteryRemaining)) {
    return {
      label: 'Unavailable',
      description: 'Battery remaining information is unavailable or outside the valid 0–100% range.',
      className: 'unavailable',
    };
  }

  if (batteryCharging === true) {
    return {
      label: 'Charging',
      description: 'The Beacon is currently charging. Low-battery warning is suppressed.',
      className: 'normal',
    };
  }

  if (batteryRemaining <= BATTERY_LOW_THRESHOLD) {
    return {
      label: 'Low battery',
      description: `Battery remaining is ${batteryRemaining.toFixed(1)}%. The operational warning threshold is ${BATTERY_LOW_THRESHOLD}%.`,
      className: 'warning',
    };
  }

  return {
    label: 'Normal',
    description: 'Battery remaining is above the configured low-battery warning threshold.',
    className: 'normal',
  };
}

/* =========================================
   SIGNAL QUALITY STATUS
========================================= */

// Determines whether the signal quality should display a warning.

function isSignalPoor(
  signalQuality: number | null | undefined,
): boolean {
  if (!isValidSignalQuality(signalQuality)) {
    return false;
  }

  return signalQuality <= SIGNAL_POOR_THRESHOLD;
}

// Returns the appropriate signal quality status for display.

function getSignalStatus(
  signalQuality: number | null | undefined,
): MetricStatus {
  if (!isValidSignalQuality(signalQuality)) {
    return {
      label: 'Unavailable',
      description: 'Signal quality information is unavailable or outside the valid 0–10 range.',
      className: 'unavailable',
    };
  }

  if (signalQuality <= SIGNAL_POOR_THRESHOLD) {
    return {
      label: 'Poor signal',
      description: `Signal quality is ${signalQuality}/10. The operational warning threshold is ${SIGNAL_POOR_THRESHOLD}/10 or below.`,
      className: 'warning',
    };
  }

  return {
    label: 'Normal',
    description: 'Signal quality is above the configured poor-signal warning threshold.',
    className: 'normal',
  };
}

/* =========================================
   LATENCY STATUS
========================================= */

// Determines whether communication latency should display a warning.

function isLatencyHigh(
  latency: number | null | undefined,
): boolean {
  if (!isValidNumber(latency) || latency < 0) {
    return false;
  }

  return latency >= LATENCY_HIGH_THRESHOLD;
}

// Returns the appropriate latency status for display.

function getLatencyStatus(
  latency: number | null | undefined,
): MetricStatus {
  if (!isValidNumber(latency) || latency < 0) {
    return {
      label: 'Unavailable',
      description: 'Communication latency information is unavailable or invalid.',
      className: 'unavailable',
    };
  }

  if (latency >= LATENCY_HIGH_THRESHOLD) {
    return {
      label: 'High latency',
      description: `Communication delay is ${latency.toFixed(0)} ms. The operational warning threshold is ${LATENCY_HIGH_THRESHOLD} ms.`,
      className: 'warning',
    };
  }

  return {
    label: 'Normal',
    description: 'Communication latency is below the configured high-latency warning threshold.',
    className: 'normal',
  };
}

/* =========================================
   TEMPERATURE STATUS
========================================= */

// Checks whether a temperature reading is valid.

function isValidTemperature(
  temperature: number | null | undefined,
): temperature is number {
  return isValidNumber(temperature);
}

// Checks whether a Beacon M temperature is outside its documented operating range.

function isTemperatureOutsideRange(
  temperature: number | null | undefined,
  beaconType: Beacon['beacon_type'],
): boolean {
  if (
    beaconType !== 'M' ||
    !isValidTemperature(temperature)
  ) {
    return false;
  }

  return (
    temperature < BEACON_TEMPERATURE_MIN ||
    temperature > BEACON_TEMPERATURE_MAX
  );
}

// Returns the appropriate temperature status for display.

function getTemperatureStatus(
  temperature: number | null | undefined,
  beaconType: Beacon['beacon_type'],
): TemperatureStatus {
  if (!isValidTemperature(temperature)) {
    return {
      label: 'Unavailable',
      description: 'Temperature reading is unavailable or invalid.',
      className: 'unavailable',
    };
  }

  // Only apply the documented operating range to Beacon M.

  if (beaconType !== 'M') {
    return {
      label: 'Reading available',
      description: 'Temperature reading received. No documented operating range is configured for this Beacon type.',
      className: 'within-range',
    };
  }

  if (temperature < BEACON_TEMPERATURE_MIN) {
    return {
      label: 'Too low',
      description: `Temperature is too low. Beacon M's documented minimum operating temperature is ${BEACON_TEMPERATURE_MIN}°C.`,
      className: 'outside-range',
    };
  }

  if (temperature > BEACON_TEMPERATURE_MAX) {
    return {
      label: 'Too high',
      description: `Temperature is too high. Beacon M's documented maximum operating temperature is ${BEACON_TEMPERATURE_MAX}°C.`,
      className: 'outside-range',
    };
  }

  return {
    label: 'Within operating range',
    description: `Temperature is within the documented Beacon M operating range of ${BEACON_TEMPERATURE_MIN}°C to ${BEACON_TEMPERATURE_MAX}°C.`,
    className: 'within-range',
  };
}

/* =========================================
   CRC STATUS
========================================= */

// Returns the appropriate CRC validation status.

function getCrcStatus(
  crcVerified: boolean | null | undefined,
): CrcStatus {
  if (crcVerified === true) {
    return {
      label: 'Verified',
      description: 'Telemetry message integrity check passed.',
      className: 'verified',
    };
  }

  if (crcVerified === false) {
    return {
      label: 'Failed',
      description: 'Telemetry message integrity check failed.',
      className: 'failed',
    };
  }

  return {
    label: 'Unavailable',
    description: 'CRC validation data is unavailable.',
    className: 'unavailable',
  };
}

/* =========================================
   GENERAL HELPERS
========================================= */

// Shortens a UUID for compact display.

function shortenId(uid: string) {
  return uid.slice(0, 8);
}

// Formats a numeric value with optional decimal places and units.

function formatValue(
  value: number | null | undefined,
  decimals = 1,
  unit = '',
) {
  if (!isValidNumber(value)) {
    return 'N/A';
  }

  return `${value.toFixed(decimals)}${unit}`;
}

// Formats a timestamp for local display.

function formatTimestamp(
  timestamp: string | null | undefined,
) {
  if (!timestamp) {
    return 'N/A';
  }

  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return 'N/A';
  }

  return date.toLocaleString();
}

// Formats a date without applying a timezone offset.

function formatDate(
  dateString: string | null | undefined,
) {
  if (!dateString) {
    return 'N/A';
  }

  const date = new Date(`${dateString}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return 'N/A';
  }

  return date.toLocaleDateString();
}

// Converts an enum-style status into readable text.

function formatStatus(
  status: string | null | undefined,
) {
  if (!status) {
    return 'Unknown';
  }

  return status.replace(/_/g, ' ').replace(/\b\w/g, (letter) =>
    letter.toUpperCase()
  );
}

/* =========================================
   TELEMETRY PANEL
========================================= */

function TelemetryPanel({
  beacon,
  telemetry: liveTelemetry,
}: TelemetryPanelProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('beacon');
  const [telemetryOverride, setTelemetryOverride] = useState<BeaconTelemetry | null>(null);
  const [beaconTypeOverride, setBeaconTypeOverride] = useState<Beacon['beacon_type'] | null>(null);

  // Allows console tests to update React state without changing live API data.
  useEffect(() => {
    const handleMockTelemetry = (event: Event) => {
      const customEvent = event as CustomEvent<Partial<BeaconTelemetry> & { beacon_type?: Beacon['beacon_type'] }>;
      const { beacon_type: mockedBeaconType, ...mockedTelemetry } = customEvent.detail;

      setTelemetryOverride((current) => ({
        ...(current ?? liveTelemetry ?? {}),
        ...mockedTelemetry,
      } as BeaconTelemetry));

      if (mockedBeaconType) {
        setBeaconTypeOverride(mockedBeaconType);
      }
    };

    const handleResetMockTelemetry = () => {
      setTelemetryOverride(null);
      setBeaconTypeOverride(null);
    };

    window.addEventListener('beacon-telemetry-mock', handleMockTelemetry);
    window.addEventListener('beacon-telemetry-mock-reset', handleResetMockTelemetry);

    return () => {
      window.removeEventListener('beacon-telemetry-mock', handleMockTelemetry);
      window.removeEventListener('beacon-telemetry-mock-reset', handleResetMockTelemetry);
    };
  }, [liveTelemetry]);

  // Use mocked values only while the console override is active.
  const telemetry = telemetryOverride ?? liveTelemetry;
  const effectiveBeaconType = beaconTypeOverride ?? beacon.beacon_type;

  const [satellite, setSatellite] = useState<Satellite | null>(null);
  const [satelliteLoading, setSatelliteLoading] = useState(false);
  const [satelliteError, setSatelliteError] = useState<string | null>(null);
  const [isMockSatellite, setIsMockSatellite] = useState(false);

  /* =========================================
     FETCH SATELLITE INFORMATION
  ========================================= */

  useEffect(() => {
    let cancelled = false;

    // Retrieves the Satellite associated with the current Beacon.

    async function loadSatellite() {
      if (activeTab !== 'satellite') {
        return;
      }

      setSatellite(null);
      setSatelliteError(null);
      setIsMockSatellite(false);

      if (!beacon.satellite_uid) {
        setSatelliteLoading(false);
        return;
      }

      setSatelliteLoading(true);

      try {
        const data = await getSatelliteByUid(beacon.satellite_uid);

        if (cancelled) {
          return;
        }

        if (data) {
          setSatellite(data);
          setIsMockSatellite(false);
          return;
        }

        if (USE_MOCK_SATELLITE_DATA) {
          setSatellite(MOCK_SATELLITE);
          setIsMockSatellite(true);
        } else {
          setSatelliteError(
            'No Satellite record was found for this Beacon assignment.',
          );
        }
      } catch (error) {
        if (cancelled) {
          return;
        }

        if (USE_MOCK_SATELLITE_DATA) {
          setSatellite(MOCK_SATELLITE);
          setIsMockSatellite(true);
        } else {
          setSatelliteError(
            error instanceof Error
              ? error.message
              : 'Unable to load Satellite information.',
          );
        }
      } finally {
        if (!cancelled) {
          setSatelliteLoading(false);
        }
      }
    }

    loadSatellite();

    return () => {
      cancelled = true;
    };
  }, [activeTab, beacon.satellite_uid]);

  /* =========================================
     TELEMETRY DISPLAY VALUES
  ========================================= */

  // Only display battery percentages within the valid 0–100 range.

  const batteryPercentage = isValidBatteryPercentage(
    telemetry?.battery_remaining,
  )
    ? telemetry.battery_remaining
    : null;

  const batteryWidth = batteryPercentage !== null
    ? `${batteryPercentage}%`
    : '0%';

  const batteryLow = isBatteryLow(
    batteryPercentage,
    telemetry?.battery_charging,
  );

  const batteryStatus = getBatteryStatus(
    batteryPercentage,
    telemetry?.battery_charging,
  );

  // Only display signal readings within the valid 0–10 range.

  const signalQuality = telemetry?.signal_quality ?? null;

  const validSignal = isValidSignalQuality(signalQuality)
    ? signalQuality
    : null;

  // Keep the displayed reading precise so it cannot appear below the threshold
  // while the underlying value is technically above it.
  const signalDisplay = validSignal === null
    ? 'N/A'
    : Number.isInteger(validSignal)
      ? String(validSignal)
      : String(Number(validSignal.toFixed(2)));

  const signalPoor = isSignalPoor(signalQuality);
  const signalStatus = getSignalStatus(signalQuality);

  const latencyHigh = isLatencyHigh(telemetry?.latency);
  const latencyStatus = getLatencyStatus(telemetry?.latency);

  // A valid location requires both finite latitude and longitude values.

  const hasLocation =
    telemetry?.location_latitude !== null &&
    telemetry?.location_latitude !== undefined &&
    telemetry?.location_longitude !== null &&
    telemetry?.location_longitude !== undefined &&
    Number.isFinite(telemetry.location_latitude) &&
    Number.isFinite(telemetry.location_longitude);

  const crcStatus = getCrcStatus(telemetry?.crc_verified);

  const temperatureStatus = getTemperatureStatus(
    telemetry?.temperature,
    effectiveBeaconType,
  );

  const temperatureOutsideRange = isTemperatureOutsideRange(
    telemetry?.temperature,
    effectiveBeaconType,
  );

  const temperatureWarningLabel =
    temperatureOutsideRange && isValidNumber(telemetry?.temperature)
      ? telemetry.temperature < BEACON_TEMPERATURE_MIN
        ? 'TEMPERATURE TOO LOW'
        : 'TEMPERATURE TOO HIGH'
      : null;

  /* =========================================
     RENDER
  ========================================= */

  return (
    <section className="dashboard__telemetry telemetry-panel">

      {/* PANEL HEADER */}

      <header className="telemetry-panel__header">
        <div>
          <h2 className="telemetry-panel__title">
            ASSET INFORMATION
          </h2>

          <p className="telemetry-panel__subtitle">
            {beacon.alias || 'Unnamed Beacon'}
          </p>
        </div>
      </header>

      {/* TABS */}

      <div
        className="telemetry-panel__tabs"
        role="tablist"
        aria-label="Asset information"
      >
        <button
          id="beacon-tab"
          type="button"
          className={
            activeTab === 'beacon'
              ? 'telemetry-panel__tab telemetry-panel__tab--active'
              : 'telemetry-panel__tab'
          }
          onClick={() => setActiveTab('beacon')}
          role="tab"
          aria-selected={activeTab === 'beacon'}
          aria-controls="beacon-tab-panel"
        >
          Beacon
        </button>

        <button
          id="satellite-tab"
          type="button"
          className={
            activeTab === 'satellite'
              ? 'telemetry-panel__tab telemetry-panel__tab--active'
              : 'telemetry-panel__tab'
          }
          onClick={() => setActiveTab('satellite')}
          role="tab"
          aria-selected={activeTab === 'satellite'}
          aria-controls="satellite-tab-panel"
        >
          Satellite
        </button>
      </div>

      <div className="telemetry-panel__content">

        {/* =========================================
            BEACON TAB
        ========================================= */}

        {activeTab === 'beacon' ? (
          <div
            id="beacon-tab-panel"
            className="telemetry-panel__details"
            role="tabpanel"
            aria-labelledby="beacon-tab"
            tabIndex={0}
          >

            {/* BEACON INFORMATION */}

            <section className="telemetry-panel__section telemetry-panel__section--beacon">
              <div className="telemetry-panel__section-title">
                <div>
                  <span className="telemetry-panel__section-eyebrow">
                    ASSET DETAILS
                  </span>

                  <h3>BEACON INFORMATION</h3>
                </div>
              </div>

              <div className="telemetry-panel__data-grid">

                <div className="telemetry-panel__data-item">
                  <span>Beacon Name</span>
                  <strong>
                    {beacon.alias || 'Unnamed Beacon'}
                  </strong>
                </div>

                <div className="telemetry-panel__data-item">
                  <span>Beacon ID</span>
                  <strong>{shortenId(beacon.uid)}</strong>
                </div>

                <div className="telemetry-panel__data-item">
                  <span>Status</span>
                  <strong
                    className={
                      beacon.status === 'activated'
                        ? 'telemetry-panel__status--active'
                        : 'telemetry-panel__status--inactive'
                    }
                  >
                    {beacon.status}
                  </strong>
                </div>

                <div className="telemetry-panel__data-item">
                  <span>Team Assignment</span>
                  <strong>
                    {beacon.team_uid
                      ? shortenId(beacon.team_uid)
                      : 'Unassigned'}
                  </strong>
                </div>

                <div className="telemetry-panel__data-item">
                  <span>Satellite Assignment</span>
                  <strong>
                    {beacon.satellite_uid
                      ? shortenId(beacon.satellite_uid)
                      : 'Unassigned'}
                  </strong>
                </div>

              </div>
            </section>

            {/* BEACON TELEMETRY */}

            <section className="telemetry-panel__section telemetry-panel__section--telemetry">

              <div className="telemetry-panel__section-title telemetry-panel__section-title--telemetry">
                <div>
                  <span className="telemetry-panel__section-eyebrow">
                    REAL-TIME DATA
                  </span>

                  <h3>BEACON TELEMETRY</h3>
                </div>

                <span className="telemetry-panel__refresh-label">
                  <span
                    className={`telemetry-panel__live-dot ${
                      telemetry
                        ? ''
                        : 'telemetry-panel__live-dot--inactive'
                    }`}
                  />

                  {telemetry ? 'DATA RECEIVED' : 'AWAITING DATA'}
                </span>
              </div>

              {!telemetry && (
                <p className="telemetry-panel__empty">
                  Waiting for the first telemetry reading from this Beacon...
                </p>
              )}

              {telemetry && (
                <div className="telemetry-panel__telemetry-content">

                  {/* POWER AND COMMUNICATION */}

                  <div className="telemetry-panel__section-heading">
                    POWER & COMMUNICATION
                  </div>

                  <div className="telemetry-panel__metric-grid">

                    {/* BATTERY */}

                    <div
                      className={`telemetry-panel__metric-card ${
                        batteryLow
                          ? 'telemetry-panel__metric-card--warning'
                          : ''
                      }`}
                      title={batteryStatus.description}
                    >
                      <div className="telemetry-panel__metric-header">
                        <BatteryChargingFullIcon />
                        <span>BATTERY</span>
                      </div>

                      <strong
                        className={`telemetry-panel__metric-value ${
                          batteryLow
                            ? 'telemetry-panel__metric-value--warning'
                            : ''
                        }`}
                      >
                        {batteryPercentage !== null
                          ? formatValue(batteryPercentage, 1, '%')
                          : 'N/A'}
                      </strong>

                      <div className="telemetry-panel__progress-track">
                        <div
                          className={`telemetry-panel__progress-fill ${
                            batteryLow
                              ? 'telemetry-panel__progress-fill--warning'
                              : ''
                          }`}
                          style={{ width: batteryWidth }}
                        />
                      </div>

                      {!batteryLow && (
                        <span
                          className={`telemetry-panel__metric-caption telemetry-panel__metric-status telemetry-panel__metric-status--${batteryStatus.className}`}
                        >
                          {batteryStatus.label}
                        </span>
                      )}

                      {batteryLow && (
                        <span className="telemetry-panel__warning-label" role="status">
                          LOW BATTERY
                        </span>
                      )}

                    </div>

                    {/* SIGNAL QUALITY */}

                    <div
                      className={`telemetry-panel__metric-card ${
                        signalPoor
                          ? 'telemetry-panel__metric-card--warning'
                          : ''
                      }`}
                      title={signalStatus.description}
                    >
                      <div className="telemetry-panel__metric-header">
                        <SignalCellularAltIcon />
                        <span>SIGNAL QUALITY</span>
                      </div>

                      <strong
                        className={`telemetry-panel__metric-value ${
                          signalPoor
                            ? 'telemetry-panel__metric-value--warning'
                            : ''
                        }`}
                      >
                        {validSignal !== null
                          ? `${signalDisplay}/10`
                          : 'N/A'}
                      </strong>

                      <div
                        className="telemetry-panel__signal-bars"
                        role="img"
                        aria-label={validSignal === null ? 'Signal unavailable' : `Signal quality ${signalDisplay} out of 10`}
                      >
                        {Array.from({ length: 10 }, (_, index) => {
                          const fill = validSignal === null
                            ? 0
                            : Math.max(0, Math.min(1, validSignal - index));

                          return (
                            <span
                              key={index}
                              className={[
                                'telemetry-panel__signal-bar',
                                fill > 0 ? 'telemetry-panel__signal-bar--active' : '',
                                signalPoor && fill > 0 ? 'telemetry-panel__signal-bar--warning' : '',
                              ].filter(Boolean).join(' ')}
                              style={{
                                background: fill > 0
                                  ? `linear-gradient(to top, ${signalPoor ? '#EF4444' : '#F2CD58'} ${fill * 100}%, #3A424F ${fill * 100}%)`
                                  : '#3A424F',
                              }}
                            />
                          );
                        })}
                      </div>

                      {!signalPoor && (
                        <span
                          className={`telemetry-panel__metric-caption telemetry-panel__metric-status telemetry-panel__metric-status--${signalStatus.className}`}
                        >
                          {signalStatus.label}
                        </span>
                      )}

                      {signalPoor && (
                        <span className="telemetry-panel__warning-label" role="status">
                          POOR SIGNAL QUALITY
                        </span>
                      )}

                    </div>

                    {/* LATENCY */}

                    <div
                      className={`telemetry-panel__metric-card ${
                        latencyHigh
                          ? 'telemetry-panel__metric-card--warning'
                          : ''
                      }`}
                      title={latencyStatus.description}
                    >
                      <div className="telemetry-panel__metric-header">
                        <SpeedIcon />
                        <span>LATENCY</span>
                      </div>

                      <strong
                        className={`telemetry-panel__metric-value ${
                          latencyHigh
                            ? 'telemetry-panel__metric-value--warning'
                            : ''
                        }`}
                      >
                        {formatValue(telemetry.latency, 0, ' ms')}
                      </strong>

                      {!latencyHigh && (
                        <span
                          className={`telemetry-panel__metric-caption telemetry-panel__metric-status telemetry-panel__metric-status--${latencyStatus.className}`}
                        >
                          {latencyStatus.label}
                        </span>
                      )}

                      {latencyHigh && (
                        <span className="telemetry-panel__warning-label" role="status">
                          HIGH COMMUNICATION DELAY
                        </span>
                      )}

                    </div>

                    {/* CRC VALIDATION */}

                    <div
                      className={`telemetry-panel__metric-card ${
                        crcStatus.className === 'failed'
                          ? 'telemetry-panel__metric-card--warning'
                          : ''
                      }`}
                      title={crcStatus.description}
                    >
                      <div className="telemetry-panel__metric-header">

                        {crcStatus.className === 'verified' ? (
                          <CheckCircleIcon className="telemetry-panel__crc-icon--verified" />
                        ) : crcStatus.className === 'failed' ? (
                          <ErrorOutlineIcon className="telemetry-panel__crc-icon--failed" />
                        ) : (
                          <InfoOutlinedIcon className="telemetry-panel__crc-icon--unavailable" />
                        )}

                        <span>CRC VALIDATION</span>
                      </div>

                      <strong
                        className={`telemetry-panel__metric-value telemetry-panel__crc-status--${crcStatus.className}`}
                      >
                        {crcStatus.label}
                      </strong>

                      <span className="telemetry-panel__metric-caption">
                        {crcStatus.description}
                      </span>

                      {crcStatus.className === 'failed' && (
                        <span className="telemetry-panel__warning-label" role="status">
                          INTEGRITY CHECK FAILED
                        </span>
                      )}
                    </div>

                  </div>

                  {/* ENVIRONMENT */}

                  <div className="telemetry-panel__section-heading">
                    ENVIRONMENT
                  </div>

                  <div className="telemetry-panel__data-grid">

                    {/* TEMPERATURE */}

                    <div
                      className={
                        temperatureOutsideRange
                          ? 'telemetry-panel__data-item telemetry-panel__data-item--warning'
                          : 'telemetry-panel__data-item'
                      }
                      aria-label={
                        temperatureOutsideRange
                          ? temperatureStatus.description
                          : undefined
                      }
                    >
                      <span>
                        <ThermostatIcon className="telemetry-panel__inline-icon" />
                        Temperature
                      </span>

                      <strong>
                        {formatValue(telemetry.temperature, 1, ' °C')}
                      </strong>

                      {!temperatureOutsideRange && (
                        <span
                          className={`telemetry-panel__temperature-status telemetry-panel__temperature-status--${temperatureStatus.className}`}
                          title={temperatureStatus.description}
                        >
                          {temperatureStatus.label}
                        </span>
                      )}

                      {temperatureWarningLabel && (
                        <span className="telemetry-panel__warning-label" role="status">
                          {temperatureWarningLabel}
                        </span>
                      )}

                    </div>

                    {/* ALTITUDE */}

                    <div className="telemetry-panel__data-item">
                      <span>
                        <GpsFixedIcon className="telemetry-panel__inline-icon" />
                        Altitude
                      </span>

                      <strong>
                        {formatValue(telemetry.location_altitude, 1, ' m')}
                      </strong>
                    </div>

                  </div>

                  {/* LOCATION */}

                  <div className="telemetry-panel__section-heading">
                    LATEST LOCATION
                  </div>

                  {hasLocation ? (
                    <div className="telemetry-panel__data-grid">

                      <div className="telemetry-panel__data-item">
                        <span>Latitude</span>
                        <strong>
                          {formatValue(telemetry.location_latitude, 5)}
                        </strong>
                      </div>

                      <div className="telemetry-panel__data-item">
                        <span>Longitude</span>
                        <strong>
                          {formatValue(telemetry.location_longitude, 5)}
                        </strong>
                      </div>

                      <div className="telemetry-panel__data-item">
                        <span>Altitude</span>
                        <strong>
                          {formatValue(telemetry.location_altitude, 1, ' m')}
                        </strong>
                      </div>

                      <div className="telemetry-panel__data-item">
                        <span>Location Precision</span>
                        <strong>
                          {formatValue(telemetry.location_precision, 1, ' m')}
                        </strong>
                      </div>

                      <div className="telemetry-panel__data-item">
                        <span>Location Timestamp</span>
                        <strong>
                          {formatTimestamp(telemetry.location_timestamp)}
                        </strong>
                      </div>

                    </div>
                  ) : (
                    <p className="telemetry-panel__empty">
                      No valid location readings are available.
                    </p>
                  )}

                  {/* MOVEMENT AND ORIENTATION */}

                  <div className="telemetry-panel__section-heading">
                    MOVEMENT & ORIENTATION
                  </div>

                  {/* LINEAR ACCELERATION */}

                  <div className="telemetry-panel__subheading">
                    <SensorsIcon />
                    <span>LINEAR ACCELERATION</span>
                  </div>

                  <div className="telemetry-panel__data-grid">

                    <div className="telemetry-panel__data-item">
                      <span>X Axis</span>
                      <strong>
                        {formatValue(telemetry.imu_acc_x, 3)}
                      </strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>Y Axis</span>
                      <strong>
                        {formatValue(telemetry.imu_acc_y, 3)}
                      </strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>Z Axis</span>
                      <strong>
                        {formatValue(telemetry.imu_acc_z, 3)}
                      </strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>Precision</span>
                      <strong>
                        {formatValue(telemetry.imu_acc_precision, 3)}
                      </strong>
                    </div>

                  </div>

                  {/* ANGULAR VELOCITY */}

                  <div className="telemetry-panel__subheading">
                    <ExploreIcon />
                    <span>ANGULAR VELOCITY</span>
                  </div>

                  <div className="telemetry-panel__data-grid">

                    <div className="telemetry-panel__data-item">
                      <span>X Axis</span>
                      <strong>
                        {formatValue(telemetry.imu_rot_x, 3)}
                      </strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>Y Axis</span>
                      <strong>
                        {formatValue(telemetry.imu_rot_y, 3)}
                      </strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>Z Axis</span>
                      <strong>
                        {formatValue(telemetry.imu_rot_z, 3)}
                      </strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>Precision</span>
                      <strong>
                        {formatValue(telemetry.imu_rot_precision, 3)}
                      </strong>
                    </div>

                  </div>

                  {/* ORIENTATION */}

                  <div className="telemetry-panel__subheading">
                    <ExploreIcon />
                    <span>ORIENTATION</span>
                  </div>

                  <div className="telemetry-panel__data-grid">

                    <div className="telemetry-panel__data-item">
                      <span>X Axis</span>
                      <strong>
                        {formatValue(telemetry.orientation_x, 2, '°')}
                      </strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>Y Axis</span>
                      <strong>
                        {formatValue(telemetry.orientation_y, 2, '°')}
                      </strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>Precision</span>
                      <strong>
                        {formatValue(telemetry.orientation_precision, 2, '°')}
                      </strong>
                    </div>

                  </div>

                  {/* SYSTEM INFORMATION */}

                  <div className="telemetry-panel__section-heading">
                    SYSTEM INFORMATION
                  </div>

                  <div className="telemetry-panel__data-grid">

                    <div className="telemetry-panel__data-item">
                      <span>
                        <MemoryIcon className="telemetry-panel__inline-icon" />
                        Firmware Version
                      </span>

                      <strong>
                        {telemetry.firmware_version || 'N/A'}
                      </strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>
                        <AccessTimeIcon className="telemetry-panel__inline-icon" />
                        Telemetry Received
                      </span>

                      <strong>
                        {formatTimestamp(telemetry.created_at)}
                      </strong>
                    </div>

                  </div>

                </div>
              )}
            </section>
          </div>
        ) : (

          /* =========================================
              SATELLITE TAB
          ========================================= */

          <div
            id="satellite-tab-panel"
            className="telemetry-panel__details"
            role="tabpanel"
            aria-labelledby="satellite-tab"
            tabIndex={0}
          >

            {!beacon.satellite_uid ? (
              <div className="telemetry-panel__empty-state">
                <div className="telemetry-panel__empty-icon">
                  <SatelliteAltIcon />
                </div>

                <h3>No Satellite Assigned</h3>

                <p>
                  This Beacon is not currently assigned to a Satellite.
                  Satellite information cannot be displayed.
                </p>
              </div>
            ) : satelliteLoading ? (
              <div
                className="telemetry-panel__empty-state"
                role="status"
                aria-live="polite"
              >
                <div className="telemetry-panel__empty-icon">
                  <SatelliteAltIcon />
                </div>

                <h3>Loading Satellite Information</h3>

                <p>
                  Retrieving the Satellite record associated with this Beacon...
                </p>
              </div>
            ) : satelliteError ? (
              <div className="telemetry-panel__section">
                <div className="telemetry-panel__section-title">
                  <div>
                    <span className="telemetry-panel__section-eyebrow">
                      SATELLITE DATA
                    </span>

                    <h3>UNABLE TO LOAD SATELLITE</h3>
                  </div>
                </div>

                <p className="telemetry-panel__error" role="alert">
                  {satelliteError}
                </p>
              </div>
            ) : satellite ? (
              <>

                {/* DEMO DATA INDICATOR */}

                {isMockSatellite && (
                  <div className="telemetry-panel__demo-notice">
                    <InfoOutlinedIcon />

                    <span>
                      DEMO DATA — This is temporary test information,
                      not a real ANT61 Satellite record.
                    </span>
                  </div>
                )}

                {/* SATELLITE INFORMATION */}

                <section className="telemetry-panel__section telemetry-panel__section--satellite">

                  <div className="telemetry-panel__section-title">
                    <div>
                      <span className="telemetry-panel__section-eyebrow">
                        ASSET DETAILS
                      </span>

                      <h3>SATELLITE INFORMATION</h3>
                    </div>

                    <SatelliteAltIcon className="telemetry-panel__satellite-heading-icon" />
                  </div>

                  <div className="telemetry-panel__data-grid">

                    <div className="telemetry-panel__data-item">
                      <span>Satellite Name</span>
                      <strong>{satellite.name}</strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>Satellite ID</span>
                      <strong>{shortenId(satellite.uid)}</strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>SATCAT ID</span>
                      <strong>{satellite.satcat_id ?? 'N/A'}</strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>Status</span>
                      <strong
                        className={`telemetry-panel__satellite-status telemetry-panel__satellite-status--${satellite.status}`}
                      >
                        {formatStatus(satellite.status)}
                      </strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>Team Assignment</span>
                      <strong>
                        {satellite.team_uid
                          ? shortenId(satellite.team_uid)
                          : 'Unassigned'}
                      </strong>
                    </div>

                  </div>
                </section>

                {/* LAUNCH INFORMATION */}

                <section className="telemetry-panel__section telemetry-panel__section--satellite">

                  <div className="telemetry-panel__section-title">
                    <div>
                      <span className="telemetry-panel__section-eyebrow">
                        MISSION PLANNING
                      </span>

                      <h3>LAUNCH INFORMATION</h3>
                    </div>

                    <RocketLaunchIcon className="telemetry-panel__satellite-heading-icon" />
                  </div>

                  <div className="telemetry-panel__data-grid">

                    <div className="telemetry-panel__data-item">
                      <span>Planned Launch Date</span>
                      <strong>
                        {formatDate(satellite.launch_date)}
                      </strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>Launch Location</span>
                      <strong>
                        {satellite.launch_location || 'N/A'}
                      </strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>Launch Permit Date</span>
                      <strong>
                        {formatDate(satellite.launch_permit_date)}
                      </strong>
                    </div>

                  </div>
                </section>

                {/* ORBITAL PARAMETERS */}

                <section className="telemetry-panel__section telemetry-panel__section--satellite">

                  <div className="telemetry-panel__section-title">
                    <div>
                      <span className="telemetry-panel__section-eyebrow">
                        PLANNED ORBIT
                      </span>

                      <h3>ORBITAL PARAMETERS</h3>
                    </div>

                    <ExploreIcon className="telemetry-panel__satellite-heading-icon" />
                  </div>

                  <div className="telemetry-panel__data-grid">

                    <div className="telemetry-panel__data-item">
                      <span>Planned Orbit Altitude</span>
                      <strong>
                        {formatValue(satellite.orbit_p_altitude, 2)}
                      </strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>Ascending Node</span>
                      <strong>
                        {formatValue(satellite.orbit_p_anode, 2)}
                      </strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>Apogee</span>
                      <strong>
                        {formatValue(satellite.orbit_p_apogee, 2)}
                      </strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>Inclination</span>
                      <strong>
                        {formatValue(satellite.orbit_p_inclination, 2)}
                      </strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>Perigee</span>
                      <strong>
                        {formatValue(satellite.orbit_p_perigee, 2)}
                      </strong>
                    </div>

                  </div>
                </section>

                {/* MISSION INFORMATION */}

                <section className="telemetry-panel__section telemetry-panel__section--satellite">

                  <div className="telemetry-panel__section-title">
                    <div>
                      <span className="telemetry-panel__section-eyebrow">
                        MISSION DETAILS
                      </span>

                      <h3>MISSION INFORMATION</h3>
                    </div>
                  </div>

                  <div className="telemetry-panel__data-grid">

                    <div className="telemetry-panel__data-item">
                      <span>Planned Mission Duration</span>
                      <strong>
                        {formatValue(satellite.orbit_p_missionDuration, 2)}
                      </strong>
                    </div>

                  </div>
                </section>

              </>
            ) : null}

          </div>
        )}

      </div>
    </section>
  );
}

export default TelemetryPanel;
