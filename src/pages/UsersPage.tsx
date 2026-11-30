import {
  Alert, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Select, Snackbar, Stack,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, fieldError, generalError } from '../api/client';
import type { User } from '../types';

type Dlg = { kind: 'create' } | { kind: 'reset'; user: User } | null;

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
                            onClick={() => patch.mutate({ id: u.id, body: { is_active: !u.is_active } })}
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
  const submit = (e: FormEvent) => {
    e.preventDefault();
    m.mutate();
  };
  const general = generalError(m.error, ['username', 'password', 'role']);
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" TransitionProps={{ onExited: () => m.reset() }}>
      <form onSubmit={submit}>
        <DialogTitle>New user</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {general && <Alert severity="error">{general}</Alert>}
            <TextField
              label="Username" value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus
              error={!!fieldError(m.error, 'username')} helperText={fieldError(m.error, 'username')}
            />
            <TextField
              label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required
              autoComplete="new-password" error={!!fieldError(m.error, 'password')}
              helperText={fieldError(m.error, 'password') ?? 'At least 10 characters'}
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
  const submit = (e: FormEvent) => {
    e.preventDefault();
    m.mutate();
  };
  return (
    <Dialog open={!!user} onClose={onClose} fullWidth maxWidth="xs" TransitionProps={{ onExited: () => m.reset() }}>
      <form onSubmit={submit}>
        <DialogTitle>Reset password{user ? ` for ${user.username}` : ''}</DialogTitle>
        <DialogContent>
          <TextField
            label="New password" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
            fullWidth required autoFocus autoComplete="new-password" sx={{ mt: 1 }}
            error={!!fieldError(m.error, 'password')}
            helperText={fieldError(m.error, 'password') ?? generalError(m.error, ['password']) ?? 'At least 10 characters. The user is signed out everywhere.'}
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
