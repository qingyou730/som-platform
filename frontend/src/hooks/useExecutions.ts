import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { executionApi, type Execution, type ExecutionDetail, type SubmitExecutionRequest } from '../api/operations';

export function useExecutions(page = 1, pageSize = 20) {
  const queryClient = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['executions', page, pageSize],
    queryFn: () => executionApi.list(page, pageSize),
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
