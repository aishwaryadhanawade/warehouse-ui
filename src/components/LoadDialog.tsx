import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField,
} from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { api, fieldError, generalError } from '../api/client';
import type { Cell, Pallet } from '../types';

const FIELDS = ['pallet_number', 'barcode', 'item_name', 'quantity', 'location'];
const empty = { pallet_number: '', barcode: '', item_name: '', quantity: '' };

interface Props {
  open: boolean;
  cells: Cell[];
  initialLocation?: string;
  onClose: () => void;
  onLoaded: (pallet: Pallet) => void;
}

export default function LoadDialog({ open, cells, initialLocation, onClose, onLoaded }: Props) {
  const qc = useQueryClient();
  const [form, setForm] = useState(empty);
  const [location, setLocation] = useState('');
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});

  const freeCells = cells.filter((c) => c.state === 'free');

  useEffect(() => {
    if (open) {
      setForm(empty);
      setLocation(initialLocation ?? '');
      setClientErrors({});
      mutation.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialLocation]);

  const mutation = useMutation({
    mutationFn: () =>
      api<Pallet>('/api/pallets/load/', {
        method: 'POST',
        body: { ...form, quantity: Number(form.quantity), location },
      }),
    onSuccess: (pallet) => {
      qc.invalidateQueries({ queryKey: ['locations'] });
      onLoaded(pallet);
    },
    onError: () => qc.invalidateQueries({ queryKey: ['locations'] }), // e.g. cell was taken meanwhile
  });

  const set = (key: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const ident = /^[A-Za-z0-9][A-Za-z0-9._-]*$/; // same rule as the API
    const idHint = 'Letters, digits, . _ - only; must start with a letter or digit';
    if (!form.pallet_number.trim()) errs.pallet_number = 'Required';
    else if (!ident.test(form.pallet_number.trim())) errs.pallet_number = idHint;
    if (!form.barcode.trim()) errs.barcode = 'Required';
    else if (!ident.test(form.barcode.trim())) errs.barcode = idHint;
    if (!form.item_name.trim()) errs.item_name = 'Required';
    const qty = Number(form.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 10000) errs.quantity = 'Whole number from 1 to 10000';
    if (!location) errs.location = 'Choose a free location';
    setClientErrors(errs);
    if (Object.keys(errs).length === 0) mutation.mutate();
  };

  const err = (name: string) => clientErrors[name] ?? fieldError(mutation.error, name);
  const general = generalError(mutation.error, FIELDS);

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="load-title">
      <form onSubmit={submit} noValidate>
        <DialogTitle id="load-title">Load pallet</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {general && (
              <Alert severity="error" data-testid="load-error">
                {general}
              </Alert>
            )}
            <TextField
              label="Pallet number" value={form.pallet_number} onChange={set('pallet_number')} required autoFocus
              error={!!err('pallet_number')} helperText={err('pallet_number')} inputProps={{ maxLength: 50 }}
            />
            <TextField
              label="Barcode" value={form.barcode} onChange={set('barcode')} required
              error={!!err('barcode')} helperText={err('barcode')} inputProps={{ maxLength: 64 }}
            />
            <TextField
              label="Item / product name" value={form.item_name} onChange={set('item_name')} required
              error={!!err('item_name')} helperText={err('item_name')} inputProps={{ maxLength: 120 }}
            />
            <TextField
              label="Quantity" type="number" value={form.quantity} onChange={set('quantity')} required
              error={!!err('quantity')} helperText={err('quantity')} inputProps={{ min: 1, max: 10000, step: 1 }}
            />
            <TextField
              select label="Destination location" value={freeCells.some((c) => c.code === location) ? location : ''} onChange={(e) => setLocation(e.target.value)}
              required error={!!err('location')}
              helperText={err('location') ?? `${freeCells.length} free locations`}
              SelectProps={{ SelectDisplayProps: { 'data-testid': 'load-location' } as object }}
            >
              {freeCells.map((c) => (
                <MenuItem key={c.code} value={c.code} data-testid={`load-option-${c.code}`}>
                  {c.code}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            {mutation.isPending ? 'Loading…' : 'Load pallet'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
