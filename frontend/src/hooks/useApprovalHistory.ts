import { useQuery } from '@tanstack/react-query';
import apiClient from '../api/client';

interface ApprovalRecord {
  id: number;
  userId: number;
  action: 'approve' | 'reject';
  reason?: string;
  createdAt: string;
  admin: { id: number; username: string };
}

export function useApprovalHistory(userId: number) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['approval-history', userId],
    queryFn: () => apiClient.get(`/users/${userId}/approval-records`).then(r => r.data.data),
    staleTime: 30 * 1000,
    enabled: !!userId,
  });

  return { records: data || [], isLoading, error };
}
