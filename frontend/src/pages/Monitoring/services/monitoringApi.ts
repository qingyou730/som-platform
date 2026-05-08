import apiClient from '../../../api/client';
import { prometheusConfigApi } from '../../../api/prometheusConfig';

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

// Default fallback URLs when no configuration is found
const DEFAULT_PROMETHEUS_URLS: Record<string, string> = {
  dev: 'http://prometheus-dev:9090',
  staging: 'http://prometheus-staging:9090',
  prod: 'http://prometheus:9090',
};

// Cache for Prometheus configs to avoid repeated API calls within same session
let configCache: { configs: import('../../../api/prometheusConfig').PrometheusConfig[] | null; timestamp: number } = {
  configs: null,
  timestamp: 0,
};

const CACHE_TTL = 30 * 1000; // 30 seconds

export const monitoringApi = {
  // Get Prometheus URL for a given environment from database config
  getPrometheusURL: async (env: 'dev' | 'staging' | 'prod'): Promise<string> => {
    const now = Date.now();
    if (!configCache.configs || now - configCache.timestamp > CACHE_TTL) {
      try {
        configCache.configs = await prometheusConfigApi.list();
        configCache.timestamp = now;
      } catch {
        configCache.configs = [];
        configCache.timestamp = now;
      }
    }
    const found = configCache.configs.find(c => c.environment === env);
    if (found) {
      return found.url;
    }
    return DEFAULT_PROMETHEUS_URLS[env] || DEFAULT_PROMETHEUS_URLS.prod;
  },

  getMetricSummary: async (env: 'dev' | 'staging' | 'prod', instance?: string): Promise<MetricSummary> => {
    const response = await apiClient.get('/monitoring/metrics/summary', {
      params: { env, instance: instance || undefined },
    });
    return response.data.data;
  },

  getInstances: async (env: 'dev' | 'staging' | 'prod'): Promise<string[]> => {
    const response = await apiClient.get('/monitoring/instances', {
      params: { env },
    });
    return response.data.data || [];
  },

  queryPrometheus: async (query: string, env: 'dev' | 'staging' | 'prod') => {
    const response = await apiClient.get('/monitoring/query', {
      params: { query, env },
    });
    return response.data.data;
  },

  getGrafanaURL: async (env: 'dev' | 'staging' | 'prod'): Promise<string> => {
    const configs = await prometheusConfigApi.list();
    const found = configs.find(c => c.environment === env);
    return found?.grafanaUrl || '';
  },
};