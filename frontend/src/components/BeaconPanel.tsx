
/*
 * ============================================================
 * BEACON PANEL
 * ============================================================
 *
 * Purpose:
 * Displays and manages the Beacon list inside Mission Control.
 *
 * Main functionality:
 * - Displays Beacon information and connection status.
 * - Filters Beacons by Team and Satellite.
 * - Groups Beacons by Team and Satellite.
 * - Allows individual Team and Satellite groups to collapse.
 * - Highlights selected and hovered Beacons.
 * - Displays unseen incoming-message notifications.
 * - Supports filtering to Beacons with unseen messages.
 * - Allows all unseen messages to be marked as seen.
 * - Supports panel collapse and Beacon selection controls.
 *
 * Styling:
 * BeaconPanel.css
 *
 * ============================================================
 */

import { useEffect, useState } from 'react';

import {
  Box,
  Button,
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
  FormControlLabel,
  Switch,
  Badge,
} from '@mui/material';

import type { SelectChangeEvent } from '@mui/material/Select';

import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import SatelliteAltIcon from '@mui/icons-material/SatelliteAlt';
import GroupsIcon from '@mui/icons-material/Groups';
import RocketLaunchIcon from '@mui/icons-material/RocketLaunch';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';

import type { Beacon } from '../api/telemetry';

import './BeaconPanel.css';

// ============================================================
// CONSTANTS
// ============================================================

// Default filter values.
const ALL_FILTER = 'all';
const UNASSIGNED_FILTER = '__unassigned__';

// ============================================================
// PROPS
// ============================================================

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
  onClearSelection: () => void;

  hideOtherBeacons: boolean;
  onHideOtherBeaconsChange: (checked: boolean) => void;

  // Number of unseen incoming messages for each Beacon.
  unseenCountsByBeacon?: Record<string, number>;
  onMarkAllSeen: () => void;

  loading: boolean;
  error: string | null;
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

// Shorten UUIDs for more compact display.
function shortenId(uid: string) {
  return uid.slice(0, 8);
}

