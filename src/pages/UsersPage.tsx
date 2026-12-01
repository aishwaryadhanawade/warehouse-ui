import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import {
  Alert, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, InputAdornment, MenuItem, Paper,
  Select, Snackbar, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, fieldError, generalError } from '../api/client';
import type { User } from '../types';

const MIN_PASSWORD = 10;

// Password field with a show/hide toggle, so a 10+ character password can be checked before it is saved.
function PasswordField(props: React.ComponentProps<typeof TextField>) {
  const [show, setShow] = useState(false);
  return (
    <TextField
      {...props}
      type={show ? 'text' : 'password'}
      slotProps={{
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                edge="end" aria-label={show ? 'Hide characters' : 'Show characters'} onClick={() => setShow((v) => !v)}
                onMouseDown={(e) => e.preventDefault()}
              >
                {show ? <VisibilityOff /> : <Visibility />}
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  );
}

type Dlg = { kind: 'create' } | { kind: 'reset'; user: User } | { kind: 'remove'; user: User } | null;

export default function UsersPage() {
  const qc = useQueryClient();
  const [dlg, setDlg] = useState<Dlg>(null);
  const [notice, setNotice] = useState<string>();
  const [error, setError] = useState<string>();

  const users = useQuery({ queryKey: ['users'], queryFn: () => api<User[]>('/api/users/'), refetchInterval: 10000 });

  const patch = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<Pick<User, 'role' | 'is_active'>> }) =>
      api<User>(`/api/users/${id}/`, { method: 'PATCH', body }),
    onSuccess: (u) => {
      qc.invalidateQueries({ queryKey: ['users'] });
      setError(undefined);
      setNotice(`Updated ${u.username}.`);
    },
    onError: (e) => setError(generalError(e)),
  });

  return (
    <Stack spacing={2}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="h5" component="h1">
          User administration
        </Typography>
        <Button variant="contained" onClick={() => setDlg({ kind: 'create' })} data-testid="open-create-user">
          New user
        </Button>
      </Stack>
      {error && <Alert severity="error" onClose={() => setError(undefined)}>{error}</Alert>}
      {users.error && <Alert severity="error">{generalError(users.error)}</Alert>}

      <Paper>
        <TableContainer>
          <Table data-testid="users-table">
            <TableHead>
              <TableRow>
                <TableCell>Username</TableCell>
                <TableCell>Role</TableCell>
                <TableCell>Access</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(users.data ?? []).map((u) => {
                const isAdmin = u.role === 'admin';
                return (
                  <TableRow key={u.id} data-testid={`user-row-${u.username}`}>
                    <TableCell>{u.username}</TableCell>
                    <TableCell>
                      {isAdmin ? (
                        'admin'
                      ) : (
                        <Select
                          size="small" value={u.role} disabled={!u.is_active}
                          inputProps={{ 'aria-label': `Role for ${u.username}` }}
                          onChange={(e) => patch.mutate({ id: u.id, body: { role: e.target.value as User['role'] } })}
                        >
                          <MenuItem value="auditor">auditor</MenuItem>
                          <MenuItem value="technician">technician</MenuItem>
                        </Select>
                      )}
                    </TableCell>
                    <TableCell>
                      <Chip size="small" color={u.is_active ? 'success' : 'default'} label={u.is_active ? 'Active' : 'Removed'} />
                    </TableCell>
                    <TableCell align="right">
                      <Stack direction="row" gap={1} justifyContent="flex-end" flexWrap="wrap">
                        <Button size="small" onClick={() => setDlg({ kind: 'reset', user: u })}>
                          Reset password
                        </Button>
                        {!isAdmin && (
                          <Button
                            size="small" color={u.is_active ? 'error' : 'primary'}
                            onClick={() =>
                              u.is_active ? setDlg({ kind: 'remove', user: u }) : patch.mutate({ id: u.id, body: { is_active: true } })
                            }
                          >
                            {u.is_active ? 'Remove access' : 'Restore access'}
                          </Button>
                        )}
                      </Stack>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      <CreateUserDialog
        open={dlg?.kind === 'create'}
        onClose={() => setDlg(null)}
        onDone={(name) => {
          setDlg(null);
          qc.invalidateQueries({ queryKey: ['users'] });
          setNotice(`User ${name} created.`);
        }}
      />
      <ResetDialog
        user={dlg?.kind === 'reset' ? dlg.user : undefined}
        onClose={() => setDlg(null)}
        onDone={(name) => {
          setDlg(null);
          setNotice(`Password for ${name} reset.`);
        }}
      />
      <Dialog open={dlg?.kind === 'remove'} onClose={() => setDlg(null)} fullWidth maxWidth="xs" aria-labelledby="remove-title">
        <DialogTitle id="remove-title">Remove access?</DialogTitle>
        <DialogContent>
          <Typography>
            {dlg?.kind === 'remove' ? dlg.user.username : ''} will be signed out everywhere and will not be able to sign in
            again until access is restored.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDlg(null)}>Cancel</Button>
          <Button
            color="error" variant="contained" data-testid="confirm-remove"
            onClick={() => {
              if (dlg?.kind === 'remove') patch.mutate({ id: dlg.user.id, body: { is_active: false } });
              setDlg(null);
            }}
          >
            Remove access
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={!!notice} autoHideDuration={5000} onClose={() => setNotice(undefined)}>
        <Alert severity="success" variant="filled" data-testid="notice">
          {notice}
        </Alert>
      </Snackbar>
    </Stack>
  );
}

function CreateUserDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (name: string) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'auditor' | 'technician'>('technician');
  const m = useMutation({
    mutationFn: () => api<User>('/api/users/', { method: 'POST', body: { username, password, role } }),
    onSuccess: (u) => {
      setUsername('');
      setPassword('');
      onDone(u.username);
    },
  });
  const [clientErrors, setClientErrors] = useState<{ username?: string; password?: string }>({});
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errs: { username?: string; password?: string } = {};
    if (!username.trim()) errs.username = 'Required';
    if (password.length < MIN_PASSWORD) errs.password = `At least ${MIN_PASSWORD} characters`;
    setClientErrors(errs);
    if (!errs.username && !errs.password) m.mutate();
  };
  const general = generalError(m.error, ['username', 'password', 'role']);
  const uErr = clientErrors.username ?? fieldError(m.error, 'username');
  const pErr = clientErrors.password ?? fieldError(m.error, 'password');
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" TransitionProps={{ onExited: () => { m.reset(); setClientErrors({}); } }}>
      <form onSubmit={submit} noValidate>
        <DialogTitle>New user</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {general && <Alert severity="error">{general}</Alert>}
            <TextField
              label="Username" value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus
              error={!!uErr} helperText={uErr}
            />
            <PasswordField
              label="Password" value={password} onChange={(e) => setPassword(e.target.value)} required
              autoComplete="new-password" error={!!pErr} helperText={pErr ?? `At least ${MIN_PASSWORD} characters`}
            />
            <TextField select label="Role" value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
              <MenuItem value="technician">technician</MenuItem>
              <MenuItem value="auditor">auditor</MenuItem>
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={m.isPending}>
            Create
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

