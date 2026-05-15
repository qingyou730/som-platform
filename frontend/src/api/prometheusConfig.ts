import apiClient from './client';

// Types
export interface PrometheusConfig {
  id: number;
  name: string;
  environment: 'dev' | 'staging' | 'prod';
  clusterId?: number;
  url: string;
  grafanaUrl?: string;
  description?: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePrometheusConfigRequest {
  name: string;
  environment: 'dev' | 'staging' | 'prod';
  clusterId?: number;
  url: string;
  grafanaUrl?: string;
  description?: string;
  isDefault?: boolean;
}

// Prometheus Config API
export const prometheusConfigApi = {
  list: async (): Promise<PrometheusConfig[]> => {
    const response = await apiClient.get('/monitoring/configs');
    return response.data.data;
  },

  get: async (id: number): Promise<PrometheusConfig> => {
    const response = await apiClient.get(`/monitoring/configs/${id}`);
    return response.data.data;
  },

  create: async (data: CreatePrometheusConfigRequest): Promise<void> => {
    await apiClient.post('/monitoring/configs', data);
  },

  update: async (id: number, data: Partial<CreatePrometheusConfigRequest>): Promise<void> => {
    await apiClient.put(`/monitoring/configs/${id}`, data);
  },

  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`/monitoring/configs/${id}`);
  },
};
