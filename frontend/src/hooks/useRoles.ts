import { useQuery } from '@tanstack/react-query';
import apiClient from '../api/client';

export function useRoles() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['roles'],
    queryFn: () => apiClient.get('/users/roles').then(r => r.data.data),
    staleTime: Infinity,
  });

  return { roles: data || [], isLoading, error };
}
