import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { announcementApi } from '../api/announcement';

// Hook for getting active announcements for current user (Dashboard banner)
export function useActiveAnnouncements() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['announcements', 'active'],
    queryFn: () => announcementApi.getActive(),
  });

  return {
    announcements: data || [],
    isLoading,
    error,
    refetch,
  };
}

// Hook for marking announcement as read (when user closes banner or acknowledges urgent modal)
// REVIEW FIX (HIGH): Idempotent - safe to call multiple times
export function useMarkAsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => announcementApi.markAsRead(id),
    onSuccess: () => {
      // Invalidate active announcements query to refresh banner
      queryClient.invalidateQueries({ queryKey: ['announcements', 'active'] });
    },
  });
}
