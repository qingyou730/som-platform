import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { hostApi, type Host, type CreateHostRequest } from '../api/operations';

export function useHosts(page = 1, pageSize = 20, tags?: string[]) {
  const queryClient = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['hosts', page, pageSize, tags],
    queryFn: () => hostApi.list(page, pageSize, tags),
  });

  return {
    hosts: data?.items || [],
    total: data?.total || 0,
    isLoading,
    error,
    refetch,
  };
}

export function useCreateHost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateHostRequest) => hostApi.create(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['hosts'] }),
  });
}

export function useUpdateHost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<CreateHostRequest> }) =>
      hostApi.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['hosts'] }),
  });
}

export function useDeleteHost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => hostApi.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['hosts'] }),
  });
}

export function useTestHostConnection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => hostApi.testConnection(id),
  });
}
