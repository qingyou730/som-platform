// Mock data for UI testing without a real K8s cluster

export const MOCK_CLUSTERS = [
  { id: 1, name: 'prod-cluster', labels: ['prod', 'us-east'], server: 'https://kube-api.prod.example.com', status: 'online' as const, createdBy: 1, createdAt: '2026-04-01T00:00:00Z', updatedAt: '2026-04-01T00:00:00Z' },
  { id: 2, name: 'dev-cluster', labels: ['dev'], server: 'https://kube-api.dev.example.com', status: 'online' as const, createdBy: 1, createdAt: '2026-04-15T00:00:00Z', updatedAt: '2026-04-15T00:00:00Z' },
];

export const MOCK_NAMESPACES = ['default', 'kube-system', 'production', 'staging', 'monitoring'];

export const MOCK_OVERVIEW = {
  apiServerVersion: 'v1.28.0',
  nodeCount: 5,
  namespaceCount: 12,
  totalPods: 87,
  runningPods: 82,
  failedPods: 2,
  pendingPods: 3,
};

export const MOCK_NODES = [
  { name: 'node-1', status: 'Ready', roles: ['control-plane', 'master'], cpu: '8', memory: '32Gi', age: '2026-01-15', version: 'v1.28.0', osImage: 'Ubuntu 22.04' },
  { name: 'node-2', status: 'Ready', roles: ['worker'], cpu: '16', memory: '64Gi', age: '2026-01-15', version: 'v1.28.0', osImage: 'Ubuntu 22.04' },
  { name: 'node-3', status: 'Ready', roles: ['worker'], cpu: '16', memory: '64Gi', age: '2026-01-15', version: 'v1.28.0', osImage: 'Ubuntu 22.04' },
  { name: 'node-4', status: 'NotReady', roles: ['worker'], cpu: '8', memory: '32Gi', age: '2026-03-01', version: 'v1.28.0', osImage: 'Ubuntu 22.04' },
];

export const MOCK_PODS = [
  { name: 'nginx-deployment-7fb96c846b-abc12', namespace: 'default', status: 'Running' as const, restartCount: 0, age: '2026-04-20', cpuRequest: '100m', cpuLimit: '500m', memoryRequest: '128Mi', memoryLimit: '512Mi', nodeName: 'node-2', podIP: '10.244.1.15', containers: ['nginx'] },
  { name: 'redis-master-0', namespace: 'default', status: 'Running' as const, restartCount: 0, age: '2026-04-15', cpuRequest: '100m', cpuLimit: '200m', memoryRequest: '256Mi', memoryLimit: '512Mi', nodeName: 'node-3', podIP: '10.244.2.10', containers: ['redis'] },
  { name: 'api-gateway-5f9d8c4b7-xyz34', namespace: 'production', status: 'Running' as const, restartCount: 2, age: '2026-04-18', cpuRequest: '200m', cpuLimit: '1000m', memoryRequest: '512Mi', memoryLimit: '1Gi', nodeName: 'node-2', podIP: '10.244.1.20', containers: ['api-gateway'] },
  { name: 'worker-queue-3c4d5e6f8-abcd', namespace: 'production', status: 'Pending' as const, restartCount: 0, age: '2026-04-25', cpuRequest: '500m', cpuLimit: '2000m', memoryRequest: '1Gi', memoryLimit: '2Gi', nodeName: 'node-2', podIP: '10.244.1.25', containers: ['worker'] },
  { name: 'logs-collector-1a2b3c4d5-efgh', namespace: 'monitoring', status: 'Failed' as const, restartCount: 5, age: '2026-04-10', cpuRequest: '50m', cpuLimit: '200m', memoryRequest: '128Mi', memoryLimit: '256Mi', nodeName: 'node-4', podIP: '10.244.3.5', containers: ['collector'] },
  { name: 'scheduler-0', namespace: 'kube-system', status: 'Running' as const, restartCount: 0, age: '2026-01-15', cpuRequest: '100m', cpuLimit: '300m', memoryRequest: '256Mi', memoryLimit: '512Mi', nodeName: 'node-1', podIP: '10.244.0.1', containers: ['scheduler'] },
];

export const MOCK_DEPLOYMENTS = [
  { name: 'nginx-deployment', namespace: 'default', replicas: 3, availableReplicas: 3, readyReplicas: 3, status: 'Available', age: '2026-04-20' },
  { name: 'api-gateway', namespace: 'production', replicas: 2, availableReplicas: 2, readyReplicas: 2, status: 'Available', age: '2026-04-18' },
  { name: 'worker-queue', namespace: 'production', replicas: 4, availableReplicas: 3, readyReplicas: 3, status: 'Progressing', age: '2026-04-25' },
  { name: 'redis-master', namespace: 'default', replicas: 1, availableReplicas: 1, readyReplicas: 1, status: 'Available', age: '2026-04-15' },
];

