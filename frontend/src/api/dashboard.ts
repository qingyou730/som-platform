import apiClient from './client';

export interface ExecutionStats {
  total: number;
  successRate: number;
}

export interface OnlineUser {
  id: number;
  username: string;
  email: string;
  roleName: string;
  lastSeen: number;
}

export interface ActiveRole {
  roleId: number;
  roleName: string;
  actionCount: number;
}

export interface ExecutionRecord {
  id: number;
  scriptName: string;
  status: string;
  triggeredBy: string;
  startedAt: string;
  duration: number;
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

  getOnlineUsersList: async (): Promise<OnlineUser[]> => {
    try {
      const response = await apiClient.get('/dashboard/online-users-list');
      return response.data.data ?? [];
    } catch {
      return [];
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

  getActiveRolesList: async (): Promise<ActiveRole[]> => {
    try {
      const response = await apiClient.get('/dashboard/active-roles-list');
      return response.data.data ?? [];
    } catch {
      return [];
    }
  },

  getExecutionsList: async (): Promise<ExecutionRecord[]> => {
    try {
      const response = await apiClient.get('/dashboard/executions-list');
      return response.data.data ?? [];
    } catch {
      return [];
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
