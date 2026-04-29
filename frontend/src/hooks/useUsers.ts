import { useQuery } from '@tanstack/react-query';
import apiClient from '../api/client';

interface UseUsersOptions {
  status?: 'pending' | 'approved' | 'rejected';
  page?: number;
  pageSize?: number;
}

interface UsersResponse {
  list: User[];
  total: number;
  page: number;
  pageSize: number;
}

interface User {
  id: number;
  email: string;
  username: string;
  status: string;
  createdAt: string;
}

export function useUsers({ status, page = 1, pageSize = 20 }: UseUsersOptions = {}) {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['users', { status, page, pageSize }],
    queryFn: () => apiClient.get('/users', { params: { status, page, pageSize } }).then(r => r.data.data),
    staleTime: 1 * 60 * 1000, // 1 minute
  });
  return { users: data?.list || [], total: data?.total || 0, isLoading, refetch };
}
