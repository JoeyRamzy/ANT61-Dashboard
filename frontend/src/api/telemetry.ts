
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
// MESSAGE
// =========================================

export type MessageDirection = 'upstream' | 'downstream';

export type MessageCurrentNode =
  | 'ant61_cloud'
  | 'beacon'
  | 'mission_control'
  | 'obc'
  | 'relay_constellation'
  | 'relay_ground_station';

export interface Message {
  uid: string;
  created_at: string;
  updated_at: string;
  beacon_uid: string;

  // Message identification
  custom_id: string | number | null;

  // Direction and payload
  direction: MessageDirection;
  payload_crc: string | number | null;
  payload_length: number;
  payload_string: string | null;
  payload_bytes: string | null;

  // Data integrity
  whole_crc_validated: boolean;

  // Message information
  duplicate_amount: number;
  killed: boolean;

  // Current delivery position
  current_node: MessageCurrentNode;

  // Delivery progress
  mission_control_progress: number;
  ant61_cloud_progress: number;
  relay_ground_station_progress: number;
  relay_constellation_progress: number;
  beacon_node_progress: number;
  obc_progress: number;
}

// =========================================
// MESSAGE EVENT HISTORY
// =========================================

export interface MessageEvent {
  message_uuid: string;
  happened_at: string;
  event_type: string;
  description: string | null;
  error_code: number | null;
  icd_payload: string | null;
  iridium_message_uuid: string | null;
  type_id: number;
}

// =========================================
// OBC RESET TASK
// =========================================

export interface OBCResetRequest {
  beaconUid: string;
}

export interface OBCResetResponse {
  taskUid: string;
  operationId: string;
}

// =========================================
// TASK RESULT
// =========================================

// A downstream response received after a task is processed.
export interface TaskResult {
  uid: string;
  created_at: string;
  operation_ID: string | number;
  payload_length: number;
  payload_crc: string | number | null;
  payload: string | null;
  error_description: string | null;
  task_type: number;
}

// =========================================
// API RESPONSE TYPES
// =========================================

interface APIResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

// =========================================
// API RESPONSE HANDLER
// =========================================

async function fetchAPI<T>(
  url: string,
  options?: RequestInit
): Promise<T> {
  const response = await fetch(url, options);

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

// =========================================
// MESSAGE API FUNCTIONS
// =========================================

// Retrieve all messages belonging to one Beacon
export async function getMessagesByBeacon(
  beaconUid: string
): Promise<Message[]> {
  const response = await fetchAPI<APIResponse<Message[]>>(
    `${API_BASE_URL}/messages/beacon/${encodeURIComponent(beaconUid)}`
  );

  return response.data;
}

// =========================================
// MESSAGE EVENT HISTORY API FUNCTIONS
// =========================================

// Retrieve the event history for one Message
export async function getMessageEventHistory(
  messageUid: string
): Promise<MessageEvent[]> {
  const response = await fetchAPI<APIResponse<MessageEvent[]>>(
    `${API_BASE_URL}/message-status/${encodeURIComponent(messageUid)}`
  );

  return response.data;
}

// =========================================
// SEND UPSTREAM MESSAGE
// =========================================

export interface SendMessageRequest {
  beaconUid: string;
  payloadString: string;
  customId?: string;
}

export interface SendMessageResponse {
  uid: string;
}

// Send a new upstream message to a Beacon
export async function sendMessage(
  message: SendMessageRequest
): Promise<SendMessageResponse> {
  const response = await fetchAPI<APIResponse<SendMessageResponse>>(
    `${API_BASE_URL}/messages`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(message),
    }
  );

  return response.data;
}

// =========================================
// SEND UPSTREAM OBC RESET TASK
// =========================================

// Submit an OBC Reset task to a Beacon.
// This confirms task submission, not task completion.
export async function sendOBCReset(
  request: OBCResetRequest
): Promise<OBCResetResponse> {
  const response = await fetchAPI<APIResponse<OBCResetResponse>>(
    `${API_BASE_URL}/tasks/obc-reset`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
    }
  );

  return response.data;
}
