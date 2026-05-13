import apiClient from './client';

// ============ Types ============

export interface Credential {
  id: number;
  name: string;
  type: 'password' | 'private_key';
  username: string;
  createdAt: string;
  updatedAt: string;
}

export interface Host {
  id: number;
  name: string;
  hostname: string;
  port: number;
  tags: string[];
  defaultCredId?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Script {
  id: number;
  name: string;
  description: string;
  interpreter: 'bash' | 'sh' | 'python3';
  size: number;
  createdAt: string;
  updatedAt: string;
}

export interface Execution {
  id: number;
  executionId: string;
  scriptId: number;
  scriptName?: string;
  hosts: number[];
  hostNames?: string[];
  status: 'pending' | 'running' | 'success' | 'failed' | 'partial' | 'cancelled';
  mode: 'serial' | 'parallel';
  createdBy: number;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  outputSummary?: string;
}

export interface HostExecution {
  id: number;
  executionId: string;
  hostId: number;
  hostName?: string;
  status: 'pending' | 'running' | 'success' | 'failed' | 'cancelled';
  output?: string;
  errorMsg?: string;
  startedAt?: string;
  finishedAt?: string;
  exitCode?: number;
}

export interface ExecutionDetail {
  execution: Execution;
  hostExecutions: HostExecution[];
}

export interface CreateCredentialRequest {
  name: string;
  type: 'password' | 'private_key';
  username: string;
  password?: string;
  privateKey?: string;
}

export interface CreateHostRequest {
  name: string;
  hostname: string;
  port?: number;
  tags?: string[];
  defaultCredId?: number;
}

export interface CreateScriptRequest {
  name: string;
  description?: string;
  interpreter: 'bash' | 'sh' | 'python3';
  content: string;
}

export interface SubmitExecutionRequest {
  scriptId: number;
  hostIds: number[];
  mode: 'serial' | 'parallel';
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

// ============ Credential API ============

export const credentialApi = {
  list: async (page = 1, pageSize = 20, name?: string): Promise<PaginatedResponse<Credential>> => {
    const params: Record<string, unknown> = { page, pageSize };
    if (name) {
      params.name = name;
    }
    const response = await apiClient.get('/credentials', { params });
    return response.data.data;
  },

  get: async (id: number): Promise<Credential> => {
    const response = await apiClient.get(`/credentials/${id}`);
    return response.data.data;
  },

  create: async (data: CreateCredentialRequest): Promise<Credential> => {
    const payload: Record<string, unknown> = {
      name: data.name,
      type: data.type,
      username: data.username,
    };
    if (data.type === 'password' && data.password) {
      payload.password = data.password;
    } else if (data.type === 'private_key' && data.privateKey) {
      payload.privateKey = data.privateKey;
    }
    const response = await apiClient.post('/credentials', payload);
    return response.data.data;
  },

  update: async (id: number, data: Partial<CreateCredentialRequest>): Promise<void> => {
    const payload: Record<string, unknown> = { ...data };
    await apiClient.put(`/credentials/${id}`, payload);
  },

  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`/credentials/${id}`);
  },
};

// ============ Host API ============

export const hostApi = {
  list: async (page = 1, pageSize = 20, tags?: string[], name?: string): Promise<PaginatedResponse<Host>> => {
    const params: Record<string, unknown> = { page, pageSize };
    if (tags && tags.length > 0) {
      params.tags = tags.join(',');
    }
    if (name) {
      params.name = name;
    }
    const response = await apiClient.get('/hosts', { params });
    return response.data.data;
  },

  get: async (id: number): Promise<Host> => {
    const response = await apiClient.get(`/hosts/${id}`);
    return response.data.data;
  },

  create: async (data: CreateHostRequest): Promise<Host> => {
    const response = await apiClient.post('/hosts', data);
    return response.data.data;
  },

  update: async (id: number, data: Partial<CreateHostRequest>): Promise<void> => {
    await apiClient.put(`/hosts/${id}`, data);
  },

  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`/hosts/${id}`);
  },

  testConnection: async (id: number): Promise<{ success: boolean; error?: string }> => {
    const response = await apiClient.post(`/hosts/${id}/test`);
    const data = response.data.data;
    return { success: data.Success, error: data.Error };
  },
};

// ============ Script API ============

export const scriptApi = {
  list: async (page = 1, pageSize = 20, interpreter?: string, name?: string): Promise<PaginatedResponse<Script>> => {
    const params: Record<string, unknown> = { page, pageSize };
    if (interpreter) {
      params.interpreter = interpreter;
    }
    if (name) {
      params.name = name;
    }
    const response = await apiClient.get('/scripts', { params });
    return response.data.data;
  },

  get: async (id: number): Promise<Script & { content: string }> => {
    const response = await apiClient.get(`/scripts/${id}`);
    return response.data.data;
  },

  create: async (data: CreateScriptRequest): Promise<Script> => {
    const response = await apiClient.post('/scripts', data);
    return response.data.data;
  },

  update: async (id: number, data: Partial<CreateScriptRequest>): Promise<void> => {
    await apiClient.put(`/scripts/${id}`, data);
  },

  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`/scripts/${id}`);
  },
};

// ============ Execution API ============

export interface ExecutionFilters {
  rangeStart?: string;  // ISO 8601
  rangeEnd?: string;    // ISO 8601
  statuses?: string[];  // e.g., ['pending', 'running']
  scriptIds?: number[];
  hostIds?: number[];
}

export const executionApi = {
  list: async (
    page = 1,
    pageSize = 20,
    filters?: ExecutionFilters
  ): Promise<PaginatedResponse<Execution>> => {
    const params: Record<string, unknown> = { page, pageSize };
    if (filters?.rangeStart) params.rangeStart = filters.rangeStart;
    if (filters?.rangeEnd) params.rangeEnd = filters.rangeEnd;
    if (filters?.statuses?.length) params.statuses = filters.statuses.join(',');
    if (filters?.scriptIds?.length) params.scriptIds = filters.scriptIds.join(',');
    if (filters?.hostIds?.length) params.hostIds = filters.hostIds.join(',');
    const response = await apiClient.get('/executions', { params });
    return response.data.data;
  },

  get: async (executionId: string): Promise<ExecutionDetail> => {
    const response = await apiClient.get(`/executions/${executionId}`);
    return response.data.data;
  },

  submit: async (data: SubmitExecutionRequest): Promise<{ executionId: string }> => {
    const response = await apiClient.post('/executions', data, {
      headers: { 'Accept': 'application/json' },
    });
    return response.data.data;
  },

  cancel: async (executionId: string): Promise<void> => {
    await apiClient.delete(`/executions/${executionId}`);
  },
};
