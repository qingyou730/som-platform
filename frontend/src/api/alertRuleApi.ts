import apiClient from './client';
import type {
  AlertRule,
  CreateAlertRuleRequest,
  UpdateAlertRuleRequest,
  PromQLValidationResult,
} from '../types/alertRule';

// AlertRule API client

export const alertRuleApi = {
  list: async (clusterId: number): Promise<AlertRule[]> => {
    const response = await apiClient.get('/alert-rules', {
      params: { clusterId },
    });
    return response.data.data;
  },

  get: async (id: number): Promise<AlertRule> => {
    const response = await apiClient.get(`/alert-rules/${id}`);
    return response.data.data;
  },

  create: async (data: CreateAlertRuleRequest): Promise<AlertRule> => {
    const response = await apiClient.post('/alert-rules', data);
    return response.data.data;
  },

  update: async (id: number, data: UpdateAlertRuleRequest): Promise<AlertRule> => {
    const response = await apiClient.put(`/alert-rules/${id}`, data);
    return response.data.data;
  },

  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`/alert-rules/${id}`);
  },

  validate: async (query: string, env: string): Promise<PromQLValidationResult> => {
    const response = await apiClient.get('/alert-rules/validate', {
      params: { query, env },
    });
    return response.data.data;
  },
};
