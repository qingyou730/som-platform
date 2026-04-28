import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { announcementApi, type Announcement, type CreateAnnouncementRequest } from '../api/announcement';

// Hook for admin list (paginated)
export function useAnnouncements(page = 1, pageSize = 20) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['announcements', 'admin', page, pageSize],
    queryFn: () => announcementApi.list(page, pageSize),
  });

  return {
    announcements: data?.list || [],
    total: data?.total || 0,
    isLoading,
    error,
    refetch,
  };
}

// Hook for creating announcement
export function useCreateAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateAnnouncementRequest) => announcementApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
    },
  });
}

// Hook for updating announcement
export function useUpdateAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<CreateAnnouncementRequest> }) =>
      announcementApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
    },
  });
}

// Hook for deleting announcement
export function useDeleteAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => announcementApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
    },
  });
}
