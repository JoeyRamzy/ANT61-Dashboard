
import { useState } from 'react';

import type { Beacon } from '../api/telemetry';

import './TelemetryPanel.css';

interface TelemetryPanelProps {
  beacon: Beacon;
}

type ActiveTab = 'beacon' | 'satellite';

function TelemetryPanel({ beacon }: TelemetryPanelProps) {
  const [activeTab, setActiveTab] =
    useState<ActiveTab>('beacon');

  const shortenId = (uid: string) => uid.slice(0, 8);

  return (
    <section className="dashboard__telemetry telemetry-panel">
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

      {/* Information tabs */}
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
        {activeTab === 'beacon' ? (
          <div className="telemetry-panel__details">
            <div className="telemetry-panel__section-heading">
              BEACON DETAILS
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

            <div className="telemetry-panel__section-heading">
              LATEST LOCATION
            </div>

            {beacon.location ? (
              <div className="telemetry-panel__data-grid">
                <div className="telemetry-panel__data-item">
                  <span>Latitude</span>
                  <strong>
                    {beacon.location.location_latitude.toFixed(5)}
                  </strong>
                </div>

                <div className="telemetry-panel__data-item">
                  <span>Longitude</span>
                  <strong>
                    {beacon.location.location_longitude.toFixed(5)}
                  </strong>
                </div>

                <div className="telemetry-panel__data-item">
                  <span>Altitude</span>
                  <strong>
                    {beacon.location.location_altitude !== null
                      ? `${beacon.location.location_altitude} m`
                      : 'N/A'}
                  </strong>
                </div>

                <div className="telemetry-panel__data-item">
                  <span>Location Timestamp</span>
                  <strong>
                    {new Date(
                      beacon.location.location_timestamp
                    ).toLocaleString()}
                  </strong>
                </div>
              </div>
            ) : (
              <p className="telemetry-panel__empty">
                No location information is available for this Beacon.
              </p>
            )}
          </div>
        ) : (
          <div className="telemetry-panel__empty-state">
            <div className="telemetry-panel__empty-icon">
              ◈
            </div>

            <h3>Satellite Information</h3>

            {beacon.satellite_uid ? (
              <>
                <p>
                  This Beacon has a Satellite assignment.
                </p>

                <strong>
                  Satellite ID: {shortenId(beacon.satellite_uid)}
                </strong>

                <p>
                  Additional Satellite information will appear
                  here once the Satellite API data is connected.
                </p>
              </>
            ) : (
              <p>
                This Beacon is not currently assigned to a Satellite.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export default TelemetryPanel;
