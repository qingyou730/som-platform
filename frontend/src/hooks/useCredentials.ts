import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { credentialApi, type Credential, type CreateCredentialRequest } from '../api/operations';

export function useCredentials(page = 1, pageSize = 20) {
  const queryClient = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['credentials', page, pageSize],
    queryFn: () => credentialApi.list(page, pageSize),
  });

  return {
    credentials: data?.items || [],
    total: data?.total || 0,
    isLoading,
    error,
    refetch,
  };
}

export function useCreateCredential() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateCredentialRequest) => credentialApi.create(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['credentials'] }),
  });
}

export function useUpdateCredential() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<CreateCredentialRequest> }) =>
      credentialApi.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['credentials'] }),
  });
}

export function useDeleteCredential() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => credentialApi.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['credentials'] }),
  });
}
