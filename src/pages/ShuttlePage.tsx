import { Alert, Box, Card, CardContent, Chip, LinearProgress, Stack, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { api, generalError } from '../api/client';
import type { Shuttle } from '../types';

export default function ShuttlePage() {
  const { data, error, isLoading } = useQuery({
    queryKey: ['shuttle'],
    queryFn: () => api<Shuttle>('/api/shuttle/'),
    refetchInterval: 5000,
  });

  return (
    <Stack spacing={2} sx={{ maxWidth: 480 }}>
      <Typography variant="h5" component="h1">
        Shuttle status
      </Typography>
      {error && <Alert severity="error">{generalError(error)}</Alert>}
      {isLoading && <Typography>Loading…</Typography>}
      {data && (
        <Card data-testid="shuttle-card">
          <CardContent>
            <Stack spacing={2}>
              <Box>
                <Typography variant="overline" color="text.secondary">
                  Identifier
                </Typography>
                <Typography variant="h6" data-testid="shuttle-id">
                  {data.identifier}
                </Typography>
              </Box>
              <Box>
                <Typography variant="overline" color="text.secondary">
                  Status
                </Typography>
                <Box>
                  <Chip
                    data-testid="shuttle-status"
                    label={data.status}
                    color={data.status === 'idle' ? 'success' : 'warning'}
                    sx={{ textTransform: 'capitalize' }}
                  />
                </Box>
              </Box>
              <Box>
                <Typography variant="overline" color="text.secondary">
                  Battery
                </Typography>
                <Typography variant="h6" data-testid="shuttle-battery">
                  {data.battery_percent}%
                </Typography>
                <LinearProgress
                  variant="determinate"
                  value={data.battery_percent}
                  color={data.battery_percent < 20 ? 'error' : 'primary'}
                  aria-label="Battery level"
                  sx={{ height: 10, borderRadius: 5 }}
                />
              </Box>
            </Stack>
          </CardContent>
        </Card>
      )}
    </Stack>
  );
}
