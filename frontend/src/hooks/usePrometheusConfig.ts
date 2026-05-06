import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { prometheusConfigApi, type PrometheusConfig, type CreatePrometheusConfigRequest } from '../api/prometheusConfig';

// Hook for listing configs
export function usePrometheusConfigs() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['prometheus-configs'],
    queryFn: () => prometheusConfigApi.list(),
  });
  return { configs: data || [], isLoading, error, refetch };
}

// Hook for creating config
export function useCreatePrometheusConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreatePrometheusConfigRequest) => prometheusConfigApi.create(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['prometheus-configs'] }),
  });
}

// Hook for updating config
export function useUpdatePrometheusConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<CreatePrometheusConfigRequest> }) =>
      prometheusConfigApi.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['prometheus-configs'] }),
  });
}

// Hook for deleting config
export function useDeletePrometheusConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => prometheusConfigApi.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['prometheus-configs'] }),
  });
}
