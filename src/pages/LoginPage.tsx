import { Alert, Box, Button, Paper, TextField, Typography } from '@mui/material';
import { useEffect, useState, type FormEvent } from 'react';
import { generalError } from '../api/client';
import { useAuth } from '../auth/AuthContext';

export default function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const [slow, setSlow] = useState(false);

  // Free hosting sleeps when idle; explain a long wait instead of looking frozen.
  useEffect(() => {
    if (!busy) { setSlow(false); return; }
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, [busy]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await login(username, password);
    } catch (err) {
      setError(generalError(err) ?? 'Login failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2 }}>
      <Paper component="form" onSubmit={submit} sx={{ p: 3, width: '100%', maxWidth: 380 }} elevation={3}>
        <Typography variant="h5" component="h1" gutterBottom>
          Warehouse sign in
        </Typography>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} data-testid="login-error">
            {error}
          </Alert>
        )}
        <TextField
          label="Username" value={username} onChange={(e) => setUsername(e.target.value)}
          fullWidth margin="normal" autoComplete="username" autoFocus required
        />
        <TextField
          label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
          fullWidth margin="normal" autoComplete="current-password" required
        />
        {slow && (
          <Alert severity="info" sx={{ mt: 1 }} data-testid="login-slow">
            The server is waking up (free hosting sleeps when idle). This can take up to a minute.
          </Alert>
        )}
        <Button type="submit" variant="contained" fullWidth size="large" disabled={busy} sx={{ mt: 2 }}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </Paper>
    </Box>
  );
}
