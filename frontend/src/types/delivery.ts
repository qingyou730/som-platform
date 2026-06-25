export type DeliveryEnvironmentType = 'uat' | 'prod';
export type DeliveryEnvironmentBootstrapStatus = 'pending' | 'mr_created' | 'merged' | 'synced' | 'failed';
export type DeliveryEnvironmentLifecycleStatus = 'active' | 'decommissioning' | 'decommission_mr_merged' | 'archived';
export type DeliveryProjectStatus = 'active' | 'disabled';
export type DeliveryProjectBootstrapStatus = 'pending' | 'mr_created' | 'merged' | 'failed';
export type DeliveryClusterStatus = 'pending' | 'ready' | 'error';
export type DeliveryClusterAccessMode = 'register' | 'existing' | 'in_cluster';
export type DeliveryAppStatus = 'draft' | 'active' | 'disabled' | 'decommissioning' | 'archived';

export type DeliveryReleaseStatus =
  | 'draft'
  | 'pending_approval'
  | 'rejected'
  | 'approved'
  | 'mr_created'
  | 'conflict'
  | 'merged'
  | 'sync_pending'
  | 'syncing'
  | 'rollout_running'
  | 'waiting_promote'
  | 'succeeded'
  | 'failed'
  | 'aborted'
  | 'rolled_back';

export type DeliveryApprovalDecision = 'pending' | 'approved' | 'rejected';
export type DeliveryRuntimeApprovalStage = 'promote' | 'promote_full' | 'abort';

export type DeliveryOperationAction =
  | 'sync'
  | 'promote'
  | 'promote_full'
  | 'abort'
  | 'retry'
  | 'restart'
  | 'rollback';

export type DeliveryOperationStatus = 'pending' | 'running' | 'succeeded' | 'failed';

