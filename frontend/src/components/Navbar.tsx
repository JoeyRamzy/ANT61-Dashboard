
import { AppBar, Toolbar, Box, Typography, BottomNavigation, BottomNavigationAction } from '@mui/material';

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
      }}
    >
      <Toolbar
        disableGutters
        sx={{
          minHeight: '72px',
          px: { xs: 2, md: 4 },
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
              fontSize: '1.15rem',
              userSelect: 'none',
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
            height: '72px',
            gap: 0,

            '& .MuiBottomNavigationAction-root': {
              color: '#bdbdbd',
              minWidth: '110px',
              maxWidth: '140px',
              px: 2,
              position: 'relative',
              bgcolor: 'transparent',
              transition: 'all 0.25s ease',

              "&:hover": {
                    backgroundColor: "rgb(32, 32, 32)",
                    color: "rgb(242, 205, 88)",
                },

                "& .MuiBottomNavigationAction-label": {
                    transition: "color 0.2s ease",
                },

              // Inactive icon
              '& .MuiSvgIcon-root': {
                fontSize: '1.25rem',
                transition: 'all 0.25s ease',
              },

              // Underline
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
                fontSize: '0.95rem',
                fontWeight: 700,
              },

              '& .MuiSvgIcon-root': {
                fontSize: '1.5rem',
              },

              '&::after': {
                transform: 'scaleX(1)',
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
