
import { useState } from 'react';

import {
  Box,
  Paper,
  Typography,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  List,
  ListItemButton,
  IconButton,
  Chip,
  Divider,
  CircularProgress,
  Collapse,
} from '@mui/material';

import type { SelectChangeEvent } from '@mui/material/Select';

import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import SatelliteAltIcon from '@mui/icons-material/SatelliteAlt';
import GroupsIcon from '@mui/icons-material/Groups';
import RocketLaunchIcon from '@mui/icons-material/RocketLaunch';

import type { Beacon } from '../api/telemetry';

import './BeaconPanel.css';

const ALL_FILTER = 'all';
const UNASSIGNED_FILTER = '__unassigned__';

interface BeaconPanelProps {
  beacons: Beacon[];
  filteredBeacons: Beacon[];

  selectedBeaconUid: string | null;
  hoveredBeaconUid: string | null;

  teamFilter: string;
  satelliteFilter: string;

  onTeamFilterChange: (value: string) => void;
  onSatelliteFilterChange: (value: string) => void;

  onSelectBeacon: (uid: string) => void;
  onHoverBeacon: (uid: string | null) => void;

  loading: boolean;
  error: string | null;
}

function shortenId(uid: string) {
  return uid.slice(0, 8);
}

function BeaconPanel({
  beacons,
  filteredBeacons,
  selectedBeaconUid,
  hoveredBeaconUid,
  teamFilter,
  satelliteFilter,
  onTeamFilterChange,
  onSatelliteFilterChange,
  onSelectBeacon,
  onHoverBeacon,
  loading,
  error,
}: BeaconPanelProps) {
  // Main panel collapse state.
  const [collapsed, setCollapsed] = useState(false);

  // Independent Team collapse states.
  const [collapsedTeams, setCollapsedTeams] = useState<
    Record<string, boolean>
  >({});

  // Independent Satellite collapse states.
  const [collapsedSatellites, setCollapsedSatellites] = useState<
    Record<string, boolean>
  >({});

  const accentYellow = '#F2CD58';
  const mutedText = '#A0A7B4';

  // Find the selected Beacon using ALL Beacons,
  // rather than only the currently filtered Beacons.
  const selectedBeacon = beacons.find(
    (beacon) => beacon.uid === selectedBeaconUid
  );

  // Get unique Team IDs.
  const teamIds = [
    ...new Set(
      beacons
        .map((beacon) => beacon.team_uid)
        .filter((uid): uid is string => uid !== null)
    ),
  ];

  // Get unique Satellite IDs.
  const satelliteIds = [
    ...new Set(
      beacons
        .map((beacon) => beacon.satellite_uid)
        .filter((uid): uid is string => uid !== null)
    ),
  ];

  // Group filtered Beacons by Team, then Satellite.
  const groupedBeacons = Object.values(
    filteredBeacons.reduce<
      Record<
        string,
        {
          teamUid: string | null;
          satellites: Record<
            string,
            {
              satelliteUid: string | null;
              beacons: Beacon[];
            }
          >;
        }
      >
    >((groups, beacon) => {
      const teamKey = beacon.team_uid ?? UNASSIGNED_FILTER;

      if (!groups[teamKey]) {
        groups[teamKey] = {
          teamUid: beacon.team_uid,
          satellites: {},
        };
      }

      const satelliteKey =
        beacon.satellite_uid ?? UNASSIGNED_FILTER;

      if (!groups[teamKey].satellites[satelliteKey]) {
        groups[teamKey].satellites[satelliteKey] = {
          satelliteUid: beacon.satellite_uid,
          beacons: [],
        };
      }

      groups[teamKey].satellites[satelliteKey].beacons.push(beacon);

      return groups;
    }, {})
  );

  // Toggle Team visibility.
  const toggleTeam = (teamKey: string) => {
    setCollapsedTeams((previous) => ({
      ...previous,
      [teamKey]: !previous[teamKey],
    }));
  };

  // Toggle Satellite visibility.
  const toggleSatellite = (satelliteKey: string) => {
    setCollapsedSatellites((previous) => ({
      ...previous,
      [satelliteKey]: !previous[satelliteKey],
    }));
  };

  // Handle Team filter changes.
  const handleTeamChange = (event: SelectChangeEvent<string>) => {
    onTeamFilterChange(event.target.value);
  };

  // Handle Satellite filter changes.
  const handleSatelliteChange = (event: SelectChangeEvent<string>) => {
    onSatelliteFilterChange(event.target.value);
  };

  // Dropdown menu styling.
  const dropdownMenuProps = {
    slotProps: {
      paper: {
        sx: {
          backgroundColor: '#171B22',
          color: '#FFFFFF',
          border: '1px solid #343B46',
          mt: 0.5,
        },
      },
    },
  };

  // Render an individual Beacon.
  const renderBeacon = (beacon: Beacon) => {
    const isSelected = selectedBeaconUid === beacon.uid;
    const isHovered = hoveredBeaconUid === beacon.uid;

    return (
      <ListItemButton
        key={beacon.uid}
        selected={isSelected}
        onClick={() => onSelectBeacon(beacon.uid)}
        onMouseEnter={() => onHoverBeacon(beacon.uid)}
        onMouseLeave={() => onHoverBeacon(null)}
        className="beacon-panel__beacon-row"
        sx={{
          mx: 1,
          mb: 0.5,
          borderRadius: 1,

          borderLeft: isSelected
            ? `3px solid ${accentYellow}`
            : '3px solid transparent',

          backgroundColor: isSelected
            ? 'rgba(242, 205, 88, 0.12)'
            : 'transparent',

          '&.Mui-selected': {
            backgroundColor: 'rgba(242, 205, 88, 0.12)',
          },

          '&.Mui-selected:hover': {
            backgroundColor: 'rgba(242, 205, 88, 0.18)',
          },

          '&:hover': {
            backgroundColor: 'rgba(242, 205, 88, 0.08)',
          },

          ...(isHovered && {
            backgroundColor: 'rgba(242, 205, 88, 0.08)',
          }),
        }}
      >
        <SatelliteAltIcon
          sx={{
            color: accentYellow,
            mr: 1.5,
            fontSize: 22,
          }}
        />

        {/* Beacon name and ID */}
        <Box
          sx={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <Typography
            component="span"
            sx={{
              fontSize: 13,
              fontWeight: isSelected ? 700 : 500,
              color: '#FFFFFF',
              lineHeight: 1.5,
            }}
          >
            {beacon.alias || 'Unnamed Beacon'}
          </Typography>

          <Typography
            component="span"
            sx={{
              fontSize: 11,
              fontWeight: 400,
              color: '#B8C0CC',
              opacity: 1,
              lineHeight: 1.5,
            }}
          >
            Beacon ID: {shortenId(beacon.uid)}
          </Typography>
        </Box>

        {/* Beacon status */}
        <Chip
          label={beacon.status}
          size="small"
          sx={{
            height: 21,
            fontSize: 10,
            textTransform: 'capitalize',
            color:
              beacon.status === 'activated'
                ? '#8ED6A5'
                : '#E5A0A0',
            backgroundColor:
              beacon.status === 'activated'
                ? 'rgba(80, 180, 110, 0.12)'
                : 'rgba(220, 90, 90, 0.12)',
          }}
        />
      </ListItemButton>
    );
  };

  return (
    <Paper
      elevation={8}
      className={`beacon-panel ${
        collapsed ? 'beacon-panel--collapsed' : ''
      }`}
    >
      {/* =====================================
          PANEL HEADER
      ===================================== */}

      <Box className="beacon-panel__header">

        {/* Expanded heading */}
        <Box className="beacon-panel__expanded-heading">
          <Typography className="beacon-panel__title">
            BEACON CONTROL
          </Typography>

          <Typography className="beacon-panel__subtitle">
            {filteredBeacons.length} of {beacons.length} Beacons
          </Typography>
        </Box>

        {/* Collapsed heading */}
        <Box className="beacon-panel__collapsed-heading">
          <SatelliteAltIcon className="beacon-panel__collapsed-icon" />

          <Box className="beacon-panel__collapsed-text">
            <Typography className="beacon-panel__collapsed-title">
              BEACONS
            </Typography>

            <Typography className="beacon-panel__collapsed-count">
              {filteredBeacons.length} available
            </Typography>
          </Box>
        </Box>

        {/* Expand / collapse main panel */}
        <IconButton
          onClick={() => {
            onHoverBeacon(null);
            setCollapsed((previous) => !previous);
          }}
          aria-label={
            collapsed
              ? 'Expand Beacon panel'
              : 'Collapse Beacon panel'
          }
          aria-expanded={!collapsed}
          className="beacon-panel__toggle"
        >
          <ChevronRightIcon
            sx={{
              transform: collapsed
                ? 'rotate(0deg)'
                : 'rotate(180deg)',
              transition:
                'transform 450ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
        </IconButton>
      </Box>

      {/* =====================================
          EXPANDED PANEL CONTENT
      ===================================== */}

      <Box className="beacon-panel__content">

        <Divider className="beacon-panel__divider" />

        {/* FILTERS */}
        <Box className="beacon-panel__filters">

          {/* Team filter */}
          <FormControl fullWidth size="small">
            <InputLabel
              sx={{
                color: mutedText,
                '&.Mui-focused': {
                  color: accentYellow,
                },
              }}
            >
              Team
            </InputLabel>

            <Select
              value={teamFilter}
              label="Team"
              onChange={handleTeamChange}
              MenuProps={dropdownMenuProps}
              sx={{
                color: '#FFFFFF',

                '.MuiOutlinedInput-notchedOutline': {
                  borderColor: '#46505E',
                },

                '&:hover .MuiOutlinedInput-notchedOutline': {
                  borderColor: accentYellow,
                },

                '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                  borderColor: accentYellow,
                },

                '.MuiSvgIcon-root': {
                  color: accentYellow,
                },
              }}
            >
              <MenuItem value={ALL_FILTER}>
                All Teams
              </MenuItem>

              <MenuItem value={UNASSIGNED_FILTER}>
                Unassigned
              </MenuItem>

              {teamIds.map((uid) => (
                <MenuItem key={uid} value={uid}>
                  Team {shortenId(uid)}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          {/* Satellite filter */}
          <FormControl fullWidth size="small">
            <InputLabel
              sx={{
                color: mutedText,
                '&.Mui-focused': {
                  color: accentYellow,
                },
              }}
            >
              Satellite
            </InputLabel>

            <Select
              value={satelliteFilter}
              label="Satellite"
              onChange={handleSatelliteChange}
              MenuProps={dropdownMenuProps}
              sx={{
                color: '#FFFFFF',

                '.MuiOutlinedInput-notchedOutline': {
                  borderColor: '#46505E',
                },

                '&:hover .MuiOutlinedInput-notchedOutline': {
                  borderColor: accentYellow,
                },

                '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                  borderColor: accentYellow,
                },

                '.MuiSvgIcon-root': {
                  color: accentYellow,
                },
              }}
            >
              <MenuItem value={ALL_FILTER}>
                All Satellites
              </MenuItem>

              <MenuItem value={UNASSIGNED_FILTER}>
                Unassigned
              </MenuItem>

              {satelliteIds.map((uid) => (
                <MenuItem key={uid} value={uid}>
                  Satellite {shortenId(uid)}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>

        <Divider className="beacon-panel__divider" />

        {/* ASSET HIERARCHY HEADING */}
        <Box className="beacon-panel__hierarchy-heading">
          <Typography className="beacon-panel__section-title">
            ASSET HIERARCHY
          </Typography>
        </Box>

        {/* SCROLLABLE HIERARCHY */}
        <Box className="beacon-panel__list-container">

          {loading ? (
            <Box className="beacon-panel__message">
              <CircularProgress
                size={24}
                sx={{ color: accentYellow }}
              />
            </Box>
          ) : error ? (
            <Typography className="beacon-panel__error">
              {error}
            </Typography>
          ) : filteredBeacons.length === 0 ? (
            <Typography className="beacon-panel__empty">
              No Beacons match these filters.
            </Typography>
          ) : (
            <List dense disablePadding>

              {groupedBeacons.map((teamGroup) => {
                const teamKey =
                  teamGroup.teamUid ?? UNASSIGNED_FILTER;

                const isTeamCollapsed =
                  collapsedTeams[teamKey] ?? false;

                const teamBeaconCount = Object.values(
                  teamGroup.satellites
                ).reduce(
                  (total, group) =>
                    total + group.beacons.length,
                  0
                );

                // Does this Team contain the selected Beacon?
                const teamHasSelectedBeacon =
                  selectedBeacon !== undefined &&
                  selectedBeacon.team_uid === teamGroup.teamUid;

                return (
                  <Box key={teamKey}>

                    {/* =================================
                        TEAM HEADING
                    ================================= */}

                    <Box
                      className={`beacon-panel__team-heading ${
                        teamHasSelectedBeacon
                          ? 'beacon-panel__heading--selected'
                          : ''
                      }`}
                      onClick={() => toggleTeam(teamKey)}
                      role="button"
                      tabIndex={0}
                      aria-expanded={!isTeamCollapsed}
                      aria-label={`${
                        teamGroup.teamUid
                          ? `Team ${shortenId(teamGroup.teamUid)}`
                          : 'Unassigned Team'
                      }${
                        teamHasSelectedBeacon
                          ? ', contains selected Beacon'
                          : ''
                      }`}
                      onKeyDown={(event) => {
                        if (
                          event.key === 'Enter' ||
                          event.key === ' '
                        ) {
                          event.preventDefault();
                          toggleTeam(teamKey);
                        }
                      }}
                      sx={{ cursor: 'pointer' }}
                    >
                      <GroupsIcon className="beacon-panel__team-icon" />

                      <Typography className="beacon-panel__team-name">
                        {teamGroup.teamUid
                          ? `TEAM ${shortenId(teamGroup.teamUid)}`
                          : 'UNASSIGNED TEAM'}
                      </Typography>

                      <Box sx={{ flex: 1 }} />

                      {teamHasSelectedBeacon && (
                        <Box
                          className="beacon-panel__selection-indicator"
                          title="Contains selected Beacon"
                        />
                      )}

                      <Typography className="beacon-panel__group-count">
                        {teamBeaconCount}
                      </Typography>

                      <ExpandMoreIcon
                        sx={{
                          color: mutedText,
                          ml: 0.5,

                          transform: isTeamCollapsed
                            ? 'rotate(-90deg)'
                            : 'rotate(0deg)',

                          transition: 'transform 250ms ease',
                        }}
                      />
                    </Box>

                    {/* =================================
                        TEAM CONTENT
                    ================================= */}

                    <Collapse
                      in={!isTeamCollapsed}
                      timeout={250}
                      unmountOnExit
                    >
                      {Object.entries(
                        teamGroup.satellites
                      ).map(([satelliteKey, satelliteGroup]) => {

                        // Combine Team and Satellite keys.
                        // This ensures independent Satellite states.
                        const uniqueSatelliteKey =
                          `${teamKey}:${satelliteKey}`;

                        const isSatelliteCollapsed =
                          collapsedSatellites[
                            uniqueSatelliteKey
                          ] ?? false;

                        // Does this Satellite contain the selected Beacon?
                        const satelliteHasSelectedBeacon =
                          selectedBeacon !== undefined &&
                          selectedBeacon.satellite_uid ===
                            satelliteGroup.satelliteUid;

                        return (
                          <Box key={uniqueSatelliteKey}>

                            {/* =========================
                                SATELLITE HEADING
                            ========================= */}

                            <Box
                              className={`beacon-panel__satellite-heading ${
                                satelliteHasSelectedBeacon
                                  ? 'beacon-panel__heading--selected'
                                  : ''
                              }`}
                              onClick={() =>
                                toggleSatellite(uniqueSatelliteKey)
                              }
                              role="button"
                              tabIndex={0}
                              aria-expanded={!isSatelliteCollapsed}
                              aria-label={`${
                                satelliteGroup.satelliteUid
                                  ? `Satellite ${shortenId(
                                      satelliteGroup.satelliteUid
                                    )}`
                                  : 'Unassigned Satellite'
                              }${
                                satelliteHasSelectedBeacon
                                  ? ', contains selected Beacon'
                                  : ''
                              }`}
                              onKeyDown={(event) => {
                                if (
                                  event.key === 'Enter' ||
                                  event.key === ' '
                                ) {
                                  event.preventDefault();

                                  toggleSatellite(
                                    uniqueSatelliteKey
                                  );
                                }
                              }}
                              sx={{ cursor: 'pointer' }}
                            >
                              <RocketLaunchIcon className="beacon-panel__satellite-icon" />

                              <Typography className="beacon-panel__satellite-name">
                                {satelliteGroup.satelliteUid
                                  ? `SATELLITE ${shortenId(
                                      satelliteGroup.satelliteUid
                                    )}`
                                  : 'UNASSIGNED SATELLITE'}
                              </Typography>

                              <Box sx={{ flex: 1 }} />

                              {satelliteHasSelectedBeacon && (
                                <Box
                                  className="beacon-panel__selection-indicator"
                                  title="Contains selected Beacon"
                                />
                              )}

                              <Typography className="beacon-panel__group-count">
                                {satelliteGroup.beacons.length}
                              </Typography>

                              <ExpandMoreIcon
                                sx={{
                                  color: mutedText,
                                  ml: 0.5,

                                  transform: isSatelliteCollapsed
                                    ? 'rotate(-90deg)'
                                    : 'rotate(0deg)',

                                  transition: 'transform 250ms ease',
                                }}
                              />
                            </Box>

                            {/* =========================
                                SATELLITE BEACONS
                            ========================= */}

                            <Collapse
                              in={!isSatelliteCollapsed}
                              timeout={250}
                              unmountOnExit
                            >
                              <Box sx={{ pl: 2 }}>
                                {satelliteGroup.beacons.map(
                                  renderBeacon
                                )}
                              </Box>
                            </Collapse>

                          </Box>
                        );
                      })}
                    </Collapse>

                  </Box>
                );
              })}

            </List>
          )}
        </Box>
      </Box>
    </Paper>
  );
}

export default BeaconPanel;
