import apiClient from '../../../api/client';

export interface Server {
  id: number;
  hostname: string;
  ip: string;
  status: 'online' | 'offline' | 'maintenance';
  idc?: string;
  cpuCores?: number;
  memoryGb?: number;
  diskGb?: number;
  os?: string;
  tags: string[];
  services?: Service[];
  createdAt: string;
}

export interface Service {
  id: number;
  name: string;
  type: 'web' | 'database' | 'cache' | 'queue' | 'storage' | 'other';
  port?: number;
  status: 'running' | 'stopped' | 'warning' | 'unknown';
  version?: string;
  serverId?: number;
  server?: Server;
  tags: string[];
  metadata?: Record<string, string>;
}

export interface AssetTag {
  id: number;
  name: string;
  color: string;
}

export interface ServerFilter {
  status?: Server['status'];
  tag?: string;
}

export interface ServiceFilter {
  status?: Service['status'];
  type?: Service['type'];
}

export const serverApi = {
  list: async (filter?: ServerFilter): Promise<Server[]> => {
    const params = new URLSearchParams();
    if (filter?.status) params.append('status', filter.status);
    if (filter?.tag) params.append('tag', filter.tag);
    const response = await apiClient.get('/assets/servers', { params });
    return response.data.data;
  },

  get: async (id: number): Promise<Server> => {
    const response = await apiClient.get(`/assets/servers/${id}`);
    return response.data.data;
  },

  create: async (data: Partial<Server>): Promise<Server> => {
    const response = await apiClient.post('/assets/servers', data);
    return response.data.data;
  },

  update: async (id: number, data: Partial<Server>): Promise<void> => {
    await apiClient.put(`/assets/servers/${id}`, data);
  },

  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`/assets/servers/${id}`);
  },
};

export const serviceApi = {
  list: async (filter?: ServiceFilter): Promise<Service[]> => {
    const params = new URLSearchParams();
    if (filter?.status) params.append('status', filter.status);
    if (filter?.type) params.append('type', filter.type);
    const response = await apiClient.get('/assets/services', { params });
    return response.data.data;
  },

  get: async (id: number): Promise<Service> => {
    const response = await apiClient.get(`/assets/services/${id}`);
    return response.data.data;
  },

  create: async (data: Partial<Service>): Promise<Service> => {
    const response = await apiClient.post('/assets/services', data);
    return response.data.data;
  },

  update: async (id: number, data: Partial<Service>): Promise<void> => {
    await apiClient.put(`/assets/services/${id}`, data);
  },

  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`/assets/services/${id}`);
  },
};

export const tagApi = {
  list: async (): Promise<AssetTag[]> => {
    const response = await apiClient.get('/assets/tags');
    return response.data.data;
  },

  create: async (data: Partial<AssetTag>): Promise<AssetTag> => {
    const response = await apiClient.post('/assets/tags', data);
    return response.data.data;
  },

  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`/assets/tags/${id}`);
  },
};