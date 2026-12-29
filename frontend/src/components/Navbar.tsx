
/*
 * Navigation Bar
 *
 * Displays the ANT61 Mission Control branding and primary navigation.
 * Allows users to switch between the Dashboard and Settings pages.
 *
 * Uses Material UI for the navigation layout and React Router for
 * client-side navigation without reloading the application.
 */

import {
  AppBar,
  Toolbar,
  Box,
  Typography,
  BottomNavigation,
  BottomNavigationAction,
  ButtonBase,
} from '@mui/material';

import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';

// Navigation icons
import DashboardIcon from '@mui/icons-material/Dashboard';
import SettingsIcon from '@mui/icons-material/Settings';

// =========================================
// NAVIGATION ITEMS
// Defines the available application pages.
// =========================================

const navItems = [
  {
    label: 'Dashboard',
    path: '/',
    icon: <DashboardIcon />,
  },
  {
    label: 'Settings',
    path: '/settings',
    icon: <SettingsIcon />,
  },
];

// =========================================
// NAVBAR COMPONENT
// Renders the application header and page
// navigation controls.
// =========================================

function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();

  // Navigate to the selected page without a full page reload.
  const handleNavigationChange = (_: React.SyntheticEvent, newValue: string) => {
    navigate(newValue);
  };

  return (
    <AppBar
      position="sticky"
      elevation={0}
      sx={{
        bgcolor: 'var(--dashboard-panel, #191d24)',
        borderBottom: '1px solid var(--dashboard-border, #303741)',
        color: 'var(--dashboard-text, #f1f3f5)',

        // High contrast appearance.
        'html[data-dashboard-high-contrast="true"] &': {
          bgcolor: 'var(--dashboard-bg, #111318)',
          borderBottom: '2px solid var(--dashboard-border, #8993a0)',
        },
      }}
    >
      <Toolbar
        disableGutters
        sx={{
          minHeight: 'calc(72px * var(--dashboard-interface-scale, 1)) !important',
          px: {
            xs: 'calc(12px * var(--dashboard-interface-scale, 1))',
            md: 'calc(32px * var(--dashboard-interface-scale, 1))',
          },
          display: 'flex',
          justifyContent: 'space-between',
          gap: 1,
        }}
      >
        {/* =========================================
            BRANDING
            Links back to the main Dashboard page.
        ========================================= */}

        <ButtonBase
          component={RouterLink}
          to="/"
          aria-label="ANT61 Dashboard home"
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-start',
            borderRadius: '4px',
            flexShrink: 0,

            '&:focus-visible': {
              outline: '2px solid var(--dashboard-focus-color, #f2cd58)',
              outlineOffset: '4px',
            },
          }}
        >
          <Typography
            variant="h6"
            sx={{
              fontWeight: 800,
              letterSpacing: '1px',
              color: 'var(--dashboard-text, #f1f3f5)',
              fontSize: 'calc(1.15rem * var(--dashboard-text-scale, 1))',
              userSelect: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            ANT61

            <Box
              component="span"
              sx={{
                color: 'var(--dashboard-accent, #f2cd58)',
                mx: 1,
              }}
            >
              -
            </Box>

            DASHBOARD
          </Typography>
        </ButtonBase>

        {/* =========================================
            PAGE NAVIGATION
            Highlights the currently active route.
        ========================================= */}

        <BottomNavigation
          component="nav"
          aria-label="Main navigation"
          showLabels
          value={location.pathname}
          onChange={handleNavigationChange}
          sx={{
            bgcolor: 'transparent',
            height: 'calc(72px * var(--dashboard-interface-scale, 1))',
            gap: 0,

            '& .MuiBottomNavigationAction-root': {
              color: 'var(--dashboard-muted, #9ba3ad)',
              minWidth: {
                xs: '64px',
                sm: '110px',
              },
              maxWidth: {
                xs: '100px',
                sm: '140px',
              },
              px: {
                xs: 1,
                sm: 2,
              },
              position: 'relative',
              bgcolor: 'transparent',
              transition: 'background-color 0.25s ease, color 0.25s ease',

              // Hover appearance.
              '&:hover': {
                bgcolor: 'var(--dashboard-panel-light, #202630)',
                color: 'var(--dashboard-accent, #f2cd58)',
              },

              // Navigation label.
              '& .MuiBottomNavigationAction-label': {
                fontSize: 'calc(0.75rem * var(--dashboard-text-scale, 1))',
                transition: 'color 0.2s ease',
                whiteSpace: 'nowrap',
              },

              // Navigation icon.
              '& .MuiSvgIcon-root': {
                fontSize: 'calc(1.25rem * var(--dashboard-interface-scale, 1))',
                transition: 'font-size 0.25s ease',
              },

              // Active page underline.
              '&::after': {
                content: '""',
                position: 'absolute',
                bottom: 0,
                left: '15%',
                width: '70%',
                height: '3px',
                bgcolor: 'var(--dashboard-accent, #f2cd58)',
                transform: 'scaleX(0)',
                transformOrigin: 'center',
                transition: 'transform 0.25s ease',
              },
            },

            // Selected navigation item.
            '& .MuiBottomNavigationAction-root.Mui-selected': {
              bgcolor: 'var(--dashboard-panel-light, #202630)',
              color: 'var(--dashboard-text, #f1f3f5)',

              '& .MuiBottomNavigationAction-label': {
                fontSize: 'calc(0.95rem * var(--dashboard-text-scale, 1))',
                fontWeight: 700,
              },

              '& .MuiSvgIcon-root': {
                fontSize: 'calc(1.5rem * var(--dashboard-interface-scale, 1))',
              },

              '&::after': {
                transform: 'scaleX(1)',
              },
            },

            // High contrast appearance.
            'html[data-dashboard-high-contrast="true"] &': {
              '& .MuiBottomNavigationAction-root': {
                color: '#d0d5dc',
              },

              '& .MuiBottomNavigationAction-root.Mui-selected': {
                color: '#ffffff',
                bgcolor: '#303741',

                '&::after': {
                  bgcolor: '#ffffff',
                  height: '4px',
                },
              },
            },

            // Colour-blind-friendly active indicator.
            'html[data-dashboard-colour-blind-friendly="true"] &': {
              '& .MuiBottomNavigationAction-root.Mui-selected::after': {
                height: '4px',
                borderRadius: '2px',
              },
            },

            // Keyboard accessibility.
            '& .MuiBottomNavigationAction-root:focus-visible': {
              outline: '2px solid var(--dashboard-focus-color, #f2cd58)',
              outlineOffset: '-3px',
              zIndex: 1,
            },

            // User-configured reduced animations.
            'html[data-dashboard-reduce-animations="true"] &': {
              '& .MuiBottomNavigationAction-root, & .MuiBottomNavigationAction-root::after, & .MuiBottomNavigationAction-root .MuiSvgIcon-root, & .MuiBottomNavigationAction-root .MuiBottomNavigationAction-label': {
                transition: 'none !important',
              },
            },

            // Operating-system reduced motion preference.
            '@media (prefers-reduced-motion: reduce)': {
              '& .MuiBottomNavigationAction-root, & .MuiBottomNavigationAction-root::after, & .MuiBottomNavigationAction-root .MuiSvgIcon-root, & .MuiBottomNavigationAction-root .MuiBottomNavigationAction-label': {
                transition: 'none !important',
              },
            },
          }}
        >
          {navItems.map((item) => (
            <BottomNavigationAction
              key={item.path}
              label={item.label}
              value={item.path}
              icon={item.icon}
            />
          ))}
        </BottomNavigation>
      </Toolbar>
    </AppBar>
  );
}

export default Navbar;
