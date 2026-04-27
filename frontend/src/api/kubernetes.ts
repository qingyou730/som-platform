import apiClient from './client';

// ============ Types ============

export interface Cluster {
  id: number;
  name: string;
  labels: string[];
  server: string;
  status: 'pending' | 'online' | 'offline';
  createdBy: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateClusterRequest {
  name: string;
  labels?: string[];
  kubeconfig: string;
}

export interface UpdateClusterRequest {
  name?: string;
  labels?: string[];
}

export interface HealthResult {
  status: 'online' | 'offline';
  error?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

// ============ Cluster API ============

export const clusterApi = {
  list: async (page = 1, pageSize = 20): Promise<PaginatedResponse<Cluster>> => {
    const response = await apiClient.get('/clusters', {
      params: { page, pageSize },
    });
    return response.data.data;
  },

  get: async (id: number): Promise<Cluster> => {
    const response = await apiClient.get(`/clusters/${id}`);
    return response.data.data;
  },

  create: async (data: CreateClusterRequest): Promise<Cluster> => {
    const response = await apiClient.post('/clusters', data);
    return response.data.data;
  },

  update: async (id: number, data: UpdateClusterRequest): Promise<void> => {
    await apiClient.put(`/clusters/${id}`, data);
  },

  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`/clusters/${id}`);
  },

  testConnection: async (id: number): Promise<HealthResult> => {
    const response = await apiClient.post(`/clusters/${id}/test`);
    return response.data.data;
  },

  testKubeconfig: async (kubeconfig: string): Promise<HealthResult> => {
    const response = await apiClient.post('/clusters/test-kubeconfig', { kubeconfig });
    return response.data.data;
  },
};
