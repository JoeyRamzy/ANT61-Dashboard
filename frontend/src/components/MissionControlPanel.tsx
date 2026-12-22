
import type { Beacon } from '../api/telemetry';

import './MissionControlPanel.css';

interface MissionControlPanelProps {
  beacon: Beacon;
}

function MissionControlPanel({
  beacon,
}: MissionControlPanelProps) {
  return (
    <aside className="dashboard__mission mission-panel">
      <header className="mission-panel__header">
        <div>
          <h2 className="mission-panel__title">
            MISSION CONTROL
          </h2>

          <p className="mission-panel__subtitle">
            Communication and operations
          </p>
        </div>

        <span className="mission-panel__indicator" />
      </header>

      <div className="mission-panel__content">
        <div className="mission-panel__beacon">
          <span>ACTIVE BEACON</span>

          <strong>
            {beacon.alias || 'Unnamed Beacon'}
          </strong>
        </div>

        <div className="mission-panel__section">
          <h3>MESSAGE OPERATIONS</h3>

          <div className="mission-panel__placeholder">
            <div className="mission-panel__icon">↔</div>

            <strong>Message Management</strong>

            <p>
              Upstream and downstream messages,
              delivery progress and acknowledgements
              will appear here.
            </p>
          </div>
        </div>

        <div className="mission-panel__section">
          <h3>MISSION TASKS</h3>

          <div className="mission-panel__placeholder">
            <div className="mission-panel__icon">⌘</div>

            <strong>Task Operations</strong>

            <p>
              Beacon commands, operation status and
              task results will appear here.
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}

export default MissionControlPanel;
