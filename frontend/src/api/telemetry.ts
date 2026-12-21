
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
}

// Retrieve the latest locations for all Beacons
export async function getBeaconLocations(): Promise<Beacon[]> {
  const response = await fetch(
    'http://localhost:3001/api/telemetry/locations'
  );

  if (!response.ok) {
    throw new Error('Failed to retrieve Beacon locations.');
  }

  return response.json();
}
