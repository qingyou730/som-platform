import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../api/client';

interface User {
  id: number;
  email: string;
  username: string;
  status: string;
  createdAt: string;
}

interface PendingUsersResponse {
  list: User[];
  total: number;
  page: number;
  pageSize: number;
}

export function usePendingUsers(page = 1, pageSize = 20) {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['pending-users', page, pageSize],
    queryFn: () => apiClient.get('/pending-users', { params: { page, pageSize } }).then(r => r.data.data),
  });
  return { users: data?.list || [], total: data?.total || 0, isLoading, refetch };
}

export function useApproveUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => apiClient.post(`/pending-users/${id}/approve`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['pending-users'] }),
  });
}

export function useRejectUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      apiClient.post(`/pending-users/${id}/reject`, { reason }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['pending-users'] }),
  });
}
