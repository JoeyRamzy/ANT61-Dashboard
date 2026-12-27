
import {
  AppBar,
  Toolbar,
  Box,
  Typography,
  BottomNavigation,
  BottomNavigationAction,
} from '@mui/material';

import { useLocation, useNavigate } from 'react-router-dom';

// Icons
import DashboardIcon from '@mui/icons-material/Dashboard';
import SettingsIcon from '@mui/icons-material/Settings';

function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();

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

  return (
    <AppBar
      position="sticky"
      elevation={0}
      sx={{
        bgcolor: 'rgb(25, 25, 25)',
        borderBottom: '1px solid rgb(45, 45, 45)',
        color: '#fff',

        // High contrast
        'html[data-dashboard-high-contrast="true"] &': {
          bgcolor: '#111318',
          borderBottom: '2px solid #8993a0',
        },
      }}
    >
      <Toolbar
        disableGutters
        sx={{
          minHeight: 'calc(72px * var(--dashboard-interface-scale, 1)) !important',
          px: {
            xs: 'calc(16px * var(--dashboard-interface-scale, 1))',
            md: 'calc(32px * var(--dashboard-interface-scale, 1))',
          },
          display: 'flex',
          justifyContent: 'space-between',
        }}
      >
        {/* LEFT: BRANDING */}
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
          <Typography
            variant="h6"
            sx={{
              fontWeight: 800,
              letterSpacing: '1px',
              color: '#fff',
              fontSize: 'calc(1.15rem * var(--dashboard-text-scale, 1))',
              userSelect: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            ANT61
            <Box
              component="span"
              sx={{
                color: 'rgb(242, 205, 88)',
                mx: 1,
              }}
            >
              -
            </Box>
            DASHBOARD
          </Typography>
        </Box>

        {/* RIGHT: NAVIGATION TABS */}
        <BottomNavigation
          showLabels
          value={location.pathname}
          onChange={(_, newValue) => navigate(newValue)}
          sx={{
            bgcolor: 'transparent',
            height: 'calc(72px * var(--dashboard-interface-scale, 1))',
            gap: 0,

            '& .MuiBottomNavigationAction-root': {
              color: '#bdbdbd',
              minWidth: 'calc(110px * var(--dashboard-interface-scale, 1))',
              maxWidth: 'calc(140px * var(--dashboard-interface-scale, 1))',
              px: 2,
              position: 'relative',
              bgcolor: 'transparent',

              transition: 'all 0.25s ease',

              '&:hover': {
                backgroundColor: 'rgb(32, 32, 32)',
                color: 'rgb(242, 205, 88)',
              },

              '& .MuiBottomNavigationAction-label': {
                fontSize: 'calc(0.75rem * var(--dashboard-text-scale, 1))',
                transition: 'color 0.2s ease',
              },

              // Inactive icon
              '& .MuiSvgIcon-root': {
                fontSize: 'calc(1.25rem * var(--dashboard-interface-scale, 1))',
                transition: 'all 0.25s ease',
              },

              // Active tab underline
              '&::after': {
                content: '""',
                position: 'absolute',
                bottom: 0,
                left: '15%',
                width: '70%',
                height: '3px',
                bgcolor: 'rgb(242, 205, 88)',
                transform: 'scaleX(0)',
                transformOrigin: 'center',
                transition: 'transform 0.25s ease',
              },
            },

            // Selected tab
            '& .MuiBottomNavigationAction-root.Mui-selected': {
              bgcolor: 'rgb(32, 32, 32)',
              color: '#fff',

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

            // High contrast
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

            // Colour-blind-friendly active indicator
            'html[data-dashboard-colour-blind-friendly="true"] &': {
              '& .MuiBottomNavigationAction-root.Mui-selected::after': {
                height: '4px',
                borderRadius: '2px',
              },
            },

            // Keyboard accessibility
            '& .MuiBottomNavigationAction-root:focus-visible': {
              outline: '2px solid #f2cd58',
              outlineOffset: '-3px',
              zIndex: 1,
            },

            // Reduced animation support
            'html[data-dashboard-reduce-animations="true"] &': {
              '& .MuiBottomNavigationAction-root, & .MuiBottomNavigationAction-root::after, & .MuiBottomNavigationAction-root .MuiSvgIcon-root, & .MuiBottomNavigationAction-root .MuiBottomNavigationAction-label': {
                transition: 'none !important',
              },
            },

            // System reduced motion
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
