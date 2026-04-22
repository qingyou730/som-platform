import apiClient from '../../../api/client';

export interface MetricSummary {
  cpu: number;
  memory: number;
  disk: number;
  networkRx: number;
  networkTx: number;
}

export interface GrafanaConfig {
  url: string;
  dashboardUID: string;
}

export const monitoringApi = {
  getMetricSummary: async (env: 'dev' | 'staging' | 'prod'): Promise<MetricSummary> => {
    const response = await apiClient.get('/monitoring/metrics/summary', {
      params: { env },
    });
    return response.data.data;
  },

  queryPrometheus: async (query: string, env: 'dev' | 'staging' | 'prod') => {
    const response = await apiClient.get('/monitoring/query', {
      params: { query, env },
    });
    return response.data.data;
  },

  getGrafanaURL: async (dashboardUID: string, env: 'dev' | 'staging' | 'prod'): Promise<string> => {
    const response = await apiClient.get('/monitoring/grafana/url', {
      params: { dashboardUID, env },
    });
    return response.data.data;
  },
};