import { useQuery } from '@tanstack/react-query';
import apiClient from '../api/client';

interface Role {
  id: number;
  name: string;
  description: string;
}

export function useRoles() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['roles'],
    queryFn: () => apiClient.get('/roles', { params: { isActive: true } }).then(r => r.data.data),
    staleTime: Infinity,
  });

  return { roles: data || [], isLoading, error };
}
