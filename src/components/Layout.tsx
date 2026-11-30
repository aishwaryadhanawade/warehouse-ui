import MenuIcon from '@mui/icons-material/Menu';
import {
  AppBar, Box, Button, Chip, Container, Drawer, IconButton, List, ListItemButton, ListItemText,
  Toolbar, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export default function Layout() {
  const { user, hasRole, logout } = useAuth();
  const navigate = useNavigate();
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down('md'));
  const [open, setOpen] = useState(false);

  const links = [
    { to: '/', label: 'Warehouse map', show: true },
    { to: '/shuttle', label: 'Shuttle', show: true },
    { to: '/dashboard', label: 'Dashboard', show: hasRole('auditor', 'admin') },
    { to: '/users', label: 'Users', show: hasRole('admin') },
  ].filter((l) => l.show);

  const signOut = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <>
      <AppBar position="static">
        <Toolbar sx={{ gap: 1 }}>
          {mobile && (
            <IconButton color="inherit" aria-label="Open menu" edge="start" onClick={() => setOpen(true)}>
              <MenuIcon />
            </IconButton>
          )}
          <Typography variant="h6" component="div" sx={{ flexGrow: mobile ? 1 : 0, mr: 2 }}>
            Warehouse
          </Typography>
          {!mobile && (
            <Box component="nav" sx={{ flexGrow: 1, display: 'flex', gap: 0.5 }}>
              {links.map((l) => (
                <Button
                  key={l.to}
                  component={NavLink}
                  to={l.to}
                  end={l.to === '/'}
                  color="inherit"
                  sx={{ '&.active': { bgcolor: 'rgba(255,255,255,0.2)' } }}
                >
                  {l.label}
                </Button>
              ))}
            </Box>
          )}
          <Chip
            data-testid="current-user"
            size="small"
            label={`${user?.username} · ${user?.role}`}
            sx={{ bgcolor: 'rgba(255,255,255,0.2)', color: 'inherit', display: { xs: 'none', md: 'inline-flex' } }}
          />
          <Button color="inherit" onClick={signOut} sx={{ whiteSpace: 'nowrap' }}>
            Sign out
          </Button>
        </Toolbar>
      </AppBar>
      <Drawer open={open} onClose={() => setOpen(false)}>
        <Typography variant="body2" color="text.secondary" sx={{ px: 2, pt: 2 }} data-testid="drawer-user">
          Signed in as {user?.username} ({user?.role})
        </Typography>
        <List sx={{ width: 260 }} component="nav" aria-label="Main navigation">
          {links.map((l) => (
            <ListItemButton key={l.to} component={NavLink} to={l.to} end={l.to === '/'} onClick={() => setOpen(false)}>
              <ListItemText primary={l.label} />
            </ListItemButton>
          ))}
        </List>
      </Drawer>
      <Container maxWidth="lg" sx={{ py: { xs: 2, sm: 3 }, px: { xs: 2, sm: 3 } }}>
        <Outlet />
      </Container>
    </>
  );
}
