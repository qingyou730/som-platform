import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { scriptApi, type Script, type CreateScriptRequest } from '../api/operations';

export function useScripts(page = 1, pageSize = 20, interpreter?: string) {
  const queryClient = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['scripts', page, pageSize, interpreter],
    queryFn: () => scriptApi.list(page, pageSize, interpreter),
  });

  return {
    scripts: data?.items || [],
    total: data?.total || 0,
    isLoading,
    error,
    refetch,
  };
}

export function useCreateScript() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateScriptRequest) => scriptApi.create(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['scripts'] }),
  });
}

export function useUpdateScript() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<CreateScriptRequest> }) =>
      scriptApi.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['scripts'] }),
  });
}

export function useDeleteScript() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => scriptApi.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['scripts'] }),
  });
}