function ResetDialog({ user, onClose, onDone }: { user?: User; onClose: () => void; onDone: (name: string) => void }) {
  const [password, setPassword] = useState('');
  const m = useMutation({
    mutationFn: () => api(`/api/users/${user!.id}/reset-password/`, { method: 'POST', body: { password } }),
    onSuccess: () => {
      setPassword('');
      onDone(user!.username);
    },
  });
  const [short, setShort] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const bad = password.length < MIN_PASSWORD;
    setShort(bad);
    if (!bad) m.mutate();
  };
  return (
    <Dialog open={!!user} onClose={onClose} fullWidth maxWidth="xs" TransitionProps={{ onExited: () => { m.reset(); setShort(false); } }}>
      <form onSubmit={submit} noValidate>
        <DialogTitle>Reset password{user ? ` for ${user.username}` : ''}</DialogTitle>
        <DialogContent>
          <PasswordField
            label="New password" value={password} onChange={(e) => setPassword(e.target.value)}
            fullWidth required autoFocus autoComplete="new-password" sx={{ mt: 1 }}
            error={short || !!fieldError(m.error, 'password')}
            helperText={(short ? `At least ${MIN_PASSWORD} characters` : undefined) ?? fieldError(m.error, 'password') ?? generalError(m.error, ['password']) ?? 'At least 10 characters. The user is signed out everywhere.'}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={m.isPending}>
            Reset password
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
