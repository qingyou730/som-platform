import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { alertApi } from '../services/alertApi';
import type { AlertFilter } from '../services/alertApi';
import { useSSE } from '../../../hooks/useSSE';
import { useCallback } from 'react';

export function useAlerts(filter?: AlertFilter) {
  const queryClient = useQueryClient();

  const { data: alerts, isLoading, error, refetch } = useQuery({
    queryKey: ['alerts', filter],
    queryFn: () => alertApi.getAlerts(filter),
    refetchInterval: 60000, // 1 minute polling as backup
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: 'acknowledged' | 'resolved' }) =>
      alertApi.updateAlertStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
    },
  });

  // SSE real-time alert push
  const handleSSEMessage = useCallback((msg: { event: string; data: unknown }) => {
    if (msg.event === 'alert') {
      // New alert or alert update, refresh list
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
    }
  }, [queryClient]);

  useSSE('/api/v1/sse/metrics', handleSSEMessage);

  return {
    alerts: alerts || [],
    isLoading,
    error,
    refetch,
    updateStatus: updateStatusMutation.mutate,
    isUpdating: updateStatusMutation.isPending,
  };
}
