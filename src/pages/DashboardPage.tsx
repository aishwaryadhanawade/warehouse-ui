import {
  Alert, Box, Card, CardContent, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, generalError } from '../api/client';
import type { HistoryPoint, Pallet, Summary } from '../types';

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : '—');

function Stat({ label, value, id }: { label: string; value: string | number; id: string }) {
  return (
    <Card sx={{ flex: '1 1 140px' }}>
      <CardContent>
        <Typography variant="overline" color="text.secondary">
          {label}
        </Typography>
        <Typography variant="h4" data-testid={id}>
          {value}
        </Typography>
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'in_stock' | 'removed' | 'all'>('in_stock');

  const summary = useQuery({
    queryKey: ['summary'],
    queryFn: () => api<Summary>('/api/dashboard/summary/'),
    refetchInterval: 5000,
  });
  const history = useQuery({
    queryKey: ['history'],
    queryFn: () => api<HistoryPoint[]>('/api/dashboard/history/?days=7'),
    refetchInterval: 15000,
  });
  const pallets = useQuery({
    queryKey: ['pallets', status, search],
    queryFn: () => api<Pallet[]>(`/api/pallets/?status=${status}&search=${encodeURIComponent(search.trim())}`),
    refetchInterval: 5000,
  });

  const s = summary.data;
  const chartData = (history.data ?? []).map((p) => ({
    day: p.date.slice(5), // MM-DD
    Occupied: p.occupied,
    Free: p.free,
  }));

  return (
    <Stack spacing={3}>
      <Typography variant="h5" component="h1">
        Auditor dashboard
      </Typography>
      {(summary.error || history.error) && <Alert severity="error">{generalError(summary.error ?? history.error)}</Alert>}

      <Stack direction="row" flexWrap="wrap" gap={2}>
        <Stat label="Occupied" value={s?.occupied ?? '–'} id="stat-occupied" />
        <Stat label="Free" value={s?.free ?? '–'} id="stat-free" />
        <Stat label="Occupancy" value={s ? `${s.occupancy_percent}%` : '–'} id="stat-percent" />
        <Stat label="Total quantity" value={s?.total_quantity ?? '–'} id="stat-quantity" />
        <Stat label="Distinct items" value={s?.distinct_items ?? '–'} id="stat-items" />
      </Stack>

      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" component="h2">
          Occupancy – last 7 days
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Each bar is one UTC day: occupied storage locations at end of day, plus the remaining free capacity (24
          total). Today's bar is live. Earlier days are stored daily snapshots (sample data in the demo).
        </Typography>
        <Box data-testid="history-chart" sx={{ width: '100%', height: 280 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="day" />
              <YAxis allowDecimals={false} domain={[0, 24]} />
              <Tooltip />
              <Legend />
              <Bar dataKey="Occupied" stackId="a" fill="#c62828" />
              <Bar dataKey="Free" stackId="a" fill="#2e7d32" />
            </BarChart>
          </ResponsiveContainer>
        </Box>
        <TableContainer>
          <Table size="small" aria-label="Occupancy history values" data-testid="history-table">
            <TableHead>
              <TableRow>
                <TableCell>Date (UTC)</TableCell>
                <TableCell align="right">Occupied</TableCell>
                <TableCell align="right">Free</TableCell>
                <TableCell>Source</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(history.data ?? []).map((p) => (
                <TableRow key={p.date}>
                  <TableCell>{p.date}</TableCell>
                  <TableCell align="right">{p.occupied ?? '—'}</TableCell>
                  <TableCell align="right">{p.free ?? '—'}</TableCell>
                  <TableCell>{p.source}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      <Paper sx={{ p: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" gap={2} sx={{ mb: 1 }}>
          <Typography variant="h6" component="h2">
            Pallets
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} gap={1}>
            <ToggleButtonGroup size="small" exclusive value={status} onChange={(_, v) => v && setStatus(v)} aria-label="Pallet status">
              <ToggleButton value="in_stock">In stock</ToggleButton>
              <ToggleButton value="removed">Removed</ToggleButton>
              <ToggleButton value="all">All</ToggleButton>
            </ToggleButtonGroup>
            <TextField size="small" label="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
          </Stack>
        </Stack>
        <TableContainer>
          <Table size="small" data-testid="pallet-table">
            <TableHead>
              <TableRow>
                <TableCell>Location</TableCell>
                <TableCell>Pallet</TableCell>
                <TableCell>Barcode</TableCell>
                <TableCell>Item</TableCell>
                <TableCell align="right">Qty</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Loaded</TableCell>
                <TableCell>Unloaded</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(pallets.data ?? []).map((p) => (
                <TableRow key={p.id} data-testid={`pallet-row-${p.pallet_number}`}>
                  <TableCell>{p.location}</TableCell>
                  <TableCell>{p.pallet_number}</TableCell>
                  <TableCell>{p.barcode}</TableCell>
                  <TableCell>{p.item_name}</TableCell>
                  <TableCell align="right">{p.quantity}</TableCell>
                  <TableCell>{p.status === 'in_stock' ? 'In stock' : 'Removed'}</TableCell>
                  <TableCell>{`${fmt(p.loaded_at)} by ${p.loaded_by ?? '—'}`}</TableCell>
                  <TableCell>{p.unloaded_at ? `${fmt(p.unloaded_at)} by ${p.unloaded_by ?? '—'}` : '—'}</TableCell>
                </TableRow>
              ))}
              {pallets.data?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8}>No pallets match.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" component="h2" gutterBottom>
          Recent activity
        </Typography>
        <Stack spacing={0.5} data-testid="recent-events">
          {(s?.recent_events ?? []).map((e) => (
            <Typography key={e.id} variant="body2">
              {fmt(e.created_at)} — {e.user ?? 'unknown'} {e.event_type === 'load' ? 'loaded' : 'unloaded'} pallet{' '}
              {e.pallet_number} {e.event_type === 'load' ? 'to' : 'from'} {e.location}
            </Typography>
          ))}
          {s?.recent_events.length === 0 && <Typography variant="body2">No activity yet.</Typography>}
        </Stack>
      </Paper>
    </Stack>
  );
}
