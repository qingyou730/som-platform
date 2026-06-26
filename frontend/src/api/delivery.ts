import apiClient from './client';
import type {
  AppImageReleaseRequest,
  BootstrapDeliveryEnvironmentRequest,
  BootstrapDeliveryEnvironmentResult,
  ClusterOnboardingYAML,
  CreateDeliveryClusterRequest,
  CreateDeliveryEnvironmentRequest,
  CreateDeliveryProjectRequest,
  CreateDeliveryReleaseRequest,
  CreateDeliveryMergeRequestRequest,
  CreateDeliveryTemplateRequest,
  CreateDeliveryTemplateVersionRequest,
  DecommissionDeliveryEnvironmentRequest,
  DecommissionDeliveryEnvironmentResult,
  DeliveryApp,
  DeliveryArgoCDInstance,
  DeliveryArgoCDApplicationStatus,
  DeliveryArgoCDCluster,
  DeliveryApproval,
  DeliveryCluster,
  DeliveryEnvironment,
  DeliveryGitProvider,
  DeliveryOperation,
  DeliveryPlatformSetting,
  DeliveryPreview,
  DeliveryProject,
  DeliveryRelease,
  DeliveryReleaseDetail,
  DeliveryRuntimeApproval,
  DeliveryRuntimeApprovalStage,
  DeliveryTemplate,
  DeliveryTemplateVersion,
  GenerateClusterOnboardingYAMLRequest,
  OnboardDeliveryServiceRequest,
  OnboardDeliveryServiceResult,
  RegisterDeliveryClusterRequest,
  RunRolloutActionRequest,
  SyncDeliveryAppRequest,
  ValidateDeliveryProjectResult,
  ValidateDeliveryTemplateResult,
} from '../types/delivery';

