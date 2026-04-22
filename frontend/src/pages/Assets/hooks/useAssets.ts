import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { serverApi, serviceApi, tagApi } from '../services/assetApi';
import type { Server, Service, AssetTag, ServerFilter, ServiceFilter } from '../services/assetApi';

export function useServers(filter?: ServerFilter) {
  const queryClient = useQueryClient();

  const { data: servers, isLoading, error, refetch } = useQuery({
    queryKey: ['servers', filter],
    queryFn: () => serverApi.list(filter),
  });

  const createMutation = useMutation({
    mutationFn: (data: Partial<Server>) => serverApi.create(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['servers'] }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<Server> }) => serverApi.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['servers'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => serverApi.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['servers'] }),
  });

  return {
    servers: servers || [],
    isLoading,
    error,
    refetch,
    create: createMutation.mutate,
    update: updateMutation.mutate,
    delete: deleteMutation.mutate,
    isCreating: createMutation.isPending,
    isUpdating: updateMutation.isPending,
    isDeleting: deleteMutation.isPending,
  };
}

export function useServices(filter?: ServiceFilter) {
  const queryClient = useQueryClient();

  const { data: services, isLoading, error, refetch } = useQuery({
    queryKey: ['services', filter],
    queryFn: () => serviceApi.list(filter),
  });

  const createMutation = useMutation({
    mutationFn: (data: Partial<Service>) => serviceApi.create(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['services'] }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<Service> }) => serviceApi.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['services'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => serviceApi.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['services'] }),
  });

  return {
    services: services || [],
    isLoading,
    error,
    refetch,
    create: createMutation.mutate,
    update: updateMutation.mutate,
    delete: deleteMutation.mutate,
    isCreating: createMutation.isPending,
    isUpdating: updateMutation.isPending,
    isDeleting: deleteMutation.isPending,
  };
}

export function useTags() {
  const queryClient = useQueryClient();

  const { data: tags, isLoading, error, refetch } = useQuery({
    queryKey: ['tags'],
    queryFn: () => tagApi.list(),
  });

  const createMutation = useMutation({
    mutationFn: (data: Partial<AssetTag>) => tagApi.create(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tags'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => tagApi.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tags'] }),
  });

  return {
    tags: tags || [],
    isLoading,
    error,
    refetch,
    create: createMutation.mutate,
    delete: deleteMutation.mutate,
    isCreating: createMutation.isPending,
    isDeleting: deleteMutation.isPending,
  };
}