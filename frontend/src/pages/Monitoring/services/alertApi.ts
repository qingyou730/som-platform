import api from '../../../api/client';

export interface Alert {
  id: number;
  name: string;
  status: 'firing' | 'acknowledged' | 'resolved';
  severity: 'critical' | 'warning' | 'info';
  labels: Record<string, string>;
  annotations: Record<string, string>;
  startsAt: string;
  acknowledgedBy?: number;
  acknowledgedAt?: string;
  resolvedAt?: string;
  fingerprint: string;
}

export interface AlertFilter {
  status?: 'firing' | 'acknowledged' | 'resolved';
  severity?: 'critical' | 'warning' | 'info';
}

export const alertApi = {
  getAlerts: async (filter?: AlertFilter): Promise<Alert[]> => {
    const params = new URLSearchParams();
    if (filter?.status) params.append('status', filter.status);
    if (filter?.severity) params.append('severity', filter.severity);

    const response = await api.get('/alerts', { params });
    return response.data.data;
  },

  getAlert: async (id: number): Promise<Alert> => {
    const response = await api.get(`/alerts/${id}`);
    return response.data.data;
  },

  updateAlertStatus: async (id: number, status: 'acknowledged' | 'resolved'): Promise<void> => {
    await api.put(`/alerts/${id}/status`, { status });
  },
};
