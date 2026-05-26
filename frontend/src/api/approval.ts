import apiClient from './client';
import type { Approval, ApprovalStatus } from '../types/approval';

export const approvalApi = {
  list: async (params?: {
    status?: ApprovalStatus;
    requesterId?: number;
    approverId?: number;
    page?: number;
    pageSize?: number;
  }): Promise<{ list: Approval[]; total: number }> => {
    const response = await apiClient.get('/approvals', { params });
    return response.data.data || { list: [], total: 0 };
  },

  get: async (id: number): Promise<Approval> => {
    const response = await apiClient.get(`/approvals/${id}`);
    return response.data.data;
  },

  approve: async (id: number, reason?: string): Promise<{ approvalId: number; status: ApprovalStatus }> => {
    const response = await apiClient.post(`/approvals/${id}/approve`, { reason });
    return response.data.data;
  },

  reject: async (id: number, reason: string): Promise<{ approvalId: number; status: ApprovalStatus }> => {
    const response = await apiClient.post(`/approvals/${id}/reject`, { reason });
    return response.data.data;
  },
};
