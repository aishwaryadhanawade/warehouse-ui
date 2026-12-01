import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import { Box, ButtonBase, Chip, Stack, Typography } from '@mui/material';
import type { Cell } from '../types';

const STYLE = {
  free: { bg: '#2e7d32', label: 'Free', Icon: CheckCircleIcon },
  occupied: { bg: '#c62828', label: 'Occupied', Icon: Inventory2Icon },
  transfer: {
    bg: 'repeating-linear-gradient(45deg, #1565c0, #1565c0 8px, #0d47a1 8px, #0d47a1 16px)',
    label: 'Transfer',
    Icon: SwapHorizIcon,
  },
} as const;

interface Props {
  cells: Cell[];
  selected?: string;
  onSelect: (code: string) => void;
}

export default function WarehouseGrid({ cells, selected, onSelect }: Props) {
  const byCode = new Map(cells.map((c) => [c.code, c]));
  const rows = [1, 2, 3, 4, 5];
  const cols = ['A', 'B', 'C', 'D', 'E'];

  return (
    <Box sx={{ maxWidth: 560, mx: 'auto' }}>
      <Box
        data-testid="warehouse-grid"
        sx={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: { xs: 0.75, sm: 1.25 } }}
      >
        {rows.flatMap((row) =>
          cols.map((col) => {
            const cell = byCode.get(`${col}${row}`);
            if (!cell) return <Box key={`${col}${row}`} />;
            const { bg, label, Icon } = STYLE[cell.state];
            const description =
              cell.state === 'occupied' ? `Occupied by pallet ${cell.pallet?.pallet_number}` : label;
            return (
              <ButtonBase
                key={cell.code}
                data-testid={`cell-${cell.code}`}
                data-state={cell.state}
                aria-label={`Location ${cell.code}: ${description}`}
                title={cell.state === 'occupied' && cell.pallet ? `${cell.pallet.pallet_number} · ${cell.pallet.item_name}` : undefined}
                aria-pressed={selected === cell.code}
                onClick={() => onSelect(cell.code)}
                sx={{
                  aspectRatio: '1 / 1', background: bg, color: '#fff', borderRadius: 1.5,
                  flexDirection: 'column', gap: 0.25, p: 0.5, minWidth: 0,
                  outline: selected === cell.code ? '3px solid #ffb300' : 'none', outlineOffset: 2,
                  '&:focus-visible': { outline: '3px solid #ffb300', outlineOffset: 2 },
                }}
              >
                <Typography fontWeight={700} sx={{ fontSize: { xs: '0.95rem', sm: '1.25rem' }, lineHeight: 1 }}>
                  {cell.code}
                </Typography>
                <Icon sx={{ fontSize: { xs: 16, sm: 22 } }} />
                <Typography sx={{ fontSize: { xs: '0.6rem', sm: '0.75rem' }, lineHeight: 1.1 }}>{label}</Typography>
                {cell.state === 'occupied' && cell.pallet && (
                  <Typography
                    data-testid={`pallet-in-${cell.code}`}
                    noWrap
                    sx={{
                      fontSize: { xs: '0.55rem', sm: '0.72rem' }, lineHeight: 1.1, fontWeight: 700,
                      maxWidth: '100%', px: 0.25, bgcolor: 'rgba(0,0,0,0.28)', borderRadius: 0.5,
                    }}
                  >
                    {cell.pallet.pallet_number}
                  </Typography>
                )}
              </ButtonBase>
            );
          }),
        )}
      </Box>
    </Box>
  );
}

export function Legend() {
  return (
    <Stack direction="row" flexWrap="wrap" gap={1} justifyContent="center" data-testid="legend" aria-label="Legend">
      {(['free', 'occupied', 'transfer'] as const).map((s) => {
        const { bg, label, Icon } = STYLE[s];
        const text = s === 'transfer' ? 'Transfer point (A1)' : label;
        return (
          <Chip
            key={s}
            icon={<Icon style={{ color: '#fff' }} />}
            label={text}
            sx={{ background: bg, color: '#fff', fontWeight: 600 }}
          />
        );
      })}
    </Stack>
  );
}
