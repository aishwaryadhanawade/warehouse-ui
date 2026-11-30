import { Alert, Box, Button, Snackbar, Stack, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, generalError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import CellDialog from '../components/CellDialog';
import LoadDialog from '../components/LoadDialog';
import WarehouseGrid, { Legend } from '../components/WarehouseGrid';
import type { Cell } from '../types';

// Other sessions' changes appear within this interval (requirement: <= 5 s).
export const POLL_MS = 3000;

export default function MapPage() {
  const { hasRole } = useAuth();
  const canOperate = hasRole('technician', 'admin');
  const [selected, setSelected] = useState<string>();
  const [loadOpen, setLoadOpen] = useState(false);
  const [loadTarget, setLoadTarget] = useState<string>();
  const [notice, setNotice] = useState<string>();

  const { data: cells, error, isLoading, dataUpdatedAt } = useQuery({
    queryKey: ['locations'],
    queryFn: () => api<Cell[]>('/api/locations/'),
    refetchInterval: POLL_MS,
  });

  const occupied = cells?.filter((c) => c.state === 'occupied').length ?? 0;
  const free = cells?.filter((c) => c.state === 'free').length ?? 0;
  const selectedCell = cells?.find((c) => c.code === selected);

  const openLoad = (code?: string) => {
    setLoadTarget(code);
    setSelected(undefined);
    setLoadOpen(true);
  };

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={1}>
        <Box>
          <Typography variant="h5" component="h1">
            Warehouse map
          </Typography>
          <Typography variant="body2" color="text.secondary" data-testid="map-counts">
            {occupied} occupied · {free} free · updates every {POLL_MS / 1000}s
            {dataUpdatedAt ? ` (last ${new Date(dataUpdatedAt).toLocaleTimeString()})` : ''}
          </Typography>
        </Box>
        {canOperate && (
          <Button variant="contained" size="large" onClick={() => openLoad()} disabled={!cells} data-testid="open-load">
            Load pallet
          </Button>
        )}
      </Stack>

      {error && (
        <Alert severity="error" data-testid="map-error">
          {generalError(error)} Showing the last known state.
        </Alert>
      )}
      {isLoading && <Typography>Loading map…</Typography>}
      {cells && <WarehouseGrid cells={cells} selected={selected} onSelect={setSelected} />}
      <Legend />
      <Typography variant="body2" color="text.secondary" textAlign="center">
        Select a location to see its pallet{canOperate ? ' or to load / unload it' : ''}. Columns A–E, rows 1–5.
      </Typography>

      <CellDialog
        cell={selectedCell}
        canOperate={canOperate}
        onClose={() => setSelected(undefined)}
        onLoadHere={openLoad}
        onUnloaded={(p) => {
          setSelected(undefined);
          setNotice(`Pallet ${p.pallet_number} unloaded from ${p.location}. Location is now free.`);
        }}
      />
      <LoadDialog
        open={loadOpen}
        cells={cells ?? []}
        initialLocation={loadTarget}
        onClose={() => setLoadOpen(false)}
        onLoaded={(p) => {
          setLoadOpen(false);
          setSelected(p.location);
          setNotice(`Pallet ${p.pallet_number} loaded to ${p.location}.`);
        }}
      />
      <Snackbar open={!!notice} autoHideDuration={6000} onClose={() => setNotice(undefined)}>
        <Alert severity="success" variant="filled" onClose={() => setNotice(undefined)} data-testid="notice">
          {notice}
        </Alert>
      </Snackbar>
    </Stack>
  );
}