export const MOCK_SERVICES = [
  { name: 'nginx-service', namespace: 'default', type: 'LoadBalancer' as const, clusterIP: '10.96.0.100', ports: [{ name: 'http', port: 80, targetPort: '80', protocol: 'TCP' }, { name: 'https', port: 443, targetPort: '443', protocol: 'TCP' }], selector: { app: 'nginx' } },
  { name: 'redis-master', namespace: 'default', type: 'ClusterIP' as const, clusterIP: '10.96.0.50', ports: [{ name: 'redis', port: 6379, targetPort: '6379', protocol: 'TCP' }], selector: { app: 'redis' } },
  { name: 'api-gateway', namespace: 'production', type: 'NodePort' as const, clusterIP: '10.96.0.80', ports: [{ name: 'http', port: 8080, targetPort: '8080', protocol: 'TCP' }], selector: { app: 'api-gateway' } },
];

export const MOCK_CONFIGMAPS = [
  { name: 'nginx-config', namespace: 'default', age: '2026-04-20', keysCount: 3 },
  { name: 'app-settings', namespace: 'production', age: '2026-04-18', keysCount: 5 },
  { name: 'feature-flags', namespace: 'production', age: '2026-04-15', keysCount: 12 },
];

export const MOCK_SECRETS = [
  { name: 'redis-auth', namespace: 'default', type: 'Opaque', age: '2026-04-15', keysCount: 1 },
  { name: 'tls-cert', namespace: 'production', type: 'kubernetes.io/tls', age: '2026-04-10', keysCount: 2 },
  { name: 'registry-pull-secret', namespace: 'default', type: 'kubernetes.io/dockerconfigjson', age: '2026-04-01', keysCount: 1 },
];

export const MOCK_HPAS = [
  { name: 'nginx-hpa', namespace: 'default', minReplicas: 2, maxReplicas: 10, currentReplicas: 3, desiredReplicas: 3, targetCPUPercent: 70, targetMemoryPercent: undefined, age: '2026-04-20' },
  { name: 'api-gateway-hpa', namespace: 'production', minReplicas: 2, maxReplicas: 8, currentReplicas: 4, desiredReplicas: 4, targetCPUPercent: 60, targetMemoryPercent: 80, age: '2026-04-18' },
  { name: 'worker-queue-hpa', namespace: 'production', minReplicas: 1, maxReplicas: 20, currentReplicas: 6, desiredReplicas: 6, targetCPUPercent: 50, targetMemoryPercent: undefined, age: '2026-04-25' },
];

export const MOCK_HPA_DETAIL = {
  name: 'nginx-hpa',
  namespace: 'default',
  minReplicas: 2,
  maxReplicas: 10,
  currentReplicas: 3,
  desiredReplicas: 3,
  targetCPUPercent: 70,
  targetMemoryPercent: undefined,
  age: '2026-04-20',
  scaleTargetRef: { kind: 'Deployment', name: 'nginx-deployment', apiVersion: 'apps/v1' },
  conditions: [
    { type: 'ScalingActive', status: 'True', lastTransitionTime: '2026-04-20T10:00:00Z', reason: 'ValidMetric', message: 'the HPA is able to scale correctly' },
    { type: 'ScalingLimited', status: 'False', lastTransitionTime: '2026-04-20T10:00:00Z', reason: 'DesiredWithinRange', message: 'the desired count is within the acceptable range' },
  ],
  events: [
    { type: 'Normal', reason: 'SuccessfulRescale', message: 'New size: 3', timestamp: '2026-04-20T10:00:00Z', from: 'nginx-hpa' },
    { type: 'Normal', reason: 'SuccessfulRescale', message: 'New size: 2', timestamp: '2026-04-18T15:30:00Z', from: 'nginx-hpa' },
  ],
};

export const MOCK_POD_DETAIL = {
  pod: {
    name: 'nginx-deployment-7fb96c846b-abc12',
    namespace: 'default',
    status: 'Running',
    nodeName: 'node-2',
    podIP: '10.244.1.15',
    containers: [
      { name: 'nginx', image: 'nginx:1.25', ready: true, restartCount: 0 },
    ],
    labels: { app: 'nginx', version: 'v1' },
    annotations: { 'kubectl.kubernetes.io/restartedAt': '2026-04-20T00:00:00Z' },
  },
  events: [
    { type: 'Normal', reason: 'Scheduled', message: 'Successfully assigned default/nginx-deployment-7fb96c846b-abc12 to node-2', lastTimestamp: '2026-04-20T00:00:01Z' },
    { type: 'Normal', reason: 'Pulled', message: 'Container image "nginx:1.25" already present on machine', lastTimestamp: '2026-04-20T00:00:02Z' },
    { type: 'Normal', reason: 'Created', message: 'Created container nginx', lastTimestamp: '2026-04-20T00:00:03Z' },
    { type: 'Normal', reason: 'Started', message: 'Started container nginx', lastTimestamp: '2026-04-20T00:00:04Z' },
  ],
};
