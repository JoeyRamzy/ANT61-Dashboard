
const API_BASE_URL = 'http://localhost:3001/api';

// =========================================
// BEACON LOCATION
// =========================================

export interface BeaconLocation {
  uid: string;
  beacon_uid: string;
  created_at: string;
  location_latitude: number;
  location_longitude: number;
  location_altitude: number | null;
  location_timestamp: string;
}

// =========================================
// BEACON
// =========================================

export interface Beacon {
  uid: string;
  alias: string | null;
  status: string;
  team_uid: string | null;
  satellite_uid: string | null;
  location: BeaconLocation | null;

  // Additional fields returned by /api/beacons/:beaconUid
  beacon_type?: string;
  hardware_id?: string;
  imei?: string;
  last_seen_at?: string;
  send_mode?: string;
  created_at?: string;
  updated_at?: string | null;
}

// =========================================
// BEACON TELEMETRY
// =========================================

export interface BeaconTelemetry {
  uid: string;
  created_at: string;
  updated_at: string;
  beacon_uid: string;

  // Power
  battery_charging: boolean;
  battery_remaining: number | null;

  // Firmware
  firmware_version: string | null;

  // Linear acceleration
  imu_acc_precision: number | null;
  imu_acc_x: number | null;
  imu_acc_y: number | null;
  imu_acc_z: number | null;

  // Angular velocity
  imu_rot_precision: number | null;
  imu_rot_x: number | null;
  imu_rot_y: number | null;
  imu_rot_z: number | null;

  // Communication
  latency: number | null;

  // Location
  location_altitude: number | null;
  location_latitude: number | null;
  location_longitude: number | null;
  location_precision: number | null;
  location_timestamp: string;

  // Orientation
  orientation_precision: number | null;
  orientation_x: number | null;
  orientation_y: number | null;

  // Signal and environment
  signal_quality: number | null;
  temperature: number | null;

  // Data integrity
  crc_verified: boolean;
}

// =========================================
// SATELLITE
// =========================================

export interface Satellite {
  uid: string;
  name: string;
  status: string;
  team_uid: string | null;

  launch_date: string | null;
  launch_location: string | null;
  launch_permit_date: string | null;

  orbit_p_altitude: number | null;
  orbit_p_anode: number | null;
  orbit_p_apogee: number | null;
  orbit_p_inclination: number | null;
  orbit_p_missionDuration: number | null;
  orbit_p_perigee: number | null;

  satcat_id: string | null;
}

// =========================================
// API RESPONSE HANDLER
// =========================================

async function fetchAPI<T>(url: string): Promise<T> {
  const response = await fetch(url);

  if (!response.ok) {
    let message = `API request failed (${response.status}).`;

    try {
      const errorData = await response.json();
      if (errorData.message) {
        message = errorData.message;
      }
    } catch {
      // Use the default error message if no JSON response exists.
    }

    throw new Error(message);
  }

  return response.json();
}

// =========================================
// BEACON API FUNCTIONS
// =========================================

// Retrieve all Beacon locations
export async function getBeaconLocations(): Promise<Beacon[]> {
  return fetchAPI<Beacon[]>(
    `${API_BASE_URL}/telemetry/locations`
  );
}

// Retrieve one Beacon's complete details
export async function getBeaconByUid(
  beaconUid: string
): Promise<Beacon> {
  return fetchAPI<Beacon>(
    `${API_BASE_URL}/beacons/${encodeURIComponent(beaconUid)}`
  );
}

// =========================================
// BEACON TELEMETRY API FUNCTIONS
// =========================================

// Retrieve the latest telemetry record for one Beacon
export async function getLatestBeaconTelemetry(
  beaconUid: string
): Promise<BeaconTelemetry> {
  return fetchAPI<BeaconTelemetry>(
    `${API_BASE_URL}/telemetry/${encodeURIComponent(beaconUid)}`
  );
}

// Retrieve telemetry history for one Beacon
export async function getBeaconTelemetryHistory(
  beaconUid: string,
  limit = 20
): Promise<BeaconTelemetry[]> {
  const safeLimit = Math.min(
    Math.max(Math.floor(limit), 1),
    100
  );

  return fetchAPI<BeaconTelemetry[]>(
    `${API_BASE_URL}/telemetry/${encodeURIComponent(beaconUid)}/history?limit=${safeLimit}`
  );
}

// =========================================
// SATELLITE API FUNCTIONS
// =========================================

// Retrieve one Satellite's details
export async function getSatelliteByUid(
  satelliteUid: string
): Promise<Satellite> {
  return fetchAPI<Satellite>(
    `${API_BASE_URL}/satellites/${encodeURIComponent(satelliteUid)}`
  );
}
