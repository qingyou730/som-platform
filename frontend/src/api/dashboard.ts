import apiClient from './client';

export interface ExecutionStats {
  total: number;
  successRate: number;
}

export const dashboardApi = {
  getOnlineUsers: async (): Promise<number> => {
    const response = await apiClient.get('/dashboard/online-users');
    return response.data.data;
  },

  getActiveRoles: async (): Promise<number> => {
    const response = await apiClient.get('/dashboard/active-roles');
    return response.data.data;
  },

  getMonitoringNodes: async (): Promise<number> => {
    const response = await apiClient.get('/dashboard/monitoring-nodes');
    return response.data.data;
  },

  getExecutionStats: async (): Promise<ExecutionStats> => {
    const response = await apiClient.get('/dashboard/execution-stats');
    return response.data.data;
  },
};
