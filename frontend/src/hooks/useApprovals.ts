import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { approvalApi } from '../api/approval';
import type { ApprovalStatus } from '../types/approval';

export function useApprovals(status?: ApprovalStatus, requesterId?: number, approverId?: number) {
  return useQuery({
    queryKey: ['approvals', status, requesterId, approverId],
    queryFn: () => approvalApi.list({ status, requesterId, approverId }),
  });
}

export function useApproval(id: number) {
  return useQuery({
    queryKey: ['approval', id],
    queryFn: () => approvalApi.get(id),
    enabled: !!id,
  });
}

export function useApproveExecution() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason?: string }) => approvalApi.approve(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
      queryClient.invalidateQueries({ queryKey: ['executions'] });
      queryClient.invalidateQueries({ queryKey: ['workflow-executions'] });
    },
  });
}

export function useRejectExecution() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => approvalApi.reject(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
      queryClient.invalidateQueries({ queryKey: ['executions'] });
      queryClient.invalidateQueries({ queryKey: ['workflow-executions'] });
    },
  });
}
