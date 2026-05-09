import apiClient from './client';

// ============ Types ============

export interface Cluster {
  id: number;
  name: string;
  labels: string[];
  server: string;
  status: 'pending' | 'online' | 'offline';
  createdBy: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateClusterRequest {
  name: string;
  labels?: string[];
  kubeconfig: string;
}

export interface UpdateClusterRequest {
  name?: string;
  labels?: string[];
}

export interface HealthResult {
  status: 'online' | 'offline';
  error?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

// ============ K8s Workload Types ============

export interface NodeInfo {
  name: string;
  status: 'Ready' | 'NotReady' | 'Unknown';
  roles: string[];
  cpu: string;
  memory: string;
  age: string;
}

export interface PodInfo {
  name: string;
  namespace: string;
  status: 'Running' | 'Pending' | 'Succeeded' | 'Failed' | 'Unknown';
  restartCount: number;
  age: string;
}

export interface DeploymentInfo {
  name: string;
  namespace: string;
  replicas: number;
  availableReplicas: number;
  status: 'Available' | 'Progressing' | 'ReplicaFailure' | 'Unknown';
  age: string;
}

export interface ServiceInfo {
  name: string;
  namespace: string;
  type: 'ClusterIP' | 'NodePort' | 'LoadBalancer';
  clusterIP: string;
  ports: string;
}

export interface ConfigMapInfo {
  name: string;
  namespace: string;
  keysCount: number;
  age: string;
}

export interface SecretInfo {
  name: string;
  namespace: string;
  type: string;
  keysCount: number;
  age: string;
}

export interface ClusterOverview {
  nodeCount: number;
  namespaceCount: number;
  totalPods: number;
  runningPods: number;
  failedPods: number;
  pendingPods: number;
}

export interface ListPodsResponse {
  items: PodInfo[];
  continue?: string;
}

export interface ListResponse<T> {
  items: T[];
  continue?: string;
  remainingItemCount?: number;
}

// ============ Cluster API ============

export const clusterApi = {
  list: async (page = 1, pageSize = 20): Promise<PaginatedResponse<Cluster>> => {
    const response = await apiClient.get('/clusters', {
      params: { page, pageSize },
    });
    return response.data.data;
  },

  get: async (id: number): Promise<Cluster> => {
    const response = await apiClient.get(`/clusters/${id}`);
    return response.data.data;
  },

  create: async (data: CreateClusterRequest): Promise<Cluster> => {
    const response = await apiClient.post('/clusters', data);
    return response.data.data;
  },

  update: async (id: number, data: UpdateClusterRequest): Promise<void> => {
    await apiClient.put(`/clusters/${id}`, data);
  },

  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`/clusters/${id}`);
  },

  testConnection: async (id: number): Promise<HealthResult> => {
    const response = await apiClient.post(`/clusters/${id}/test`);
    return response.data.data;
  },

  testKubeconfig: async (kubeconfig: string): Promise<HealthResult> => {
    const response = await apiClient.post('/clusters/test-kubeconfig', { kubeconfig });
    return response.data.data;
  },
};

// ============ Overview API ============
export interface ClusterOverviewResponse {
  apiServerVersion: string;
  nodeCount: number;
  namespaceCount: number;
  totalPods: number;
  runningPods: number;
  failedPods: number;
  pendingPods: number;
}

export interface NodeResponse {
  name: string;
  status: string;
  roles: string[];
  cpu: string;
  memory: string;
  age: string;
  version: string;
  osImage: string;
}

// ============ Pod API ============
export interface PodResponse {
  name: string;
  namespace: string;
  status: string;
  restartCount: number;
  age: string;
  cpuRequest: string;
  cpuLimit: string;
  memoryRequest: string;
  memoryLimit: string;
  nodeName: string;
  podIP: string;
  containers: string[];
}

export interface PodListResponse {
  items: PodResponse[];
  continue?: string;
  remainingItemCount?: number;
}

export interface PodDetailResponse {
  pod: any;
  events: any[];
}

// ============ Deployment API ============
export interface DeploymentResponse {
  name: string;
  namespace: string;
  replicas: number;
  availableReplicas: number;
  readyReplicas: number;
  status: string;
  age: string;
}

export interface DeploymentDetailResponse {
  deployment: any;
}

// ============ Service API ============
export interface ServiceResponse {
  name: string;
  namespace: string;
  type: string;
  clusterIP: string;
  ports: Array<{ name?: string; port: number; targetPort: string; protocol: string }>;
  selector?: Record<string, string>;
}