export const deliveryApi = {
  listGitProviders: async (): Promise<DeliveryGitProvider[]> => {
    const response = await apiClient.get('/delivery/settings/git-providers');
    return response.data.data;
  },

  createGitProvider: async (data: Partial<DeliveryGitProvider> & { token?: string }): Promise<DeliveryGitProvider> => {
    const response = await apiClient.post('/delivery/settings/git-providers', data);
    return response.data.data;
  },

  updateGitProvider: async (id: number, data: Partial<DeliveryGitProvider> & { token?: string }): Promise<void> => {
    await apiClient.put(`/delivery/settings/git-providers/${id}`, data);
  },

  deleteGitProvider: async (id: number): Promise<void> => {
    await apiClient.delete(`/delivery/settings/git-providers/${id}`);
  },

  listArgoCDInstances: async (): Promise<DeliveryArgoCDInstance[]> => {
    const response = await apiClient.get('/delivery/settings/argocd-instances');
    return response.data.data;
  },

  createArgoCDInstance: async (data: Partial<DeliveryArgoCDInstance> & { token?: string }): Promise<DeliveryArgoCDInstance> => {
    const response = await apiClient.post('/delivery/settings/argocd-instances', data);
    return response.data.data;
  },

  updateArgoCDInstance: async (id: number, data: Partial<DeliveryArgoCDInstance> & { token?: string }): Promise<void> => {
    await apiClient.put(`/delivery/settings/argocd-instances/${id}`, data);
  },

  deleteArgoCDInstance: async (id: number): Promise<void> => {
    await apiClient.delete(`/delivery/settings/argocd-instances/${id}`);
  },

  checkArgoCDInstance: async (id: number): Promise<DeliveryArgoCDInstance> => {
    const response = await apiClient.post(`/delivery/settings/argocd-instances/${id}/check`);
    return response.data.data;
  },

  getPlatformSetting: async (): Promise<DeliveryPlatformSetting> => {
    const response = await apiClient.get('/delivery/settings/platform');
    return response.data.data;
  },

  updatePlatformSetting: async (data: Partial<DeliveryPlatformSetting>): Promise<void> => {
    await apiClient.put('/delivery/settings/platform', data);
  },

  listProjects: async (): Promise<DeliveryProject[]> => {
    const response = await apiClient.get('/delivery/projects');
    return response.data.data;
  },

  getProject: async (id: number): Promise<DeliveryProject> => {
    const response = await apiClient.get(`/delivery/projects/${id}`);
    return response.data.data;
  },

  createProject: async (data: CreateDeliveryProjectRequest): Promise<DeliveryProject> => {
    const response = await apiClient.post('/delivery/projects', data);
    return response.data.data;
  },

  updateProject: async (id: number, data: CreateDeliveryProjectRequest): Promise<{ id: number }> => {
    const response = await apiClient.put(`/delivery/projects/${id}`, data);
    return response.data.data;
  },

  deleteProject: async (id: number): Promise<{ id: number }> => {
    const response = await apiClient.delete(`/delivery/projects/${id}`);
    return response.data.data;
  },

  previewProject: async (id: number): Promise<DeliveryPreview> => {
    const response = await apiClient.get(`/delivery/projects/${id}/preview`);
    return response.data.data;
  },

  previewProjectBootstrap: async (id: number): Promise<DeliveryPreview> => {
    const response = await apiClient.get(`/delivery/projects/${id}/preview/bootstrap`);
    return response.data.data;
  },

  validateProject: async (id: number): Promise<ValidateDeliveryProjectResult> => {
    const response = await apiClient.post(`/delivery/projects/${id}/validate`);
    return response.data.data;
  },

  bootstrapProject: async (id: number): Promise<BootstrapDeliveryEnvironmentResult> => {
    const response = await apiClient.post(`/delivery/projects/${id}/bootstrap`);
    return response.data.data;
  },

  listEnvironments: async (projectId?: number): Promise<DeliveryEnvironment[]> => {
    const response = await apiClient.get('/delivery/environments', { params: { projectId } });
    return response.data.data;
  },

  createEnvironment: async (data: CreateDeliveryEnvironmentRequest): Promise<DeliveryEnvironment> => {
    const response = await apiClient.post('/delivery/environments', data);
    return response.data.data;
  },

  deleteEnvironment: async (id: number): Promise<{ id: number }> => {
    const response = await apiClient.delete(`/delivery/environments/${id}`);
    return response.data.data;
  },

  bootstrapEnvironment: async (
    id: number,
    data: BootstrapDeliveryEnvironmentRequest = {}
  ): Promise<BootstrapDeliveryEnvironmentResult> => {
    const response = await apiClient.post(`/delivery/environments/${id}/bootstrap`, data);
    return response.data.data;
  },

  previewEnvironmentBootstrap: async (id: number): Promise<DeliveryPreview> => {
    const response = await apiClient.get(`/delivery/environments/${id}/preview/bootstrap`);
    return response.data.data;
  },

  refreshEnvironmentBootstrapMergeRequest: async (id: number): Promise<DeliveryEnvironment> => {
    const response = await apiClient.post(`/delivery/environments/${id}/bootstrap/refresh-merge-request`);
    return response.data.data;
  },

  syncEnvironmentBootstrap: async (id: number): Promise<DeliveryEnvironment> => {
    const response = await apiClient.post(`/delivery/environments/${id}/bootstrap/sync`, undefined, { timeout: 60000 });
    return response.data.data;
  },

  previewEnvironmentDecommission: async (id: number): Promise<DeliveryPreview> => {
    const response = await apiClient.get(`/delivery/environments/${id}/preview/decommission`);
    return response.data.data;
  },

  decommissionEnvironment: async (
    id: number,
    data: DecommissionDeliveryEnvironmentRequest = {}
  ): Promise<DecommissionDeliveryEnvironmentResult> => {
    const response = await apiClient.post(`/delivery/environments/${id}/decommission`, data);
    return response.data.data;
  },

  refreshEnvironmentDecommissionMergeRequest: async (id: number): Promise<DeliveryEnvironment> => {
    const response = await apiClient.post(`/delivery/environments/${id}/decommission/refresh-merge-request`);
    return response.data.data;
  },

  syncEnvironmentDecommission: async (id: number): Promise<DeliveryEnvironment> => {
    const response = await apiClient.post(`/delivery/environments/${id}/decommission/sync`, undefined, { timeout: 60000 });
    return response.data.data;
  },

  listClusters: async (projectId?: number): Promise<DeliveryCluster[]> => {
    const response = await apiClient.get('/delivery/clusters', { params: { projectId } });
    return response.data.data;
  },

  listArgoCDClusters: async (argocdInstanceId?: number): Promise<DeliveryArgoCDCluster[]> => {
    const response = await apiClient.get('/delivery/clusters/argocd', { params: { argocdInstanceId } });
    return response.data.data;
  },

  createCluster: async (data: CreateDeliveryClusterRequest): Promise<DeliveryCluster> => {
    const response = await apiClient.post('/delivery/clusters', data);
    return response.data.data;
  },

  generateClusterOnboardingYAML: async (
    data: GenerateClusterOnboardingYAMLRequest
  ): Promise<ClusterOnboardingYAML> => {
    const response = await apiClient.post('/delivery/clusters/onboarding-yaml', data);
    return response.data.data;
  },

  previewClusterOnboarding: async (id: number): Promise<DeliveryPreview> => {
    const response = await apiClient.get(`/delivery/clusters/${id}/preview/onboarding`);
    return response.data.data;
  },

  registerClusterToArgoCD: async (
    id: number,
    data: RegisterDeliveryClusterRequest
  ): Promise<DeliveryCluster> => {
    const response = await apiClient.post(`/delivery/clusters/${id}/register`, data);
    return response.data.data;
  },

  checkClusterConnection: async (id: number): Promise<DeliveryCluster> => {
    const response = await apiClient.post(`/delivery/clusters/${id}/check`);
    return response.data.data;
  },

  unregisterClusterFromArgoCD: async (id: number): Promise<DeliveryCluster> => {
    const response = await apiClient.delete(`/delivery/clusters/${id}/argocd-registration`);
    return response.data.data;
  },

  deleteCluster: async (id: number): Promise<void> => {
    await apiClient.delete(`/delivery/clusters/${id}`);
  },

  listTemplates: async (): Promise<DeliveryTemplate[]> => {
    const response = await apiClient.get('/delivery/templates');
    return response.data.data;
  },

  createTemplate: async (data: CreateDeliveryTemplateRequest): Promise<DeliveryTemplate> => {
    const response = await apiClient.post('/delivery/templates', data);
    return response.data.data;
  },

  updateTemplate: async (id: number, data: CreateDeliveryTemplateRequest): Promise<{ id: number }> => {
    const response = await apiClient.put(`/delivery/templates/${id}`, data);
    return response.data.data;
  },

  previewTemplate: async (id: number): Promise<DeliveryPreview> => {
    const response = await apiClient.get(`/delivery/templates/${id}/preview`);
    return response.data.data;
  },

  validateTemplate: async (id: number): Promise<ValidateDeliveryTemplateResult> => {
    const response = await apiClient.post(`/delivery/templates/${id}/validate`);
    return response.data.data;
  },

  deleteTemplate: async (id: number): Promise<void> => {
    await apiClient.delete(`/delivery/templates/${id}`);
  },

  listTemplateVersions: async (id: number): Promise<DeliveryTemplateVersion[]> => {
    const response = await apiClient.get(`/delivery/templates/${id}/versions`);
    return response.data.data;
  },

  createTemplateVersion: async (id: number, data: CreateDeliveryTemplateVersionRequest): Promise<DeliveryTemplateVersion> => {
    const response = await apiClient.post(`/delivery/templates/${id}/versions`, data);
    return response.data.data;
  },

  setDefaultTemplateVersion: async (id: number, versionId: number): Promise<DeliveryTemplateVersion> => {
    const response = await apiClient.post(`/delivery/templates/${id}/versions/${versionId}/default`);
    return response.data.data;
  },

  deleteTemplateVersion: async (id: number, versionId: number): Promise<void> => {
    await apiClient.delete(`/delivery/templates/${id}/versions/${versionId}`);
  },

  listApps: async (params?: { projectId?: number; environmentId?: number }): Promise<DeliveryApp[]> => {
    const response = await apiClient.get('/delivery/apps', { params });
    return response.data.data;
  },

  getApp: async (id: number): Promise<DeliveryApp> => {
    const response = await apiClient.get(`/delivery/apps/${id}`);
    return response.data.data;
  },

  getAppArgoCDStatus: async (id: number): Promise<DeliveryArgoCDApplicationStatus> => {
    const response = await apiClient.get(`/delivery/apps/${id}/argocd-status`);
    return response.data.data;
  },

  previewAppTemplateUpgrade: async (id: number, chartVersion: string): Promise<DeliveryPreview> => {
    const response = await apiClient.post(`/delivery/apps/${id}/template-upgrade/preview`, { chartVersion });
    return response.data.data;
  },

  createAppTemplateUpgradeRelease: async (id: number, chartVersion: string): Promise<DeliveryRelease> => {
    const response = await apiClient.post(`/delivery/apps/${id}/template-upgrade`, { chartVersion });
    return response.data.data;
  },

  previewAppImageRelease: async (id: number, data: AppImageReleaseRequest): Promise<DeliveryPreview> => {
    const response = await apiClient.post(`/delivery/apps/${id}/image-release/preview`, data);
    return response.data.data;
  },

  createAppImageRelease: async (id: number, data: AppImageReleaseRequest): Promise<DeliveryRelease> => {
    const response = await apiClient.post(`/delivery/apps/${id}/image-release`, data);
    return response.data.data;
  },

  previewAppDecommission: async (id: number): Promise<DeliveryPreview> => {
    const response = await apiClient.get(`/delivery/apps/${id}/decommission/preview`);
    return response.data.data;
  },

  createAppDecommissionRelease: async (id: number): Promise<DeliveryRelease> => {
    const response = await apiClient.post(`/delivery/apps/${id}/decommission`);
    return response.data.data;
  },

  onboardService: async (data: OnboardDeliveryServiceRequest): Promise<OnboardDeliveryServiceResult> => {
    const response = await apiClient.post('/delivery/apps/onboard', data);
    return response.data.data;
  },

  previewServiceOnboard: async (data: OnboardDeliveryServiceRequest): Promise<DeliveryPreview> => {
    const response = await apiClient.post('/delivery/apps/preview/onboard', data);
    return response.data.data;
  },

  syncApp: async (id: number, data: SyncDeliveryAppRequest = {}): Promise<DeliveryOperation> => {
    const response = await apiClient.post(`/delivery/apps/${id}/sync`, data, { timeout: 60000 });
    return response.data.data;
  },

  runRolloutAction: async (
    id: number,
    action: 'promote' | 'promote_full' | 'abort' | 'retry' | 'restart',
    data: RunRolloutActionRequest = {}
  ): Promise<DeliveryOperation> => {
    const response = await apiClient.post(`/delivery/apps/${id}/rollout-actions/${action}`, data);
    return response.data.data;
  },

  listReleases: async (params?: {
    appId?: number;
    environmentId?: number;
    status?: string;
  }): Promise<DeliveryRelease[]> => {
    const response = await apiClient.get('/delivery/releases', { params });
    return response.data.data;
  },

  getRelease: async (id: number): Promise<DeliveryReleaseDetail> => {
    const response = await apiClient.get(`/delivery/releases/${id}`);
    return response.data.data;
  },

  previewRelease: async (id: number): Promise<DeliveryPreview> => {
    const response = await apiClient.get(`/delivery/releases/${id}/preview`);
    return response.data.data;
  },

  getReleaseOnboardForm: async (id: number): Promise<Record<string, unknown>> => {
    const response = await apiClient.get(`/delivery/releases/${id}/onboard-form`);
    return response.data.data;
  },

  createRelease: async (data: CreateDeliveryReleaseRequest): Promise<DeliveryRelease> => {
    const response = await apiClient.post('/delivery/releases', data);
    return response.data.data;
  },

  deleteRelease: async (id: number): Promise<{ id: number; deleted: boolean }> => {
    const response = await apiClient.delete(`/delivery/releases/${id}`);
    return response.data.data;
  },

  submitRelease: async (id: number): Promise<DeliveryRelease> => {
    const response = await apiClient.post(`/delivery/releases/${id}/submit`);
    return response.data.data;
  },

  approveRelease: async (id: number, comment?: string): Promise<DeliveryRelease> => {
    const response = await apiClient.post(`/delivery/releases/${id}/approve`, { comment });
    return response.data.data;
  },

  rejectRelease: async (id: number, comment?: string): Promise<DeliveryRelease> => {
    const response = await apiClient.post(`/delivery/releases/${id}/reject`, { comment });
    return response.data.data;
  },

  createReleaseMergeRequest: async (
    id: number,
    data: CreateDeliveryMergeRequestRequest = {}
  ): Promise<DeliveryRelease> => {
    const response = await apiClient.post(`/delivery/releases/${id}/merge-request`, data);
    return response.data.data;
  },

  refreshReleaseMergeRequestStatus: async (id: number): Promise<DeliveryRelease> => {
    const response = await apiClient.post(`/delivery/releases/${id}/refresh-merge-request`);
    return response.data.data;
  },

  refreshReleaseRuntimeStatus: async (id: number): Promise<DeliveryRelease> => {
    const response = await apiClient.post(`/delivery/releases/${id}/refresh-runtime-status`);
    return response.data.data;
  },

  approveRuntimeAction: async (
    id: number,
    action: 'promote' | 'promote_full' | 'abort',
    comment?: string
  ): Promise<{ release: DeliveryRelease; operation?: DeliveryOperation }> => {
    const response = await apiClient.post(`/delivery/releases/${id}/runtime-actions/${action}/approve`, { comment });
    return response.data.data;
  },

  rejectRuntimeAction: async (
    id: number,
    stage: DeliveryRuntimeApprovalStage,
    comment?: string
  ): Promise<DeliveryRelease> => {
    const response = await apiClient.post(`/delivery/releases/${id}/runtime-approvals/${stage}/reject`, { comment });
    return response.data.data;
  },

  listApprovals: async (releaseId?: number): Promise<DeliveryApproval[]> => {
    const response = await apiClient.get('/delivery/approvals', { params: { releaseId } });
    return response.data.data;
  },

  listRuntimeApprovals: async (releaseId?: number): Promise<DeliveryRuntimeApproval[]> => {
    const response = await apiClient.get('/delivery/runtime-approvals', { params: { releaseId } });
    return response.data.data;
  },

  listOperations: async (params?: { releaseId?: number; appId?: number }): Promise<DeliveryOperation[]> => {
    const response = await apiClient.get('/delivery/operations', { params });
    return response.data.data;
  },
};