export interface DeliveryGitProvider {
  id: number;
  name: string;
  baseUrl: string;
  tokenSet: boolean;
  defaultBranch: string;
  enabled: boolean;
  isDefault: boolean;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryArgoCDInstance {
  id: number;
  name: string;
  baseUrl: string;
  tokenSet: boolean;
  namespace: string;
  insecureSkipTlsVerify: boolean;
  enabled: boolean;
  isDefault: boolean;
  lastCheckStatus: string;
  lastCheckMessage: string;
  lastCheckedAt?: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryPlatformSetting {
  id: number;
  defaultGitProviderId?: number;
  defaultArgoCDInstanceId?: number;
  uatRequiredApprovals: number;
  prodRequiredApprovals: number;
  allowUatSelfApprove: boolean;
  allowProdSelfApprove: boolean;
  defaultGitProvider?: DeliveryGitProvider;
  defaultArgoCDInstance?: DeliveryArgoCDInstance;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryProject {
  id: number;
  name: string;
  code: string;
  gitRepoUrl: string;
  gitProvider: string;
  defaultBranch: string;
  ownerTeam: string;
  description: string;
  status: DeliveryProjectStatus;
  bootstrapStatus: DeliveryProjectBootstrapStatus;
  bootstrapMrUrl: string;
  bootstrapMrIid: string;
  bootstrapSourceBranch: string;
  bootstrapTargetBranch: string;
  bootstrapCommit: string;
  bootstrappedAt?: string;
  createdBy: number;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryEnvironment {
  id: number;
  projectId: number;
  name: string;
  type: DeliveryEnvironmentType;
  gitBranch: string;
  argocdInstanceId?: number;
  argocdInstance?: DeliveryArgoCDInstance;
  argocdProject: string;
  argocdClusterName: string;
  namespace: string;
  approvalPolicyId?: number;
  bootstrapStatus: DeliveryEnvironmentBootstrapStatus;
  bootstrapMrUrl: string;
  bootstrapMrIid: string;
  bootstrapSourceBranch: string;
  bootstrapTargetBranch: string;
  bootstrapCommit: string;
  bootstrappedAt?: string;
  lifecycleStatus: DeliveryEnvironmentLifecycleStatus;
  decommissionMrUrl: string;
  decommissionMrIid: string;
  decommissionSourceBranch: string;
  decommissionTargetBranch: string;
  decommissionCommit: string;
  decommissionedAt?: string;
  decommissionSyncedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryCluster {
  id: number;
  projectId: number;
  argocdInstanceId?: number;
  argocdInstance?: DeliveryArgoCDInstance;
  name: string;
  accessMode: DeliveryClusterAccessMode;
  argocdClusterName: string;
  apiServer: string;
  namespace: string;
  credentialRef: string;
  status: DeliveryClusterStatus;
  lastCheckedAt?: string;
  lastCheckMessage: string;
  createdBy: number;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryTemplate {
  id: number;
  name: string;
  code: string;
  chartRepoUrl: string;
  chartPath: string;
  chartVersion: string;
  valuesSchema: string;
  description: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryTemplateVersion {
  id: number;
  templateId: number;
  chartVersion: string;
  valuesSchema: string;
  description: string;
  enabled: boolean;
  isDefault: boolean;
  deprecated: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryApp {
  id: number;
  projectId: number;
  environmentId: number;
  serviceName: string;
  templateId: number;
  chartVersion: string;
  valuesPath: string;
  applicationPath: string;
  argocdAppName: string;
  status: DeliveryAppStatus;
  createdBy: number;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryRelease {
  id: number;
  appId: number;
  app?: DeliveryApp;
  environmentId: number;
  environment?: DeliveryEnvironment;
  title: string;
  description: string;
  imageTag: string;
  targetChartVersion: string;
  targetAppStatus: string;
  sourceBranch: string;
  targetBranch: string;
  mrUrl: string;
  mrIid: string;
  baseCommit: string;
  headCommit: string;
  argocdRevision: string;
  status: DeliveryReleaseStatus;
  createdBy: number;
  approvedAt?: string;
  mergedAt?: string;
  syncedAt?: string;
  finishedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryReleaseChange {
  id: number;
  releaseId: number;
  filePath: string;
  beforeYaml: string;
  afterYaml: string;
  diff: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryReleaseDetail {
  release: DeliveryRelease;
  changes: DeliveryReleaseChange[];
}

export interface DeliveryPreviewFile {
  path: string;
  action: string;
  language: string;
  before: string;
  after: string;
  diff: string;
}

export interface DeliveryPreviewItem {
  type: string;
  name: string;
  description: string;
}

export interface DeliveryPreview {
  title: string;
  summary: string;
  files: DeliveryPreviewFile[];
  references: DeliveryPreviewItem[];
  impacts: DeliveryPreviewItem[];
  warnings: string[];
  metadata: Record<string, unknown>;
}

export interface DeliveryApproval {
  id: number;
  releaseId: number;
  approverId: number;
  decision: DeliveryApprovalDecision;
  comment: string;
  decidedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryRuntimeApproval {
  id: number;
  releaseId: number;
  stage: DeliveryRuntimeApprovalStage;
  approverId: number;
  decision: DeliveryApprovalDecision;
  comment: string;
  decidedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryOperation {
  id: number;
  releaseId?: number;
  appId: number;
  action: DeliveryOperationAction;
  status: DeliveryOperationStatus;
  operatorId: number;
  argocdRevision: string;
  requestPayload: string;
  resultPayload: string;
  message: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryArgoCDApplicationStatus {
  metadata: {
    name: string;
  };
  status: {
    sync?: {
      status: string;
      revision: string;
    };
    health?: {
      status: string;
    };
  };
  consoleUrl?: string;
  rolloutUrl?: string;
}

export interface CreateDeliveryProjectRequest {
  name: string;
  code: string;
  gitRepoUrl: string;
  defaultBranch?: string;
  ownerTeam?: string;
  description?: string;
  status?: DeliveryProjectStatus;
}

export interface ValidateDeliveryProjectResult {
  projectId: number;
  valid: boolean;
  initialized: boolean;
  branch: string;
  canPush: boolean;
  protected: boolean;
  commitId: string;
  missingFiles: string[];
  message: string;
}

export interface CreateDeliveryEnvironmentRequest {
  projectId: number;
  name: string;
  type: DeliveryEnvironmentType;
  gitBranch: string;
  argocdInstanceId?: number;
  argocdProject: string;
  argocdClusterName: string;
  namespace?: string;
  approvalPolicyId?: number;
}

export interface BootstrapDeliveryEnvironmentRequest {
  sourceBranch?: string;
  targetBranch?: string;
  title?: string;
}

export interface BootstrapDeliveryEnvironmentResult {
  mrUrl: string;
  mrIid: string;
  sourceBranch: string;
  targetBranch: string;
  files: string[];
}

export interface DecommissionDeliveryEnvironmentRequest {
  sourceBranch?: string;
  targetBranch?: string;
  title?: string;
  description?: string;
}

export interface DecommissionDeliveryEnvironmentResult {
  mrUrl: string;
  mrIid: string;
  sourceBranch: string;
  targetBranch: string;
  files: string[];
}

export interface CreateDeliveryClusterRequest {
  projectId: number;
  name: string;
  accessMode?: DeliveryClusterAccessMode;
  argocdInstanceId?: number;
  existingClusterServer?: string;
  argocdClusterName: string;
  apiServer?: string;
  namespace?: string;
  credentialRef?: string;
}

export interface DeliveryArgoCDCluster {
  server: string;
  name: string;
  serverVersion: string;
  namespaces: string[];
  connectionState?: {
    status: string;
    message: string;
    modifiedAt: string;
  };
}

export interface GenerateClusterOnboardingYAMLRequest {
  namespace?: string;
  serviceAccountName?: string;
  permissionMode?: 'namespace' | 'cluster';
}

export interface ClusterOnboardingYAML {
  manifest: string;
  namespace: string;
  serviceAccountName: string;
  permissionMode: 'namespace' | 'cluster';
  clusterResources: boolean;
  tokenCommand: string;
  serverCommand: string;
  caCommand: string;
}

export interface RegisterDeliveryClusterRequest {
  apiServer: string;
  token: string;
  caData?: string;
  insecure?: boolean;
  clusterResources?: boolean;
}

export interface CreateDeliveryTemplateRequest {
  name: string;
  code: string;
  chartRepoUrl: string;
  chartPath: string;
  chartVersion: string;
  valuesSchema?: string;
  description?: string;
  enabled?: boolean;
}

export interface ValidateDeliveryTemplateResult {
  templateId: number;
  valid: boolean;
  files: string[];
  message: string;
}

export interface CreateDeliveryTemplateVersionRequest {
  chartVersion: string;
  valuesSchema?: string;
  description?: string;
  enabled?: boolean;
  deprecated?: boolean;
}

export interface OnboardDeliveryServiceRequest {
  projectId: number;
  environmentId: number;
  serviceName: string;
  templateId: number;
  chartVersion?: string;
  argocdAppName?: string;
  imageRepository: string;
  imageTag: string;
  imagePullPolicy?: string;
  imagePullSecrets?: string[];
  command?: string[];
  args?: string[];
  stdin?: boolean;
  tty?: boolean;
  privileged?: boolean;
  postStartCommand?: string[];
  preStopCommand?: string[];
  partOf?: string;
  replicas?: number;
  rolloutStrategyType?: string;
  canaryMaxUnavailable?: string;
  canaryMaxSurge?: string;
  canaryStepsYaml?: string;
  blueGreenAutoPromotion?: boolean;
  blueGreenAutoPromotionSeconds?: number;
  blueGreenScaleDownDelaySeconds?: number;
  blueGreenPreviewReplicaCount?: number;
  rolloutMinReadySeconds?: number;
  containerPort?: number;
  servicePort?: number;
  containerEnvYaml?: string;
  containerPortsYaml?: string;
  servicePortsYaml?: string;
  readinessEnabled?: boolean;
  readinessPath?: string;
  readinessPort?: string;
  readinessScheme?: string;
  readinessType?: string;
  readinessCommand?: string[];
  readinessHttpHeaders?: Array<{ name?: string; value?: string }>;
  readinessInitialDelaySeconds?: number;
  readinessPeriodSeconds?: number;
  readinessTimeoutSeconds?: number;
  readinessSuccessThreshold?: number;
  readinessFailureThreshold?: number;
  livenessEnabled?: boolean;
  livenessPath?: string;
  livenessPort?: string;
  livenessScheme?: string;
  livenessType?: string;
  livenessCommand?: string[];
  livenessHttpHeaders?: Array<{ name?: string; value?: string }>;
  livenessInitialDelaySeconds?: number;
  livenessPeriodSeconds?: number;
  livenessTimeoutSeconds?: number;
  livenessSuccessThreshold?: number;
  livenessFailureThreshold?: number;
  startupEnabled?: boolean;
  startupPath?: string;
  startupPort?: string;
  startupScheme?: string;
  startupType?: string;
  startupCommand?: string[];
  startupHttpHeaders?: Array<{ name?: string; value?: string }>;
  startupInitialDelaySeconds?: number;
  startupPeriodSeconds?: number;
  startupTimeoutSeconds?: number;
  startupSuccessThreshold?: number;
  startupFailureThreshold?: number;
  cpuRequest?: string;
  memoryRequest?: string;
  ephemeralStorageRequest?: string;
  cpuLimit?: string;
  memoryLimit?: string;
  ephemeralStorageLimit?: string;
  volumeMountsYaml?: string;
  volumesYaml?: string;
  podYaml?: string;
  configMapData?: Record<string, string>;
  secretData?: Record<string, string>;
  persistenceEnabled?: boolean;
  pvcName?: string;
  pvcSize?: string;
  storageClassName?: string;
  extraValuesYaml?: string;
  autoscalingEnabled?: boolean;
  autoscalingMinReplicas?: number;
  autoscalingMaxReplicas?: number;
  autoscalingCpu?: number;
  scheduledScalingEnabled?: boolean;
  scheduledScalingTimezone?: string;
  scheduledScalingStart?: string;
  scheduledScalingEnd?: string;
  scheduledScalingReplicas?: number;
}

export interface OnboardDeliveryServiceResult {
  app: DeliveryApp;
  release: DeliveryRelease;
}

export interface CreateDeliveryReleaseRequest {
  appId: number;
  environmentId: number;
  title: string;
  description?: string;
  imageTag?: string;
  sourceBranch?: string;
  targetBranch: string;
  baseCommit?: string;
  changes?: Array<{
    filePath: string;
    beforeYaml?: string;
    afterYaml?: string;
    diff?: string;
  }>;
}

export interface AppImageReleaseRequest {
  imageTag: string;
}

export interface SyncDeliveryAppRequest {
  releaseId?: number;
  prune?: boolean;
  dryRun?: boolean;
}

export interface RunRolloutActionRequest {
  releaseId?: number;
}

export interface CreateDeliveryMergeRequestRequest {
  sourceBranch?: string;
  targetBranch?: string;
  title?: string;
  description?: string;
}
