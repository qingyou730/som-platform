import { useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../api/client';

interface AssignRoleRequest {
  userId: number;
  roleId: number;
}

export function useAssignRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, roleId }: AssignRoleRequest) =>
      apiClient.post('/users/assign-role', { userId, roleId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['pending-users'] });
    },
  });
}
