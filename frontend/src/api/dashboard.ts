import apiClient from './client';

export interface ExecutionStats {
  total: number;
  successRate: number;
}

export const dashboardApi = {
  getOnlineUsers: async (): Promise<number> => {
    try {
      const response = await apiClient.get('/dashboard/online-users');
      return response.data.data ?? 0;
    } catch {
      return 0;
    }
  },

  getActiveRoles: async (): Promise<number> => {
    try {
      const response = await apiClient.get('/dashboard/active-roles');
      return response.data.data ?? 0;
    } catch {
      return 0;
    }
  },

  getMonitoringNodes: async (): Promise<number> => {
    try {
      const response = await apiClient.get('/dashboard/monitoring-nodes');
      return response.data.data ?? 0;
    } catch {
      return 0;
    }
  },

  getExecutionStats: async (): Promise<ExecutionStats> => {
    try {
      const response = await apiClient.get('/dashboard/execution-stats');
      return response.data.data ?? { total: 0, successRate: 0 };
    } catch {
      return { total: 0, successRate: 0 };
    }
  },
};