// ============ ConfigMap/Secret API ============
export interface ConfigMapResponse {
  name: string;
  namespace: string;
  age: string;
  keysCount: number;
}

export interface SecretResponse {
  name: string;
  namespace: string;
  type: string;
  age: string;
  keysCount: number;
}

// ============ HPA API ============
export interface HPAResponse {
  name: string;
  namespace: string;
  minReplicas: number | null;
  maxReplicas: number;
  currentReplicas: number;
  desiredReplicas: number;
  targetCPUPercent?: number;
  targetMemoryPercent?: number;
  age: string;
}

export interface HPADetailResponse extends HPAResponse {
  scaleTargetRef: { kind: string; name: string; apiVersion: string };
  conditions: Array<{ type: string; status: string; lastTransitionTime: string; reason: string; message: string }>;
  events: Array<{ type: string; reason: string; message: string; timestamp: string; from: string }>;
}

export interface UpdateHPARequest {
  minReplicas?: number;
  maxReplicas?: number;
  targetCPUPercent?: number;
  targetMemoryPercent?: number;
}

// ============ K8s Workload API ============

export const k8sApi = {
  // Overview
  getClusterOverview: async (clusterId: number): Promise<ClusterOverviewResponse> => {
    const response = await apiClient.get(`/k8s/clusters/${clusterId}/overview`);
    return response.data.data;
  },

  listNodes: async (clusterId: number): Promise<NodeResponse[]> => {
    const response = await apiClient.get(`/k8s/clusters/${clusterId}/nodes`);
    return response.data.data;
  },

  listNamespaces: async (clusterId: number): Promise<string[]> => {
    const response = await apiClient.get(`/k8s/clusters/${clusterId}/namespaces`);
    const data = response.data.data;
    // Handle array of NamespaceResponse objects: extract name field
    if (Array.isArray(data) && data.length > 0 && typeof data[0] === 'object') {
      return data.map((ns: { name: string }) => ns.name);
    }
    return data || [];
  },

  // Pods
  listPods: async (clusterId: number, namespace: string, options?: { limit?: number; continueToken?: string; fieldSelector?: string; labelSelector?: string }): Promise<PodListResponse> => {
    const params = new URLSearchParams();
    if (options?.limit) params.set('limit', String(options.limit));
    if (options?.continueToken) params.set('continue', options.continueToken);
    if (options?.fieldSelector) params.set('fieldSelector', options.fieldSelector);
    if (options?.labelSelector) params.set('labelSelector', options.labelSelector);
    const response = await apiClient.get(`/k8s/clusters/${clusterId}/namespaces/${namespace}/pods`, { params });
    return response.data.data;
  },

  getPod: async (clusterId: number, namespace: string, pod: string): Promise<PodDetailResponse> => {
    const response = await apiClient.get(`/k8s/clusters/${clusterId}/namespaces/${namespace}/pods/${pod}`);
    return response.data.data;
  },

  // Deployments
  listDeployments: async (
    clusterId: number,
    namespace: string,
    options?: { limit?: number; continueToken?: string; fieldSelector?: string; labelSelector?: string }
  ): Promise<ListResponse<DeploymentResponse>> => {
    const params = new URLSearchParams();
    if (options?.limit) params.set('limit', String(options.limit));
    if (options?.continueToken) params.set('continue', options.continueToken);
    if (options?.fieldSelector) params.set('fieldSelector', options.fieldSelector);
    if (options?.labelSelector) params.set('labelSelector', options.labelSelector);
    const response = await apiClient.get(`/k8s/clusters/${clusterId}/namespaces/${namespace}/deployments`, { params });
    return response.data.data;
  },

  getDeployment: async (clusterId: number, namespace: string, name: string): Promise<DeploymentDetailResponse> => {
    const response = await apiClient.get(`/k8s/clusters/${clusterId}/namespaces/${namespace}/deployments/${name}`);
    return response.data.data;
  },

  updateDeployment: async (
    clusterId: number,
    namespace: string,
    name: string,
    data: { replicas?: number; mode?: 'scale' | 'restart-fast' | 'restart-rolling'; resourceVersion?: string }
  ): Promise<DeploymentDetailResponse> => {
    const response = await apiClient.patch(`/k8s/clusters/${clusterId}/namespaces/${namespace}/deployments/${name}`, data);
    return response.data.data;
  },

  deleteDeployment: async (clusterId: number, namespace: string, name: string): Promise<void> => {
    await apiClient.delete(`/k8s/clusters/${clusterId}/namespaces/${namespace}/deployments/${name}`);
  },

  deletePod: async (clusterId: number, namespace: string, podName: string): Promise<void> => {
    await apiClient.delete(`/k8s/clusters/${clusterId}/namespaces/${namespace}/pods/${podName}`);
  },

  deleteService: async (clusterId: number, namespace: string, svcName: string): Promise<void> => {
    await apiClient.delete(`/k8s/clusters/${clusterId}/namespaces/${namespace}/services/${svcName}`);
  },

  countDeploymentPods: async (clusterId: number, namespace: string, deploymentName: string): Promise<number> => {
    const response = await apiClient.get(`/k8s/clusters/${clusterId}/namespaces/${namespace}/pods`, {
      params: {
        fieldSelector: `metadata.ownerReferences.name=${deploymentName},metadata.ownerReferences.kind=Deployment`,
        limit: 100,
      },
    });
    const data = response.data.data;
    return data?.items?.length || 0;
  },

  // Services
  listServices: async (
    clusterId: number,
    namespace: string,
    options?: { limit?: number; continueToken?: string }
  ): Promise<ListResponse<ServiceResponse>> => {
    const params = new URLSearchParams();
    if (options?.limit) params.set('limit', String(options.limit));
    if (options?.continueToken) params.set('continue', options.continueToken);
    const response = await apiClient.get(`/k8s/clusters/${clusterId}/namespaces/${namespace}/services`, { params });
    return response.data.data;
  },

  getService: async (clusterId: number, namespace: string, name: string): Promise<{ service: any }> => {
    const response = await apiClient.get(`/k8s/clusters/${clusterId}/namespaces/${namespace}/services/${name}`);
    return response.data.data;
  },

  // ConfigMaps/Secrets
  listConfigMaps: async (
    clusterId: number,
    namespace: string,
    options?: { limit?: number; continueToken?: string }
  ): Promise<ListResponse<ConfigMapResponse>> => {
    const params = new URLSearchParams();
    if (options?.limit) params.set('limit', String(options.limit));
    if (options?.continueToken) params.set('continue', options.continueToken);
    const response = await apiClient.get(`/k8s/clusters/${clusterId}/namespaces/${namespace}/configmaps`, { params });
    return response.data.data;
  },

  listSecrets: async (
    clusterId: number,
    namespace: string,
    options?: { limit?: number; continueToken?: string }
  ): Promise<ListResponse<SecretResponse>> => {
    const params = new URLSearchParams();
    if (options?.limit) params.set('limit', String(options.limit));
    if (options?.continueToken) params.set('continue', options.continueToken);
    const response = await apiClient.get(`/k8s/clusters/${clusterId}/namespaces/${namespace}/secrets`, { params });
    return response.data.data;
  },

  // HPA
  listHPAs: async (
    clusterId: number,
    options?: { limit?: number; continueToken?: string; namespace?: string }
  ): Promise<ListResponse<HPAResponse>> => {
    const params = new URLSearchParams();
    if (options?.limit) params.set('limit', String(options.limit));
    if (options?.continueToken) params.set('continue', options.continueToken);
    if (options?.namespace) params.set('namespace', options.namespace);
    const response = await apiClient.get(`/k8s/clusters/${clusterId}/hpas`, { params });
    return response.data.data;
  },

  getHPA: async (clusterId: number, namespace: string, name: string): Promise<HPADetailResponse> => {
    const response = await apiClient.get(`/k8s/clusters/${clusterId}/namespaces/${namespace}/hpas/${name}`);
    return response.data.data;
  },

  updateHPA: async (clusterId: number, namespace: string, name: string, data: UpdateHPARequest): Promise<HPAResponse> => {
    const response = await apiClient.patch(`/k8s/clusters/${clusterId}/namespaces/${namespace}/hpas/${name}`, data);
    return response.data.data;
  },

  // Log streaming (SSE)
  getPodLogsStreamUrl: (clusterId: number, namespace: string, pod: string, params?: { container?: string; tailLines?: number; sinceSeconds?: number }): string => {
    const queryParams = new URLSearchParams();
    if (params?.container) queryParams.set('container', params.container);
    if (params?.tailLines) queryParams.set('tailLines', String(params.tailLines));
    if (params?.sinceSeconds) queryParams.set('sinceSeconds', String(params.sinceSeconds));
    return `/api/v1/k8s/clusters/${clusterId}/namespaces/${namespace}/pods/${pod}/logs/stream?${queryParams.toString()}`;
  },
};
