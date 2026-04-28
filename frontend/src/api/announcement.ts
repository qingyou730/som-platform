import apiClient from './client';

// Types
export interface Announcement {
  id: number;
  title: string;
  content: string;
  priority: 'normal' | 'high' | 'urgent';
  isPinned: boolean;
  startTime: string | null;
  expiredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAnnouncementRequest {
  title: string;
  content: string;
  priority: 'normal' | 'high' | 'urgent';
  isPinned?: boolean;
  startTime?: string; // RFC3339 UTC
  expiredAt?: string; // RFC3339 UTC
}

export interface PaginatedAnnouncements {
  list: Announcement[];
  total: number;
  page: number;
  pageSize: number;
}

// Announcement API
export const announcementApi = {
  // Get active announcements for current user (D-14: filtered by time, expiration, read status)
  getActive: async (): Promise<Announcement[]> => {
    const response = await apiClient.get('/announcements/active');
    return response.data.data;
  },

  // Mark announcement as read (D-15: called when user closes banner or acknowledges urgent modal)
  // REVIEW FIX (HIGH): Idempotent - safe to call multiple times
  markAsRead: async (id: number): Promise<void> => {
    await apiClient.post(`/announcements/${id}/read`);
  },

  // Admin endpoints
  list: async (page = 1, pageSize = 20): Promise<PaginatedAnnouncements> => {
    const response = await apiClient.get('/announcements', {
      params: { page, pageSize },
    });
    return response.data.data;
  },

  get: async (id: number): Promise<Announcement> => {
    const response = await apiClient.get(`/announcements/${id}`);
    return response.data.data;
  },

  create: async (data: CreateAnnouncementRequest): Promise<Announcement> => {
    const response = await apiClient.post('/announcements', data);
    return response.data.data;
  },

  update: async (id: number, data: Partial<CreateAnnouncementRequest>): Promise<void> => {
    await apiClient.put(`/announcements/${id}`, data);
  },

  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`/announcements/${id}`);
  },
};
