import apiClient from './client';

// ========================
// Types
// ========================

export interface CIModel {
  id?: number;
  name: string;
  displayName: string;
  description?: string;
  icon?: string;
  isBuiltin?: boolean;
  creator?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CIAttribute {
  id?: number;
  modelId: number;
  name: string;
  displayName: string;
  fieldType: 'string' | 'int' | 'float' | 'bool' | 'date' | 'enum' | 'textarea' | 'json';
  isRequired?: boolean;
  isUnique?: boolean;
  isSearchable?: boolean;
  defaultValue?: string;
  enumValues?: { options: string[] };
  sortOrder?: number;
  isSystem?: boolean;
}

export interface CIRelationType {
  id?: number;
  name: string;
  displayName: string;
  srcModelId?: number | null;
  dstModelId?: number | null;
  srcLabel?: string;
  dstLabel?: string;
}

export interface CIInstance {
  id?: number;
  modelId: number;
  name: string;
  status?: 'normal' | 'maintenance' | 'offline' | 'unknown';
  labels?: Record<string, string>;
  attrs?: Record<string, any>;
  belongsTo?: string;
  creator?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CIRelation {
  id?: number;
  relationTypeId: number;
  srcInstanceId: number;
  dstInstanceId: number;
  direction?: 'directed' | 'bidirectional';
  meta?: Record<string, any>;
}

export interface BizTopology {
  id?: number;
  parentId?: number | null;
  name: string;
  level: 'business' | 'app' | 'module' | 'cluster';
  description?: string;
  sortOrder?: number;
  children?: BizTopology[];
}

export interface ChangeRecord {
  id: number;
  operator: string;
  action: string;
  targetType: string;
  targetId: string;
  targetName: string;
  detail: Record<string, any>;
  createdAt: string;
}

export interface PaginatedResult<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
}

// ========================
// API
// ========================

export const cmdbApi = {
  // ---- Models ----
  listModels: async (): Promise<CIModel[]> => {
    const res = await apiClient.get('/cmdb/models');
    return res.data.data;
  },

  getModel: async (id: number): Promise<CIModel> => {
    const res = await apiClient.get(`/cmdb/models/${id}`);
    return res.data.data;
  },

  createModel: async (model: Partial<CIModel>): Promise<CIModel> => {
    const res = await apiClient.post('/cmdb/models', model);
    return res.data.data;
  },

  updateModel: async (id: number, updates: Partial<CIModel>): Promise<void> => {
    await apiClient.put(`/cmdb/models/${id}`, updates);
  },

  deleteModel: async (id: number): Promise<void> => {
    await apiClient.delete(`/cmdb/models/${id}`);
  },

  // ---- Attributes ----
  listAttributes: async (modelId: number): Promise<CIAttribute[]> => {
    const res = await apiClient.get('/cmdb/attributes', { params: { modelId } });
    return res.data.data;
  },

  createAttribute: async (attr: Partial<CIAttribute>): Promise<CIAttribute> => {
    const res = await apiClient.post('/cmdb/attributes', attr);
    return res.data.data;
  },

  updateAttribute: async (id: number, updates: Partial<CIAttribute>): Promise<void> => {
    await apiClient.put(`/cmdb/attributes/${id}`, updates);
  },

  deleteAttribute: async (id: number): Promise<void> => {
    await apiClient.delete(`/cmdb/attributes/${id}`);
  },

  // ---- Relation Types ----
  listRelationTypes: async (): Promise<CIRelationType[]> => {
    const res = await apiClient.get('/cmdb/relation-types');
    return res.data.data;
  },

  createRelationType: async (rt: Partial<CIRelationType>): Promise<CIRelationType> => {
    const res = await apiClient.post('/cmdb/relation-types', rt);
    return res.data.data;
  },

  updateRelationType: async (id: number, updates: Partial<CIRelationType>): Promise<void> => {
    await apiClient.put(`/cmdb/relation-types/${id}`, updates);
  },

  // ---- Instances ----
  listInstances: async (params: {
    model?: number;
    status?: string;
    q?: string;
    belongsTo?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<CIInstance>> => {
    const res = await apiClient.get('/cmdb/instances', { params });
    return res.data.data;
  },

  getInstance: async (id: number): Promise<{ instance: CIInstance; relations: CIRelation[] }> => {
    const res = await apiClient.get(`/cmdb/instances/${id}`);
    return res.data.data;
  },

  createInstance: async (inst: Partial<CIInstance>): Promise<CIInstance> => {
    const res = await apiClient.post('/cmdb/instances', inst);
    return res.data.data;
  },

  updateInstance: async (id: number, updates: Partial<CIInstance>): Promise<void> => {
    await apiClient.put(`/cmdb/instances/${id}`, updates);
  },

  deleteInstance: async (id: number): Promise<void> => {
    await apiClient.delete(`/cmdb/instances/${id}`);
  },

  // ---- Relations ----
  listInstanceRelations: async (instanceId: number): Promise<CIRelation[]> => {
    const res = await apiClient.get(`/cmdb/instances/${instanceId}/relations`);
    return res.data.data;
  },

  createRelation: async (rel: Partial<CIRelation>): Promise<CIRelation> => {
    const res = await apiClient.post('/cmdb/relations', rel);
    return res.data.data;
  },

  deleteRelation: async (id: number): Promise<void> => {
    await apiClient.delete(`/cmdb/relations/${id}`);
  },

  // ---- Graph ----
  getInstanceGraph: async (instanceId: number): Promise<{ nodes: any[]; edges: any[] }> => {
    const res = await apiClient.get(`/cmdb/instances/${instanceId}/graph`);
    return res.data.data;
  },

  // ---- Topology ----
  getTopologyTree: async (): Promise<BizTopology[]> => {
    const res = await apiClient.get('/cmdb/topology');
    return res.data.data;
  },

  createTopologyNode: async (node: Partial<BizTopology>): Promise<BizTopology> => {
    const res = await apiClient.post('/cmdb/topology', node);
    return res.data.data;
  },

  updateTopologyNode: async (id: number, updates: Partial<BizTopology>): Promise<void> => {
    await apiClient.put(`/cmdb/topology/${id}`, updates);
  },

  deleteTopologyNode: async (id: number): Promise<void> => {
    await apiClient.delete(`/cmdb/topology/${id}`);
  },

  getTopologyInstances: async (topologyId: number): Promise<CIInstance[]> => {
    const res = await apiClient.get(`/cmdb/topology/${topologyId}/instances`);
    return res.data.data;
  },

  bindInstanceToTopology: async (instanceId: number, topologyId: number): Promise<void> => {
    await apiClient.post('/cmdb/topology/bind', { instanceId, topologyId });
  },

  unbindInstanceFromTopology: async (instanceId: number, topologyId: number): Promise<void> => {
    await apiClient.post('/cmdb/topology/unbind', { instanceId, topologyId });
  },

  // ---- Change Records ----
  listChangeRecords: async (params: {
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<ChangeRecord>> => {
    const res = await apiClient.get('/cmdb/changes', { params });
    return res.data.data;
  },

  getChangeRecord: async (id: number): Promise<{ record: ChangeRecord; items: any[] }> => {
    const res = await apiClient.get(`/cmdb/changes/${id}`);
    return res.data.data;
  },

  // ---- Discovery ----
  listDiscoverySources: async (): Promise<any[]> => {
    const res = await apiClient.get('/cmdb/discovery/sources');
    return res.data.data;
  },

  createDiscoverySource: async (src: any): Promise<any> => {
    const res = await apiClient.post('/cmdb/discovery/sources', src);
    return res.data.data;
  },

  deleteDiscoverySource: async (id: number): Promise<void> => {
    await apiClient.delete(`/cmdb/discovery/sources/${id}`);
  },

  syncDiscoverySource: async (id: number): Promise<any> => {
    const res = await apiClient.post(`/cmdb/discovery/sources/${id}/sync`);
    return res.data.data;
  },

  listDiscoveryHistory: async (sourceId?: number): Promise<any[]> => {
    const res = await apiClient.get('/cmdb/discovery/history', { params: { sourceId } });
    return res.data.data;
  },

  // ---- Search ----
  searchInstances: async (params: { model?: string; attr: string; q: string }): Promise<CIInstance[]> => {
    const res = await apiClient.get('/cmdb/search', { params });
    return res.data.data;
  },

  // ---- Stats ----
  getOverviewStats: async (): Promise<{
    totalInstances: number;
    totalModels: number;
    totalRelations: number;
    statusDistribution: { status: string; count: number }[];
    byModel: { modelId: number; modelName: string; count: number }[];
  }> => {
    const res = await apiClient.get('/cmdb/statistics/overview');
    return res.data.data;
  },

  // ---- Migration ----
  migrateServers: async (): Promise<{ count: number }> => {
    const res = await apiClient.post('/cmdb/migrate/servers');
    return res.data.data;
  },

  migrateServices: async (): Promise<{ count: number }> => {
    const res = await apiClient.post('/cmdb/migrate/services');
    return res.data.data;
  },
};