// ============================================================
// BEACON PANEL COMPONENT
// ============================================================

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
  onClearSelection,
  hideOtherBeacons,
  onHideOtherBeaconsChange,
  unseenCountsByBeacon = {},
  onMarkAllSeen,
  loading,
  error,
}: BeaconPanelProps) {
  // ==========================================================
  // STATE
  // ==========================================================

  // Main panel collapse state.
  const [collapsed, setCollapsed] = useState(false);

  // Show only Beacons that have unseen incoming messages.
  const [showOnlyUnseen, setShowOnlyUnseen] = useState(false);

  // Independent Team collapse states.
  const [collapsedTeams, setCollapsedTeams] = useState<
    Record<string, boolean>
  >({});

  // Independent Satellite collapse states.
  const [collapsedSatellites, setCollapsedSatellites] = useState<
    Record<string, boolean>
  >({});

  // ==========================================================
  // STYLING CONSTANTS
  // ==========================================================

  const accentYellow = '#F2CD58';
  const mutedText = '#A0A7B4';

  // ==========================================================
  // DERIVED DATA
  // ==========================================================

  const isBeaconSelected = selectedBeaconUid !== null;

  // Find the selected Beacon using ALL Beacons.
  const selectedBeacon = beacons.find(
    (beacon) => beacon.uid === selectedBeaconUid
  );

  // Total unseen incoming messages across every Beacon.
  const unseenMessageCount = Object.values(unseenCountsByBeacon).reduce(
    (total, count) => total + count,
    0
  );

  // Check whether there are any unseen incoming messages.
  const hasUnseenNotifications = unseenMessageCount > 0;

  // Apply the unseen-message filter after the existing Team/Satellite filters.
  const visibleBeacons = showOnlyUnseen
    ? filteredBeacons.filter(
        (beacon) => (unseenCountsByBeacon[beacon.uid] ?? 0) > 0
      )
    : filteredBeacons;

  // ==========================================================
  // EFFECTS
  // ==========================================================

  // Automatically expand the panel when entering studio mode.
  useEffect(() => {
    if (isBeaconSelected) {
      setCollapsed(false);
    }
  }, [isBeaconSelected]);

  // Automatically disable the unseen-only filter when no unseen
  // notifications remain. This prevents the Beacon list from
  // remaining filtered after all notifications have been seen.
  useEffect(() => {
    if (!hasUnseenNotifications) {
      setShowOnlyUnseen(false);
    }
  }, [hasUnseenNotifications]);

  // ==========================================================
  // FILTER DATA
  // ==========================================================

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

  // ==========================================================
  // BEACON GROUPING
  // ==========================================================

  // Group filtered Beacons by Team, then Satellite.
  const groupedBeacons = Object.values(
    visibleBeacons.reduce<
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

  // ==========================================================
  // GROUP INTERACTION HANDLERS
  // ==========================================================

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

  // ==========================================================
  // FILTER HANDLERS
  // ==========================================================

  // Handle Team filter changes.
  const handleTeamChange = (event: SelectChangeEvent<string>) => {
    onTeamFilterChange(event.target.value);
  };

  // Handle Satellite filter changes.
  const handleSatelliteChange = (event: SelectChangeEvent<string>) => {
    onSatelliteFilterChange(event.target.value);
  };

  // Handle the unseen notification filter.
  const handleUnseenFilterChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    setShowOnlyUnseen(!event.target.checked);
  };

  // ==========================================================
  // DROPDOWN STYLING
  // ==========================================================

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

  // ==========================================================
  // BEACON ROW RENDERING
  // ==========================================================

  // Render an individual Beacon.
  const renderBeacon = (beacon: Beacon) => {
    const isSelected = selectedBeaconUid === beacon.uid;
    const isHovered = hoveredBeaconUid === beacon.uid;

    // Get the number of unseen messages for this Beacon.
    const unseenCount = unseenCountsByBeacon[beacon.uid] ?? 0;
    const hasUnseenMessages = unseenCount > 0;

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

        {/* STATUS AND NOTIFICATION INDICATOR */}
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            flexShrink: 0,
          }}
        >
          {/* Numbered unseen incoming message indicator */}
          {hasUnseenMessages && (
            <Badge
              badgeContent={unseenCount}
              color="error"
              max={99}
              overlap="circular"
              anchorOrigin={{
                vertical: 'top',
                horizontal: 'right',
              }}
              sx={{
                '& .MuiBadge-badge': {
                  fontSize: 9,
                  fontWeight: 800,
                  minWidth: 16,
                  height: 16,
                  padding: '0 4px',
                  borderRadius: '10px',
                  border: '1px solid #171B22',
                  top: 0,
                  right: -5,
                  boxShadow: '0 0 5px rgba(244, 67, 54, 0.35)',
                },
              }}
            >
              <NotificationsActiveIcon
                titleAccess={`${unseenCount} unseen incoming ${
                  unseenCount === 1 ? 'message' : 'messages'
                }`}
                sx={{
                  color: accentYellow,
                  fontSize: 19,
                  filter: 'drop-shadow(0 0 4px rgba(242, 205, 88, 0.35))',
                }}
              />
            </Badge>
          )}

          {/* Existing Beacon status */}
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
        </Box>
      </ListItemButton>
    );
  };

  // ==========================================================
  // MAIN RENDER
  // ==========================================================

  return (
    <Paper
      elevation={8}
      className={`beacon-panel ${
        collapsed && !isBeaconSelected
          ? 'beacon-panel--collapsed'
          : ''
      }`}
    >
      {/* PANEL HEADER */}
      <Box className="beacon-panel__header">

        {/* Expanded heading and Beacon count */}
        <Box className="beacon-panel__expanded-heading">
          <Typography className="beacon-panel__title">
            BEACON CONTROL
          </Typography>

          <Typography
            className="beacon-panel__subtitle"
            sx={{ color: '#C5CBD5' }}
          >
            {visibleBeacons.length} of {beacons.length} Beacons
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
              {visibleBeacons.length} available
            </Typography>
          </Box>
        </Box>

        {/* Header controls */}
        {isBeaconSelected ? (
          <Box className="beacon-panel__header-controls">
            <FormControlLabel
              label="Hide other beacons"
              control={
                <Switch
                  checked={hideOtherBeacons}
                  onChange={(event) =>
                    onHideOtherBeaconsChange(event.target.checked)
                  }
                  size="small"
                  sx={{
                    width: 38,
                    height: 22,
                    padding: 0,
                    mr: 0.5,

                    '& .MuiSwitch-switchBase': {
                      padding: '3px',
                      color: '#A0A7B4',

                      '&.Mui-checked': {
                        transform: 'translateX(16px)',
                        color: '#111318',

                        '& + .MuiSwitch-track': {
                          backgroundColor: '#F2CD58',
                          opacity: 1,
                          border: '1px solid #F2CD58',
                        },
                      },
                    },

                    '& .MuiSwitch-thumb': {
                      width: 16,
                      height: 16,
                      boxShadow: 'none',
                    },

                    '& .MuiSwitch-track': {
                      borderRadius: 11,
                      backgroundColor: '#343B46',
                      border: '1px solid #596273',
                      opacity: 1,
                    },
                  }}
                />
              }
              sx={{
                m: 0,
                mr: 1.5,

                '& .MuiFormControlLabel-label': {
                  color: hideOtherBeacons ? '#FFFFFF' : '#D0D5DE',
                  fontSize: 12,
                  fontWeight: 600,
                  letterSpacing: '0.2px',
                  whiteSpace: 'normal',
                  transition: 'color 200ms ease',
                },
              }}
            />

            <Button
              onClick={onClearSelection}
              aria-label="Back to Map"
              className="beacon-panel__back"
              variant="outlined"
            >
              Back to Map
            </Button>
          </Box>
        ) : (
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
            sx={{
              '& .MuiSvgIcon-root': {
                transform: collapsed
                  ? 'rotate(0deg)'
                  : 'rotate(180deg)',
                transition: 'transform 300ms ease !important',
              },
            }}
          >
            <ChevronRightIcon />
          </IconButton>
        )}
      </Box>

      {/* EXPANDED PANEL CONTENT */}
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

        {/* BEACON DIRECTORY HEADING AND MESSAGE CONTROLS */}
        <Box className="beacon-panel__hierarchy-heading">

          <Typography className="beacon-panel__section-title">
            BEACON DIRECTORY
          </Typography>

          {/* Notification controls - only shown when unseen messages exist */}
          {hasUnseenNotifications && (
            <Box className="beacon-panel__directory-actions">

              {/* Mark all unseen messages as seen */}
              <button
                type="button"
                className="beacon-panel__mark-all-seen"
                onClick={onMarkAllSeen}
                title="Mark every unseen incoming message across all Beacons as seen"
              >
                MARK ALL SEEN
                <span>{unseenMessageCount}</span>
              </button>

              {/* Show all Beacons or only Beacons with unseen messages */}
              <label className="beacon-panel__see-all-toggle">
                <span>SEE ALL NOTIF</span>

                <input
                  type="checkbox"
                  checked={!showOnlyUnseen}
                  onChange={handleUnseenFilterChange}
                  aria-label="Show all Beacons"
                />

                <span className="beacon-panel__see-all-slider" />
              </label>

            </Box>
          )}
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
          ) : visibleBeacons.length === 0 ? (
            <Typography className="beacon-panel__empty">
              {showOnlyUnseen
                ? 'No Beacons have unseen incoming messages.'
                : 'No Beacons match these filters.'}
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
                  selectedBeacon?.team_uid === teamGroup.teamUid;

                return (
                  <Box key={teamKey}>

                    {/* TEAM HEADING */}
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
                          event.key === 'Enter' || event.key === ' '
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

                    {/* TEAM CONTENT */}
                    <Collapse
                      in={!isTeamCollapsed}
                      timeout={250}
                      unmountOnExit
                    >
                      {Object.entries(
                        teamGroup.satellites
                      ).map(([satelliteKey, satelliteGroup]) => {
                        const uniqueSatelliteKey =
                          `${teamKey}:${satelliteKey}`;

                        const isSatelliteCollapsed =
                          collapsedSatellites[
                            uniqueSatelliteKey
                          ] ?? false;

                        // Check membership in this exact group.
                        const satelliteHasSelectedBeacon =
                          satelliteGroup.beacons.some(
                            (beacon) =>
                              beacon.uid === selectedBeaconUid
                          );

                        return (
                          <Box key={uniqueSatelliteKey}>

                            {/* SATELLITE HEADING */}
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
                                  event.key === 'Enter' || event.key === ' '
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

                            {/* SATELLITE BEACONS */}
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
