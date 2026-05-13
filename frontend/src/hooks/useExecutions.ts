import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { executionApi, type ExecutionFilters, type SubmitExecutionRequest } from '../api/operations';

export function useExecutions(
  page = 1,
  pageSize = 20,
  filters: ExecutionFilters = {}
) {
  const { data, isLoading, error, refetch } = useQuery({
    // Include filters in queryKey so pagination preserves filter state
    queryKey: ['executions', page, pageSize, JSON.stringify(filters)],
    queryFn: () => executionApi.list(page, pageSize, filters),
  });

  return {
    executions: data?.items || [],
    total: data?.total || 0,
    isLoading,
    error,
    refetch,
  };
}

export function useExecutionDetail(executionId: string | null) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['execution', executionId],
    queryFn: () => executionApi.get(executionId!),
    enabled: !!executionId,
  });

  return {
    detail: data,
    isLoading,
    error,
    refetch,
  };
}

export function useSubmitExecution() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: SubmitExecutionRequest) => executionApi.submit(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['executions'] }),
  });
}

export function useCancelExecution() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (executionId: string) => executionApi.cancel(executionId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['executions'] }),
  });
}
