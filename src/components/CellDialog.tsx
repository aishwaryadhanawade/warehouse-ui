import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Table, TableBody, TableCell, TableRow, Typography,
} from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api, generalError } from '../api/client';
import type { Cell, Pallet } from '../types';

interface Props {
  cell?: Cell;
  canOperate: boolean;
  onClose: () => void;
  onLoadHere: (code: string) => void;
  onUnloaded: (pallet: Pallet) => void;
}

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : '—');

/** Details for the selected location. Reads from live (polled) data so it never goes stale. */
export default function CellDialog({ cell, canOperate, onClose, onLoadHere, onUnloaded }: Props) {
  const qc = useQueryClient();
  const [confirming, setConfirming] = useState(false);

  const code = cell?.code;
  const unload = useMutation({
    mutationFn: () => api<Pallet>(`/api/locations/${code}/unload/`, { method: 'POST' }),
    onSuccess: (pallet) => {
      qc.invalidateQueries({ queryKey: ['locations'] });
      onUnloaded(pallet);
    },
    onError: () => qc.invalidateQueries({ queryKey: ['locations'] }),
  });

  useEffect(() => {
    setConfirming(false);
    unload.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  if (!cell) return null;
  const p = cell.pallet;
  const error = generalError(unload.error);

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="cell-title">
      <DialogTitle id="cell-title">
        Location {cell.code} —{' '}
        {cell.state === 'transfer' ? 'Transfer point' : cell.state === 'occupied' ? 'Occupied' : 'Free'}
      </DialogTitle>
      <DialogContent>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} data-testid="unload-error">
            {error}
          </Alert>
        )}
        {cell.state === 'transfer' && (
          <Typography>
            A1 is the transfer point where pallets enter and leave the warehouse. It never stores a pallet.
          </Typography>
        )}
        {cell.state === 'free' && <Typography>This storage location is empty.</Typography>}
        {p && (
          <Table size="small" data-testid="pallet-details">
            <TableBody>
              {[
                ['Pallet number', p.pallet_number],
                ['Barcode', p.barcode],
                ['Item', p.item_name],
                ['Quantity', String(p.quantity)],
                ['Loaded by', p.loaded_by ?? '—'],
                ['Loaded at', fmt(p.loaded_at)],
              ].map(([k, v]) => (
                <TableRow key={k}>
                  <TableCell component="th" scope="row" sx={{ fontWeight: 600, pl: 0 }}>
                    {k}
                  </TableCell>
                  <TableCell sx={{ wordBreak: 'break-word' }}>{v}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {confirming && p && (
          <Alert severity="warning" sx={{ mt: 2 }}>
            Unload pallet {p.pallet_number} from {cell.code}? It returns to A1 and leaves warehouse stock.
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
        {canOperate && cell.state === 'free' && (
          <Button variant="contained" onClick={() => onLoadHere(cell.code)}>
            Load here
          </Button>
        )}
        {canOperate && cell.state === 'occupied' && !confirming && (
          <Button variant="contained" color="error" onClick={() => setConfirming(true)}>
            Unload
          </Button>
        )}
        {canOperate && cell.state === 'occupied' && confirming && (
          <Button variant="contained" color="error" disabled={unload.isPending} onClick={() => unload.mutate()}>
            {unload.isPending ? 'Unloading…' : 'Confirm unload'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
