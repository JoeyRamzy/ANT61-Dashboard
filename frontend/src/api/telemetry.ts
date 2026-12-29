
/**
 * ANT61 Mission Control — Telemetry API
 *
 * Defines dashboard API data types and provides functions for retrieving
 * Beacon, Satellite, telemetry, message and task information.
 */

const API_BASE_URL = 'http://localhost:3001/api';

export interface BeaconLocation {
  uid: string;
  beacon_uid: string;
  created_at: string;
  location_latitude: number;
  location_longitude: number;
  location_altitude: number | null;
  location_timestamp: string;
}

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

export interface BeaconTelemetry {
  uid: string;
  created_at: string;
  updated_at: string;
  beacon_uid: string;

  battery_charging: boolean;
  battery_remaining: number | null;

  firmware_version: string | null;

  imu_acc_precision: number | null;
  imu_acc_x: number | null;
  imu_acc_y: number | null;
  imu_acc_z: number | null;

  imu_rot_precision: number | null;
  imu_rot_x: number | null;
  imu_rot_y: number | null;
  imu_rot_z: number | null;

  latency: number | null;

  location_altitude: number | null;
  location_latitude: number | null;
  location_longitude: number | null;
  location_precision: number | null;
  location_timestamp: string;

  orientation_precision: number | null;
  orientation_x: number | null;
  orientation_y: number | null;

  signal_quality: number | null;
  temperature: number | null;

  crc_verified: boolean;
}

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

  custom_id: string | number | null;

  direction: MessageDirection;
  payload_crc: string | number | null;
  payload_length: number;
  payload_string: string | null;
  payload_bytes: string | null;

  whole_crc_validated: boolean;

  duplicate_amount: number;
  killed: boolean;

  current_node: MessageCurrentNode;

  mission_control_progress: number;
  ant61_cloud_progress: number;
  relay_ground_station_progress: number;
  relay_constellation_progress: number;
  beacon_node_progress: number;
  obc_progress: number;
}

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

export interface OBCResetRequest {
  beaconUid: string;
}

export interface OBCResetResponse {
  taskUid: string;
  operationId: string;
}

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

interface APIResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

// Handles HTTP requests and reports unsuccessful responses.
async function fetchAPI<T>(
  url: string,
  options?: RequestInit
): Promise<T> {
  const response = await fetch(url, options);

  if (!response.ok) {
    let message = `API request failed (${response.status}).`;

    try {
      const errorData: unknown = await response.json();

      if (
        typeof errorData === 'object' &&
        errorData !== null &&
        'message' in errorData &&
        typeof errorData.message === 'string'
      ) {
        message = errorData.message;
      }
    } catch {
      message = `API request failed (${response.status}).`;
    }

    throw new Error(message);
  }

  return (await response.json()) as T;
}

// Retrieves data from an API response wrapped in a success and data object.
async function fetchAPIData<T>(
  url: string,
  options?: RequestInit
): Promise<T> {
  const response = await fetchAPI<APIResponse<T>>(url, options);

  if (!response.success) {
    throw new Error(
      response.message || 'The API reported that the request failed.'
    );
  }

  if (response.data === undefined || response.data === null) {
    throw new Error('The API response did not contain any data.');
  }

  return response.data;
}

// Retrieves all Beacon locations.
export async function getBeaconLocations(): Promise<Beacon[]> {
  return fetchAPI<Beacon[]>(
    `${API_BASE_URL}/telemetry/locations`
  );
}

// Retrieves one Beacon's complete details.
export async function getBeaconByUid(
  beaconUid: string
): Promise<Beacon> {
  return fetchAPI<Beacon>(
    `${API_BASE_URL}/beacons/${encodeURIComponent(beaconUid)}`
  );
}

// Retrieves the latest telemetry record for one Beacon.
export async function getLatestBeaconTelemetry(
  beaconUid: string
): Promise<BeaconTelemetry> {
  return fetchAPI<BeaconTelemetry>(
    `${API_BASE_URL}/telemetry/${encodeURIComponent(beaconUid)}`
  );
}

// Retrieves telemetry history for one Beacon.
export async function getBeaconTelemetryHistory(
  beaconUid: string,
  limit = 20
): Promise<BeaconTelemetry[]> {
  const requestedLimit = Number.isFinite(limit)
    ? Math.floor(limit)
    : 20;

  const safeLimit = Math.min(
    Math.max(requestedLimit, 1),
    100
  );

  return fetchAPI<BeaconTelemetry[]>(
    `${API_BASE_URL}/telemetry/${encodeURIComponent(beaconUid)}/history?limit=${safeLimit}`
  );
}

// Retrieves one Satellite's details.
export async function getSatelliteByUid(
  satelliteUid: string
): Promise<Satellite> {
  return fetchAPI<Satellite>(
    `${API_BASE_URL}/satellites/${encodeURIComponent(satelliteUid)}`
  );
}

// Retrieves all messages belonging to one Beacon.
export async function getMessagesByBeacon(
  beaconUid: string
): Promise<Message[]> {
  return fetchAPIData<Message[]>(
    `${API_BASE_URL}/messages/beacon/${encodeURIComponent(beaconUid)}`
  );
}

// Retrieves the event history for one Message.
export async function getMessageEventHistory(
  messageUid: string
): Promise<MessageEvent[]> {
  return fetchAPIData<MessageEvent[]>(
    `${API_BASE_URL}/message-status/${encodeURIComponent(messageUid)}`
  );
}

export interface SendMessageRequest {
  beaconUid: string;
  payloadString: string;
  customId?: string;
}

export interface SendMessageResponse {
  uid: string;
}

// Sends a new upstream message to a Beacon.
export async function sendMessage(
  message: SendMessageRequest
): Promise<SendMessageResponse> {
  return fetchAPIData<SendMessageResponse>(
    `${API_BASE_URL}/messages`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(message),
    }
  );
}

// Submits an OBC Reset task without implying that the reset has completed.
export async function sendOBCReset(
  request: OBCResetRequest
): Promise<OBCResetResponse> {
  return fetchAPIData<OBCResetResponse>(
    `${API_BASE_URL}/tasks/obc-reset`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
    }
  );
}
