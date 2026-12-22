
import { useEffect, useState } from 'react';

import type {
  Beacon,
  BeaconTelemetry,
  Satellite,
} from '../api/telemetry';

import {
  getSatelliteByUid,
} from '../api/telemetry';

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

// =========================================
// TEMPORARY MOCK SATELLITE DATA
// =========================================

// Set to true to enable mock Satellite data.
// Set to false to use only real ANT61 API data.

const USE_MOCK_SATELLITE_DATA = true;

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

// =========================================
// HELPER FUNCTIONS
// =========================================

function getCrcStatus(
  crcVerified: boolean | null | undefined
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

function shortenId(uid: string) {
  return uid.slice(0, 8);
}

function formatValue(
  value: number | null | undefined,
  decimals = 1,
  unit = ''
) {
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(value)
  ) {
    return 'N/A';
  }

  return `${value.toFixed(decimals)}${unit}`;
}

function formatTimestamp(timestamp: string | null | undefined) {
  if (!timestamp) {
    return 'N/A';
  }

  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return 'N/A';
  }

  return date.toLocaleString();
}

function formatDate(dateString: string | null | undefined) {
  if (!dateString) {
    return 'N/A';
  }

  const date = new Date(`${dateString}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return 'N/A';
  }

  return date.toLocaleDateString();
}

function formatStatus(status: string | null | undefined) {
  if (!status) {
    return 'Unknown';
  }

  return status.replace(/_/g, ' ').replace(/\b\w/g, (letter) =>
    letter.toUpperCase()
  );
}

// =========================================
// TELEMETRY PANEL
// =========================================

function TelemetryPanel({
  beacon,
  telemetry,
}: TelemetryPanelProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('beacon');

  const [satellite, setSatellite] = useState<Satellite | null>(null);
  const [satelliteLoading, setSatelliteLoading] = useState(false);
  const [satelliteError, setSatelliteError] = useState<string | null>(null);
  const [isMockSatellite, setIsMockSatellite] = useState(false);

  // =========================================
  // FETCH SATELLITE INFORMATION
  // =========================================

  useEffect(() => {
    let cancelled = false;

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

        if (!cancelled) {
          if (data) {
            // Use real Satellite data when available.
            setSatellite(data);
            setIsMockSatellite(false);
          } else if (USE_MOCK_SATELLITE_DATA) {
            // API returned no Satellite record.
            setSatellite(MOCK_SATELLITE);
            setIsMockSatellite(true);
          } else {
            setSatellite(null);
          }
        }
      } catch (error) {
        if (!cancelled) {
          if (USE_MOCK_SATELLITE_DATA) {
            // API threw an error, so use mock data for testing.
            setSatellite(MOCK_SATELLITE);
            setIsMockSatellite(true);
            setSatelliteError(null);
          } else {
            setSatelliteError(
              error instanceof Error
                ? error.message
                : 'Unable to load Satellite information.'
            );
          }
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

  // =========================================
  // TELEMETRY DISPLAY VALUES
  // =========================================

  const batteryPercentage = telemetry?.battery_remaining ?? null;

  const batteryWidth =
    batteryPercentage !== null
      ? `${Math.min(Math.max(batteryPercentage, 0), 100)}%`
      : '0%';

  const signalQuality = telemetry?.signal_quality ?? null;

  const validSignal =
    signalQuality !== null && Number.isFinite(signalQuality)
      ? Math.min(Math.max(Math.round(signalQuality), 0), 10)
      : null;

  const hasLocation =
    telemetry?.location_latitude !== null &&
    telemetry?.location_latitude !== undefined &&
    telemetry?.location_longitude !== null &&
    telemetry?.location_longitude !== undefined;

  const crcStatus = getCrcStatus(telemetry?.crc_verified);

  // =========================================
  // RENDER
  // =========================================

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

      <div className="telemetry-panel__tabs">
        <button
          className={
            activeTab === 'beacon'
              ? 'telemetry-panel__tab telemetry-panel__tab--active'
              : 'telemetry-panel__tab'
          }
          onClick={() => setActiveTab('beacon')}
        >
          Beacon
        </button>

        <button
          className={
            activeTab === 'satellite'
              ? 'telemetry-panel__tab telemetry-panel__tab--active'
              : 'telemetry-panel__tab'
          }
          onClick={() => setActiveTab('satellite')}
        >
          Satellite
        </button>
      </div>

      <div className="telemetry-panel__content">

        {/* =========================================
            BEACON TAB
        ========================================= */}

        {activeTab === 'beacon' ? (
          <div className="telemetry-panel__details">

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

                    <div className="telemetry-panel__metric-card">
                      <div className="telemetry-panel__metric-header">
                        <BatteryChargingFullIcon />
                        <span>BATTERY</span>
                      </div>

                      <strong className="telemetry-panel__metric-value">
                        {formatValue(batteryPercentage, 1, '%')}
                      </strong>

                      <div className="telemetry-panel__progress-track">
                        <div
                          className="telemetry-panel__progress-fill"
                          style={{ width: batteryWidth }}
                        />
                      </div>

                      <span className="telemetry-panel__metric-caption">
                        {telemetry.battery_charging
                          ? 'Charging'
                          : 'Not charging'}
                      </span>
                    </div>

                    <div className="telemetry-panel__metric-card">
                      <div className="telemetry-panel__metric-header">
                        <SignalCellularAltIcon />
                        <span>SIGNAL QUALITY</span>
                      </div>

                      <strong className="telemetry-panel__metric-value">
                        {validSignal !== null
                          ? `${validSignal}/10`
                          : 'N/A'}
                      </strong>

                      <div className="telemetry-panel__signal-bars">
                        {Array.from({ length: 10 }, (_, index) => (
                          <span
                            key={index}
                            className={
                              validSignal !== null && index < validSignal
                                ? 'telemetry-panel__signal-bar telemetry-panel__signal-bar--active'
                                : 'telemetry-panel__signal-bar'
                            }
                          />
                        ))}
                      </div>

                      <span className="telemetry-panel__metric-caption">
                        Latest signal reading
                      </span>
                    </div>

                    <div className="telemetry-panel__metric-card">
                      <div className="telemetry-panel__metric-header">
                        <SpeedIcon />
                        <span>LATENCY</span>
                      </div>

                      <strong className="telemetry-panel__metric-value">
                        {formatValue(telemetry.latency, 0, ' ms')}
                      </strong>

                      <span className="telemetry-panel__metric-caption">
                        Communication delay
                      </span>
                    </div>

                    {/* CRC VALIDATION */}

                    <div className="telemetry-panel__metric-card">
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
                    </div>

                  </div>

                  {/* ENVIRONMENT */}

                  <div className="telemetry-panel__section-heading">
                    ENVIRONMENT
                  </div>

                  <div className="telemetry-panel__data-grid">

                    <div className="telemetry-panel__data-item">
                      <span>
                        <ThermostatIcon className="telemetry-panel__inline-icon" />
                        Temperature
                      </span>

                      <strong>
                        {formatValue(telemetry.temperature, 1, ' °C')}
                      </strong>
                    </div>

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

          <div className="telemetry-panel__details">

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
              <div className="telemetry-panel__empty-state">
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

                <p className="telemetry-panel__error">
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

                    <div className="telemetry-panel__data-item">
                      <span>Record Created</span>
                      <strong>
                        {formatTimestamp(satellite.created_at)}
                      </strong>
                    </div>

                    <div className="telemetry-panel__data-item">
                      <span>Last Updated</span>
                      <strong>
                        {formatTimestamp(satellite.updated_at)}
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
