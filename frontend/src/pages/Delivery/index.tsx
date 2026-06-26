import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Button,
  Alert,
  Descriptions,
  Drawer,
  Dropdown,
  Form,
  Input,
  InputNumber,
  List,
  Modal,
  Radio,
  Select,
  Space,
  Steps,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import type { FormInstance, TableColumnsType } from 'antd';
import { CopyOutlined, DownloadOutlined, MoreOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { deliveryApi } from '../../api/delivery';
import type {
  ClusterOnboardingYAML,
  CreateDeliveryClusterRequest,
  CreateDeliveryEnvironmentRequest,
  CreateDeliveryProjectRequest,
  CreateDeliveryReleaseRequest,
  CreateDeliveryTemplateRequest,
  CreateDeliveryTemplateVersionRequest,
  DeliveryApp,
  DeliveryArgoCDInstance,
  DeliveryCluster,
  DeliveryEnvironment,
  DeliveryGitProvider,
  DeliveryPreview,
  DeliveryProject,
  DeliveryRelease,
  DeliveryTemplate,
  DeliveryTemplateVersion,
  OnboardDeliveryServiceRequest,
} from '../../types/delivery';

type DeliveryTab = 'projects' | 'environments' | 'clusters' | 'templates' | 'apps' | 'releases' | 'settings';
type CreateModalType = Exclude<DeliveryTab, 'apps' | 'settings'> | 'onboard' | 'gitProvider' | 'argocdInstance';
type ModalType = CreateModalType | null;

const { Text } = Typography;
const deliveryTabs: DeliveryTab[] = ['projects', 'environments', 'clusters', 'templates', 'apps', 'releases', 'settings'];
const statusColor: Record<string, string> = {
  active: 'green',
  disabled: 'default',
  pending: 'gold',
  pending_approval: 'gold',
  ready: 'green',
  error: 'red',
  draft: 'blue',
  approved: 'green',
  rejected: 'red',
  conflict: 'orange',
  merged: 'cyan',
  sync_pending: 'gold',
  syncing: 'processing',
  rollout_running: 'processing',
  waiting_promote: 'purple',
  succeeded: 'green',
  failed: 'red',
  aborted: 'volcano',
  rolled_back: 'default',
  mr_created: 'cyan',
  synced: 'green',
  decommissioning: 'volcano',
  decommission_mr_merged: 'blue',
  archived: 'default',
};

export default function DeliveryPage() {
  const [modalType, setModalType] = useState<ModalType>(null);
  const [form] = Form.useForm();
  const [registerForm] = Form.useForm();
  const [onboardingForm] = Form.useForm();
  const [templateVersionForm] = Form.useForm();
  const [selectedCluster, setSelectedCluster] = useState<DeliveryCluster | null>(null);
  const [editingProject, setEditingProject] = useState<DeliveryProject | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<DeliveryTemplate | null>(null);
  const [editingGitProvider, setEditingGitProvider] = useState<DeliveryGitProvider | null>(null);
  const [editingArgoCDInstance, setEditingArgoCDInstance] = useState<DeliveryArgoCDInstance | null>(null);
  const [versionTemplate, setVersionTemplate] = useState<DeliveryTemplate | null>(null);
  const [templateVersions, setTemplateVersions] = useState<DeliveryTemplateVersion[]>([]);
  const [templateVersionModalOpen, setTemplateVersionModalOpen] = useState(false);
  const [upgradeApp, setUpgradeApp] = useState<DeliveryApp | null>(null);
  const [upgradeVersions, setUpgradeVersions] = useState<DeliveryTemplateVersion[]>([]);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeForm] = Form.useForm();
  const [imageReleaseApp, setImageReleaseApp] = useState<DeliveryApp | null>(null);
  const [imageReleaseModalOpen, setImageReleaseModalOpen] = useState(false);
  const [imageReleaseForm] = Form.useForm();
  const [onboardingResult, setOnboardingResult] = useState<ClusterOnboardingYAML | null>(null);
  const [onboardingConfigOpen, setOnboardingConfigOpen] = useState(false);
  const [onboardStep, setOnboardStep] = useState(0);
  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [preview, setPreview] = useState<DeliveryPreview | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const activeTab = useMemo<DeliveryTab>(() => {
    const segment = location.pathname.split('/')[2] as DeliveryTab | undefined;
    return segment && deliveryTabs.includes(segment) ? segment : 'projects';
  }, [location.pathname]);

  const projectsQuery = useQuery({ queryKey: ['delivery', 'projects'], queryFn: deliveryApi.listProjects });
  const environmentsQuery = useQuery({ queryKey: ['delivery', 'environments'], queryFn: () => deliveryApi.listEnvironments() });
  const clustersQuery = useQuery({ queryKey: ['delivery', 'clusters'], queryFn: () => deliveryApi.listClusters() });
  const templatesQuery = useQuery({ queryKey: ['delivery', 'templates'], queryFn: deliveryApi.listTemplates });
  const appsQuery = useQuery({ queryKey: ['delivery', 'apps'], queryFn: () => deliveryApi.listApps() });
  const releasesQuery = useQuery({ queryKey: ['delivery', 'releases'], queryFn: () => deliveryApi.listReleases() });
  const gitProvidersQuery = useQuery({ queryKey: ['delivery', 'settings', 'gitProviders'], queryFn: deliveryApi.listGitProviders });
  const argoCDInstancesQuery = useQuery({ queryKey: ['delivery', 'settings', 'argocdInstances'], queryFn: deliveryApi.listArgoCDInstances });
  const platformSettingQuery = useQuery({ queryKey: ['delivery', 'settings', 'platform'], queryFn: deliveryApi.getPlatformSetting });

  const projectOptions = useMemo(
    () => (projectsQuery.data || []).map((item) => ({ label: `${item.name} (${item.code})`, value: item.id })),
    [projectsQuery.data]
  );

  const environmentOptions = useMemo(
    () => (environmentsQuery.data || []).map((item) => ({ label: `${item.name} / ${item.type}`, value: item.id })),
    [environmentsQuery.data]
  );

  const templateOptions = useMemo(
    () => (templatesQuery.data || []).map((item) => ({ label: `${item.name} ${item.chartVersion}`, value: item.id })),
    [templatesQuery.data]
  );
  const gitProviderOptions = useMemo(
    () => (gitProvidersQuery.data || []).filter((item) => item.enabled).map((item) => ({ label: `${item.name}${item.isDefault ? '（默认）' : ''}`, value: item.id })),
    [gitProvidersQuery.data]
  );
  const argoCDInstanceOptions = useMemo(
    () => (argoCDInstancesQuery.data || []).filter((item) => item.enabled).map((item) => ({ label: `${item.name}${item.isDefault ? '（默认）' : ''}`, value: item.id })),
    [argoCDInstancesQuery.data]
  );
  const clusterOptions = useMemo(
    () => (clustersQuery.data || []).map((item) => ({ label: `${item.name} (${item.argocdClusterName})`, value: item.argocdClusterName })),
    [clustersQuery.data]
  );
  const selectedOnboardTemplateId = Form.useWatch('templateId', form);
  const selectedOnboardTemplate = useMemo(
    () => (modalType === 'onboard' ? (templatesQuery.data || []).find((item) => item.id === selectedOnboardTemplateId) : undefined),
    [modalType, selectedOnboardTemplateId, templatesQuery.data]
  );

  const appOptions = useMemo(
    () => (appsQuery.data || []).map((item) => ({ label: item.serviceName, value: item.id })),
    [appsQuery.data]
  );

  const projectNameById = useMemo(() => {
    const values = new Map<number, string>();
    (projectsQuery.data || []).forEach((item) => values.set(item.id, item.name));
    return values;
  }, [projectsQuery.data]);

  const environmentNameById = useMemo(() => {
    const values = new Map<number, string>();
    (environmentsQuery.data || []).forEach((item) => values.set(item.id, item.name));
    return values;
  }, [environmentsQuery.data]);

  const templateNameById = useMemo(() => {
    const values = new Map<number, string>();
    (templatesQuery.data || []).forEach((item) => values.set(item.id, item.name));
    return values;
  }, [templatesQuery.data]);

  const appNameById = useMemo(() => {
    const values = new Map<number, string>();
    (appsQuery.data || []).forEach((item) => values.set(item.id, item.serviceName));
    return values;
  }, [appsQuery.data]);

  const invalidateDelivery = async () => {
    await queryClient.invalidateQueries({ queryKey: ['delivery'] });
  };

  const createProjectMutation = useMutation({
    mutationFn: (data: CreateDeliveryProjectRequest) => deliveryApi.createProject(data),
    onSuccess: invalidateDelivery,
  });
  const updateProjectMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: CreateDeliveryProjectRequest }) => deliveryApi.updateProject(id, data),
    onSuccess: invalidateDelivery,
  });
  const validateProjectMutation = useMutation({
    mutationFn: (project: DeliveryProject) => deliveryApi.validateProject(project.id),
    onSuccess: invalidateDelivery,
  });
  const bootstrapProjectMutation = useMutation({
    mutationFn: (project: DeliveryProject) => deliveryApi.bootstrapProject(project.id),
    onSuccess: invalidateDelivery,
  });
  const deleteProjectMutation = useMutation({
    mutationFn: (project: DeliveryProject) => deliveryApi.deleteProject(project.id),
    onSuccess: invalidateDelivery,
  });
  const createEnvironmentMutation = useMutation({
    mutationFn: (data: CreateDeliveryEnvironmentRequest) => deliveryApi.createEnvironment(data),
    onSuccess: invalidateDelivery,
  });
  const deleteEnvironmentMutation = useMutation({
    mutationFn: (env: DeliveryEnvironment) => deliveryApi.deleteEnvironment(env.id),
    onSuccess: invalidateDelivery,
  });
  const bootstrapEnvironmentMutation = useMutation({
    mutationFn: (env: DeliveryEnvironment) => deliveryApi.bootstrapEnvironment(env.id, {
      targetBranch: env.gitBranch,
      title: `bootstrap ${env.name} environment`,
    }),
    onSuccess: invalidateDelivery,
  });
  const refreshBootstrapMutation = useMutation({
    mutationFn: (env: DeliveryEnvironment) => deliveryApi.refreshEnvironmentBootstrapMergeRequest(env.id),
    onSuccess: invalidateDelivery,
  });
  const syncBootstrapMutation = useMutation({
    mutationFn: (env: DeliveryEnvironment) => deliveryApi.syncEnvironmentBootstrap(env.id),
    onSuccess: invalidateDelivery,
  });
  const decommissionEnvironmentMutation = useMutation({
    mutationFn: (env: DeliveryEnvironment) => deliveryApi.decommissionEnvironment(env.id, {
      targetBranch: env.gitBranch,
      title: `decommission ${env.name} environment`,
    }),
    onSuccess: invalidateDelivery,
  });
  const refreshDecommissionMutation = useMutation({
    mutationFn: (env: DeliveryEnvironment) => deliveryApi.refreshEnvironmentDecommissionMergeRequest(env.id),
    onSuccess: invalidateDelivery,
  });
  const syncDecommissionMutation = useMutation({
    mutationFn: (env: DeliveryEnvironment) => deliveryApi.syncEnvironmentDecommission(env.id),
    onSuccess: invalidateDelivery,
  });
  const createClusterMutation = useMutation({
    mutationFn: (data: CreateDeliveryClusterRequest) => deliveryApi.createCluster(data),
    onSuccess: invalidateDelivery,
  });
  const generateClusterOnboardingMutation = useMutation({
    mutationFn: ({ cluster, values }: { cluster: DeliveryCluster; values: { namespace?: string; serviceAccountName?: string; permissionMode?: 'namespace' | 'cluster' } }) =>
      deliveryApi.generateClusterOnboardingYAML({
        namespace: values.namespace || cluster.namespace || 'default',
        serviceAccountName: values.serviceAccountName || 'argocd-delivery-manager',
        permissionMode: values.permissionMode || 'namespace',
      }),
  });
  const registerClusterMutation = useMutation({
    mutationFn: ({ cluster, values }: { cluster: DeliveryCluster; values: { apiServer: string; token: string; caData?: string; insecure?: boolean } }) =>
      deliveryApi.registerClusterToArgoCD(cluster.id, values),
    onSuccess: invalidateDelivery,
  });
  const checkClusterMutation = useMutation({
    mutationFn: (cluster: DeliveryCluster) => deliveryApi.checkClusterConnection(cluster.id),
    onSuccess: invalidateDelivery,
  });
  const unregisterClusterMutation = useMutation({
    mutationFn: (cluster: DeliveryCluster) => deliveryApi.unregisterClusterFromArgoCD(cluster.id),
    onSuccess: invalidateDelivery,
  });
  const deleteClusterMutation = useMutation({
    mutationFn: (cluster: DeliveryCluster) => deliveryApi.deleteCluster(cluster.id),
    onSuccess: invalidateDelivery,
  });
  const createTemplateMutation = useMutation({
    mutationFn: (data: CreateDeliveryTemplateRequest) => deliveryApi.createTemplate(data),
    onSuccess: invalidateDelivery,
  });
  const updateTemplateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: CreateDeliveryTemplateRequest }) => deliveryApi.updateTemplate(id, data),
    onSuccess: invalidateDelivery,
  });
  const validateTemplateMutation = useMutation({
    mutationFn: (template: DeliveryTemplate) => deliveryApi.validateTemplate(template.id),
  });
  const deleteTemplateMutation = useMutation({
    mutationFn: (template: DeliveryTemplate) => deliveryApi.deleteTemplate(template.id),
    onSuccess: invalidateDelivery,
  });
  const createTemplateVersionMutation = useMutation({
    mutationFn: ({ template, data }: { template: DeliveryTemplate; data: CreateDeliveryTemplateVersionRequest }) => deliveryApi.createTemplateVersion(template.id, data),
    onSuccess: invalidateDelivery,
  });
  const setDefaultTemplateVersionMutation = useMutation({
    mutationFn: ({ template, version }: { template: DeliveryTemplate; version: DeliveryTemplateVersion }) => deliveryApi.setDefaultTemplateVersion(template.id, version.id),
    onSuccess: invalidateDelivery,
  });
  const deleteTemplateVersionMutation = useMutation({
    mutationFn: ({ template, version }: { template: DeliveryTemplate; version: DeliveryTemplateVersion }) => deliveryApi.deleteTemplateVersion(template.id, version.id),
    onSuccess: invalidateDelivery,
  });
  const onboardServiceMutation = useMutation({
    mutationFn: (data: OnboardDeliveryServiceRequest) => deliveryApi.onboardService(data),
    onSuccess: invalidateDelivery,
  });
  const createTemplateUpgradeReleaseMutation = useMutation({
    mutationFn: ({ app, chartVersion }: { app: DeliveryApp; chartVersion: string }) => deliveryApi.createAppTemplateUpgradeRelease(app.id, chartVersion),
    onSuccess: invalidateDelivery,
  });
  const createAppImageReleaseMutation = useMutation({
    mutationFn: ({ app, imageTag }: { app: DeliveryApp; imageTag: string }) => deliveryApi.createAppImageRelease(app.id, { imageTag }),
    onSuccess: invalidateDelivery,
  });
  const createAppDecommissionReleaseMutation = useMutation({
    mutationFn: (app: DeliveryApp) => deliveryApi.createAppDecommissionRelease(app.id),
    onSuccess: invalidateDelivery,
  });
  const syncAppMutation = useMutation({
    mutationFn: (app: DeliveryApp) => deliveryApi.syncApp(app.id),
    onSuccess: invalidateDelivery,
  });
  const rolloutActionMutation = useMutation({
    mutationFn: ({ app, action }: { app: DeliveryApp; action: 'promote' | 'promote_full' | 'abort' | 'retry' | 'restart' }) =>
      deliveryApi.runRolloutAction(app.id, action),
    onSuccess: invalidateDelivery,
  });
  const createReleaseMutation = useMutation({
    mutationFn: (data: CreateDeliveryReleaseRequest) => deliveryApi.createRelease(data),
    onSuccess: invalidateDelivery,
  });
  const deleteReleaseMutation = useMutation({
    mutationFn: (release: DeliveryRelease) => deliveryApi.deleteRelease(release.id),
    onSuccess: invalidateDelivery,
  });
  const loadReleaseOnboardFormMutation = useMutation({
    mutationFn: (release: DeliveryRelease) => deliveryApi.getReleaseOnboardForm(release.id),
  });
  const createMergeRequestMutation = useMutation({
    mutationFn: (release: DeliveryRelease) => deliveryApi.createReleaseMergeRequest(release.id, {
      targetBranch: release.targetBranch,
      title: release.title,
    }),
    onSuccess: invalidateDelivery,
  });
  const submitReleaseMutation = useMutation({
    mutationFn: (release: DeliveryRelease) => deliveryApi.submitRelease(release.id),
    onSuccess: invalidateDelivery,
  });
  const approveReleaseMutation = useMutation({
    mutationFn: (release: DeliveryRelease) => deliveryApi.approveRelease(release.id),
    onSuccess: invalidateDelivery,
  });
  const rejectReleaseMutation = useMutation({
    mutationFn: (release: DeliveryRelease) => deliveryApi.rejectRelease(release.id),
    onSuccess: invalidateDelivery,
  });
  const refreshReleaseMergeRequestMutation = useMutation({
    mutationFn: (release: DeliveryRelease) => deliveryApi.refreshReleaseMergeRequestStatus(release.id),
    onSuccess: invalidateDelivery,
  });
  const syncReleaseMutation = useMutation({
    mutationFn: (release: DeliveryRelease) => deliveryApi.syncApp(release.appId, { releaseId: release.id }),
    onSuccess: invalidateDelivery,
  });
  const refreshReleaseRuntimeMutation = useMutation({
    mutationFn: (release: DeliveryRelease) => deliveryApi.refreshReleaseRuntimeStatus(release.id),
    onSuccess: invalidateDelivery,
  });
  const approveRuntimeActionMutation = useMutation({
    mutationFn: ({ release, action }: { release: DeliveryRelease; action: 'promote' | 'promote_full' | 'abort' }) =>
      deliveryApi.approveRuntimeAction(release.id, action),
    onSuccess: invalidateDelivery,
  });
  const rejectRuntimeActionMutation = useMutation({
    mutationFn: ({ release, stage }: { release: DeliveryRelease; stage: 'promote' | 'promote_full' | 'abort' }) =>
      deliveryApi.rejectRuntimeAction(release.id, stage),
    onSuccess: invalidateDelivery,
  });
  const createGitProviderMutation = useMutation({
    mutationFn: (data: Partial<DeliveryGitProvider> & { token?: string }) => deliveryApi.createGitProvider(data),
    onSuccess: invalidateDelivery,
  });
  const updateGitProviderMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<DeliveryGitProvider> & { token?: string } }) => deliveryApi.updateGitProvider(id, data),
    onSuccess: invalidateDelivery,
  });
  const deleteGitProviderMutation = useMutation({
    mutationFn: (provider: DeliveryGitProvider) => deliveryApi.deleteGitProvider(provider.id),
    onSuccess: invalidateDelivery,
  });
  const createArgoCDInstanceMutation = useMutation({
    mutationFn: (data: Partial<DeliveryArgoCDInstance> & { token?: string }) => deliveryApi.createArgoCDInstance(data),
    onSuccess: invalidateDelivery,
  });
  const updateArgoCDInstanceMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<DeliveryArgoCDInstance> & { token?: string } }) => deliveryApi.updateArgoCDInstance(id, data),
    onSuccess: invalidateDelivery,
  });
  const deleteArgoCDInstanceMutation = useMutation({
    mutationFn: (instance: DeliveryArgoCDInstance) => deliveryApi.deleteArgoCDInstance(instance.id),
    onSuccess: invalidateDelivery,
  });
  const checkArgoCDInstanceMutation = useMutation({
    mutationFn: (instance: DeliveryArgoCDInstance) => deliveryApi.checkArgoCDInstance(instance.id),
    onSuccess: invalidateDelivery,
  });
  const updatePlatformSettingMutation = useMutation({
    mutationFn: (data: any) => deliveryApi.updatePlatformSetting(data),
    onSuccess: invalidateDelivery,
  });

  const openCreateModal = (type: CreateModalType) => {
    setEditingProject(null);
    setEditingTemplate(null);
    setEditingGitProvider(null);
    setEditingArgoCDInstance(null);
    setModalType(type);
    form.resetFields();
    if (type === 'projects') {
      form.setFieldsValue({ status: 'active', defaultBranch: 'main' });
    }
    if (type === 'templates') {
      form.setFieldsValue({ enabled: true });
    }
    if (type === 'gitProvider') {
      form.setFieldsValue({ enabled: true, isDefault: false, defaultBranch: 'main' });
    }
    if (type === 'argocdInstance') {
      form.setFieldsValue({ enabled: true, isDefault: false, namespace: 'argocd', insecureSkipTlsVerify: false });
    }
    if (type === 'environments' || type === 'clusters') {
      form.setFieldsValue({ namespace: 'default', accessMode: 'register' });
    }
    if (type === 'onboard') {
      setOnboardStep(0);
      form.setFieldsValue(defaultOnboardFormValues());
    }
  };

  const closeModal = () => {
    setModalType(null);
    setOnboardStep(0);
    setEditingProject(null);
    setEditingTemplate(null);
    setEditingGitProvider(null);
    setEditingArgoCDInstance(null);
    form.resetFields();
  };

  const openEditProject = (project: DeliveryProject) => {
    setEditingProject(project);
    setEditingTemplate(null);
    setModalType('projects');
    form.resetFields();
    form.setFieldsValue(project);
  };

  const openEditTemplate = (template: DeliveryTemplate) => {
    setEditingProject(null);
    setEditingTemplate(template);
    setModalType('templates');
    form.resetFields();
    form.setFieldsValue(template);
  };

  const openEditGitProvider = (provider: DeliveryGitProvider) => {
    setEditingGitProvider(provider);
    setEditingArgoCDInstance(null);
    setModalType('gitProvider');
    form.resetFields();
    form.setFieldsValue({ ...provider, token: '' });
  };

  const openEditArgoCDInstance = (instance: DeliveryArgoCDInstance) => {
    setEditingArgoCDInstance(instance);
    setEditingGitProvider(null);
    setModalType('argocdInstance');
    form.resetFields();
    form.setFieldsValue({ ...instance, token: '' });
  };

  const refreshTemplateVersions = async (template: DeliveryTemplate) => {
    const versions = await deliveryApi.listTemplateVersions(template.id);
    setTemplateVersions(versions);
  };

  const openTemplateVersions = async (template: DeliveryTemplate) => {
    try {
      setVersionTemplate(template);
      templateVersionForm.resetFields();
      templateVersionForm.setFieldsValue({ enabled: true, deprecated: false });
      await refreshTemplateVersions(template);
      setTemplateVersionModalOpen(true);
    } catch (error: any) {
      message.error(error?.response?.data?.message || '加载模板版本失败');
    }
  };

  const submitTemplateVersion = async () => {
    if (!versionTemplate) return;
    const values = await templateVersionForm.validateFields();
    try {
      await createTemplateVersionMutation.mutateAsync({ template: versionTemplate, data: values });
      message.success('模板版本已新增');
      templateVersionForm.resetFields();
      templateVersionForm.setFieldsValue({ enabled: true, deprecated: false });
      await refreshTemplateVersions(versionTemplate);
    } catch (error: any) {
      message.error(error?.response?.data?.message || '新增模板版本失败');
    }
  };

  const openAppTemplateUpgrade = async (app: DeliveryApp) => {
    if (app.status !== 'active') {
      message.warning('只有已激活的服务实例才能创建模板版本升级发布单');
      return;
    }
    try {
      const versions = await deliveryApi.listTemplateVersions(app.templateId);
      setUpgradeApp(app);
      setUpgradeVersions(versions.filter((item) => item.enabled && !item.deprecated && item.chartVersion !== app.chartVersion));
      upgradeForm.resetFields();
      setUpgradeModalOpen(true);
    } catch (error: any) {
      message.error(error?.response?.data?.message || '加载可升级版本失败');
    }
  };

  const previewAppTemplateUpgrade = async () => {
    if (!upgradeApp) return;
    const values = await upgradeForm.validateFields();
    await openPreview(() => deliveryApi.previewAppTemplateUpgrade(upgradeApp.id, values.chartVersion));
  };

  const submitAppTemplateUpgrade = async () => {
    if (!upgradeApp) return;
    const values = await upgradeForm.validateFields();
    try {
      const release = await createTemplateUpgradeReleaseMutation.mutateAsync({ app: upgradeApp, chartVersion: values.chartVersion });
      message.success('模板版本升级发布单已创建');
      setUpgradeModalOpen(false);
      navigate(`/delivery/releases/${release.id}`);
    } catch (error: any) {
      message.error(error?.response?.data?.message || '创建模板版本升级发布单失败');
    }
  };

  const openAppImageRelease = (app: DeliveryApp) => {
    if (app.status !== 'active') {
      message.warning('只有已激活的服务实例才能创建版本发布单');
      return;
    }
    setImageReleaseApp(app);
    imageReleaseForm.resetFields();
    setImageReleaseModalOpen(true);
  };

  const previewAppImageRelease = async () => {
    if (!imageReleaseApp) return;
    const values = await imageReleaseForm.validateFields();
    await openPreview(() => deliveryApi.previewAppImageRelease(imageReleaseApp.id, { imageTag: values.imageTag }));
  };

  const submitAppImageRelease = async () => {
    if (!imageReleaseApp) return;
    const values = await imageReleaseForm.validateFields();
    try {
      const release = await createAppImageReleaseMutation.mutateAsync({ app: imageReleaseApp, imageTag: values.imageTag });
      message.success('版本发布单已创建');
      setImageReleaseModalOpen(false);
      navigate(`/delivery/releases/${release.id}`);
    } catch (error: any) {
      message.error(error?.response?.data?.message || '创建版本发布单失败');
    }
  };

  const submitCreate = async () => {
    const values = modalType === 'onboard' ? await validateAndGetOnboardValues(form) : await form.validateFields();
    try {
      if (modalType === 'projects') {
        if (editingProject) {
          await updateProjectMutation.mutateAsync({ id: editingProject.id, data: values });
        } else {
          await createProjectMutation.mutateAsync(values);
        }
      }
      if (modalType === 'environments') {
        await createEnvironmentMutation.mutateAsync(values);
      }
      if (modalType === 'clusters') {
        const { existingClusterServer: _existingClusterServer, ...clusterValues } = values;
        await createClusterMutation.mutateAsync(clusterValues);
      }
      if (modalType === 'templates') {
        if (editingTemplate) {
          await updateTemplateMutation.mutateAsync({ id: editingTemplate.id, data: values });
        } else {
          await createTemplateMutation.mutateAsync(values);
        }
      }
      if (modalType === 'gitProvider') {
        if (editingGitProvider) {
          await updateGitProviderMutation.mutateAsync({ id: editingGitProvider.id, data: values });
        } else {
          await createGitProviderMutation.mutateAsync(values);
        }
      }
      if (modalType === 'argocdInstance') {
        if (editingArgoCDInstance) {
          await updateArgoCDInstanceMutation.mutateAsync({ id: editingArgoCDInstance.id, data: values });
        } else {
          await createArgoCDInstanceMutation.mutateAsync(values);
        }
      }
      if (modalType === 'onboard') {
        await onboardServiceMutation.mutateAsync(normalizeOnboardValues(values));
        navigate('/delivery/releases');
      }
      if (modalType === 'releases') {
        await createReleaseMutation.mutateAsync({
          ...values,
          changes: values.filePath
            ? [
                {
                  filePath: values.filePath,
                  beforeYaml: values.beforeYaml || '',
                  afterYaml: values.afterYaml || '',
                  diff: values.diff || '',
                },
              ]
            : [],
        });
      }
      message.success('已保存');
      closeModal();
    } catch {
      message.error('保存失败，请检查输入或稍后重试');
    }
  };

  const openPreview = async (loader: () => Promise<DeliveryPreview>) => {
    setPreviewLoading(true);
    try {
      const result = await loader();
      setPreview(result);
      setPreviewOpen(true);
    } catch (error: any) {
      message.error(error?.response?.data?.message || '生成预览失败，请检查当前数据或稍后重试');
    } finally {
      setPreviewLoading(false);
    }
  };

  const showAppRuntimeStatus = async (app: DeliveryApp) => {
    if (app.status !== 'active' && app.status !== 'decommissioning') {
      message.warning('服务实例尚未进入运行阶段，暂不能读取 Argo CD 状态');
      return;
    }
    try {
      const result = await deliveryApi.getAppArgoCDStatus(app.id);
      Modal.info({
        title: `${app.serviceName} 运行状态`,
        width: 720,
        content: (
          <Space direction="vertical" className="w-full mt-4">
            <Descriptions column={1} size="small" bordered>
              <Descriptions.Item label="Argo 应用">{app.argocdAppName || '-'}</Descriptions.Item>
              <Descriptions.Item label="Sync">{result.status?.sync?.status || '-'}</Descriptions.Item>
              <Descriptions.Item label="Health">{result.status?.health?.status || '-'}</Descriptions.Item>
              <Descriptions.Item label="Revision">{result.status?.sync?.revision || '-'}</Descriptions.Item>
              <Descriptions.Item label="服务状态">{app.status}</Descriptions.Item>
            </Descriptions>
            <Space>
              <Button size="small" disabled={!result.consoleUrl} href={result.consoleUrl} target="_blank">
                打开 Argo CD
              </Button>
              <Button size="small" disabled={!result.rolloutUrl} href={result.rolloutUrl} target="_blank">
                查看 Rollout
              </Button>
            </Space>
            {!result.consoleUrl && <Alert type="info" showIcon message="未配置 Argo CD 访问地址，无法生成控制台跳转链接。" />}
          </Space>
        ),
      });
    } catch {
      message.error('读取运行状态失败，请检查 Argo CD 配置或应用是否存在');
    }
  };

  const previewOnboard = async () => {
    try {
      const values = await validateAndGetOnboardValues(form);
      await openPreview(() => deliveryApi.previewServiceOnboard(normalizeOnboardValues(values)));
    } catch (error: any) {
      if (error?.errorFields) {
        message.error('请先补全接入服务必填项，再预览变更');
      }
    }
  };

  const reopenReleaseAsOnboard = async (release: DeliveryRelease) => {
    try {
      const values = await loadReleaseOnboardFormMutation.mutateAsync(release);
      Modal.confirm({
        title: '基于草稿重新编辑',
        content: '将废弃当前发布单草稿和对应 draft 服务实例，并把已填写内容回填到接入服务表单。确认继续？',
        okText: '继续编辑',
        cancelText: '取消',
        onOk: async () => {
          await deleteReleaseMutation.mutateAsync(release);
          setEditingProject(null);
          setEditingTemplate(null);
          setEditingGitProvider(null);
          setEditingArgoCDInstance(null);
          setModalType('onboard');
          setOnboardStep(0);
          form.resetFields();
          form.setFieldsValue({ ...defaultOnboardFormValues(), ...values });
          message.success('已回填草稿内容，请修改后重新确认接入');
        },
      });
    } catch (error: any) {
      message.error(error?.response?.data?.message || '草稿内容回填失败');
    }
  };

  const reopenReleaseId = (location.state as { reopenReleaseId?: number } | null)?.reopenReleaseId;
  useEffect(() => {
    if (!reopenReleaseId || !releasesQuery.data) {
      return;
    }
    const release = releasesQuery.data.find((item) => item.id === reopenReleaseId);
    if (!release) {
      return;
    }
    navigate(location.pathname, { replace: true, state: null });
    void reopenReleaseAsOnboard(release);
  }, [reopenReleaseId, releasesQuery.data, location.pathname, navigate]);

  const onboardStepFields = [
    ['projectId', 'environmentId', 'templateId', 'serviceName'],
    ['imageRepository', 'imageTag', 'containerPorts', 'servicePorts'],
    [],
    [],
  ];

  const nextOnboardStep = async () => {
    await form.validateFields(onboardStepFields[onboardStep] || []);
    setOnboardStep((value) => Math.min(value + 1, 3));
  };

  const previousOnboardStep = () => {
    setOnboardStep((value) => Math.max(value - 1, 0));
  };

  const refreshAll = async () => {
    await invalidateDelivery();
    message.success('数据已刷新');
  };

  const openClusterOnboarding = (cluster: DeliveryCluster) => {
    setSelectedCluster(cluster);
    onboardingForm.resetFields();
    onboardingForm.setFieldsValue({
      namespace: cluster.namespace || 'default',
      serviceAccountName: 'argocd-delivery-manager',
      permissionMode: 'namespace',
    });
    setOnboardingConfigOpen(true);
  };

  const submitClusterOnboarding = async () => {
    if (!selectedCluster) {
      return;
    }
    try {
      const values = await onboardingForm.validateFields();
      const result = await generateClusterOnboardingMutation.mutateAsync({ cluster: selectedCluster, values });
      setOnboardingResult(result);
      setOnboardingConfigOpen(false);
    } catch (error: any) {
      if (!error?.errorFields) {
        message.error(error?.response?.data?.message || '生成接入 YAML 失败');
      }
    }
  };

  const openClusterRegister = (cluster: DeliveryCluster) => {
    setSelectedCluster(cluster);
    registerForm.resetFields();
    registerForm.setFieldsValue({
      apiServer: cluster.apiServer,
      clusterResources: false,
      insecure: false,
    });
    setRegisterModalOpen(true);
  };

  const submitClusterRegister = async () => {
    if (!selectedCluster) {
      return;
    }
    const values = await registerForm.validateFields();
    try {
      await registerClusterMutation.mutateAsync({ cluster: selectedCluster, values });
      message.success('集群已注册到 Argo CD，并完成连接检测');
      setRegisterModalOpen(false);
      setSelectedCluster(null);
      registerForm.resetFields();
    } catch (error: any) {
      message.error(error?.response?.data?.message || '注册失败，请检查 Argo CD 配置、server、token 和 CA 信息');
    }
  };

  const copyClusterOnboardingYAML = async () => {
    if (!onboardingResult) {
      return;
    }
    try {
      await navigator.clipboard.writeText(onboardingResult.manifest);
      message.success('接入 YAML 已复制');
    } catch {
      message.error('复制失败，请手工选中 YAML 内容复制');
    }
  };

  const downloadClusterOnboardingYAML = () => {
    if (!onboardingResult) {
      return;
    }
    const fileName = `${selectedCluster?.name || 'cluster'}-onboarding-${onboardingResult.permissionMode}.yaml`;
    const blob = new Blob([onboardingResult.manifest], { type: 'text/yaml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const projectColumns: TableColumnsType<DeliveryProject> = [
    { title: '项目', dataIndex: 'name', key: 'name' },
    { title: '编码', dataIndex: 'code', key: 'code' },
    { title: 'GitOps 仓库', dataIndex: 'gitRepoUrl', key: 'gitRepoUrl', ellipsis: true },
    { title: '默认分支', dataIndex: 'defaultBranch', key: 'defaultBranch', width: 120 },
    { title: '团队', dataIndex: 'ownerTeam', key: 'ownerTeam', width: 140 },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (value: string) => <Tag color={statusColor[value] || 'default'}>{value}</Tag>,
    },
    {
      title: '初始化',
      dataIndex: 'bootstrapStatus',
      key: 'bootstrapStatus',
      width: 130,
      render: (value: string, record: DeliveryProject) => {
        const status = value || 'pending';
        return (
          <Space direction="vertical" size={0}>
            <Tag color={statusColor[status] || 'default'}>{bootstrapStatusText(status)}</Tag>
            {record.bootstrapMrUrl ? (
              <a href={record.bootstrapMrUrl} target="_blank" rel="noreferrer">
                MR !{record.bootstrapMrIid || ''}
              </a>
            ) : null}
          </Space>
        );
      },
    },
    {
      title: '操作',
      key: 'actions',
      width: 230,
      render: (_: unknown, record: DeliveryProject) => {
        const associationCount = projectAssociationCount(record.id, environmentsQuery.data || [], clustersQuery.data || [], appsQuery.data || []);
        const deleteDisabled = associationCount > 0;
        const toggledStatus = record.status === 'active' ? 'disabled' : 'active';
        const bootstrapStatus = record.bootstrapStatus || 'pending';
        const bootstrapStarted = bootstrapStatus !== 'pending';
        return (
          <Space size="small">
            <Button size="small" loading={previewLoading} onClick={() => openPreview(() => deliveryApi.previewProject(record.id))}>
              预览
            </Button>
            <Button
              size="small"
              loading={validateProjectMutation.isPending}
              onClick={async () => {
                try {
                  const result = await validateProjectMutation.mutateAsync(record);
                  if (result.valid) {
                    message.success(result.message);
                  } else {
                    message.error(result.message);
                  }
                } catch (error: any) {
                  message.error(error?.response?.data?.message || '项目校验失败，请检查 GitLab 配置和仓库权限');
                }
              }}
            >
              校验
            </Button>
            <Dropdown
              trigger={['click']}
              menu={{
                items: [
                  { key: 'bootstrapPreview', label: '初始化预览' },
                  {
                    key: 'bootstrap',
                    label: bootstrapStarted ? `初始化已开始（${bootstrapStatusText(bootstrapStatus)}）` : '创建初始化 MR',
                    disabled: record.status !== 'active' || bootstrapStarted,
                  },
                  { key: 'edit', label: '编辑项目' },
                  { key: 'toggleStatus', label: record.status === 'active' ? '禁用项目' : '启用项目' },
                  { key: 'delete', label: '删除项目', disabled: deleteDisabled, danger: true },
                ],
                onClick: async ({ key }) => {
                  if (key === 'bootstrapPreview') {
                    await openPreview(() => deliveryApi.previewProjectBootstrap(record.id));
                    return;
                  }
                  if (key === 'bootstrap') {
                    try {
                      const validation = await validateProjectMutation.mutateAsync(record);
                      if (validation.initialized) {
                        message.warning('项目 GitOps 仓库已经初始化，不能重复创建初始化 MR');
                        return;
                      }
                      if (!validation.valid) {
                        message.error(validation.message || '项目校验失败，请检查 GitLab 配置和仓库权限');
                        return;
                      }
                      const result = await bootstrapProjectMutation.mutateAsync(record);
                      message.success('项目初始化 MR 已创建');
                      if (result.mrUrl) {
                        window.open(result.mrUrl, '_blank');
                      }
                    } catch (error: any) {
                      message.error(error?.response?.data?.message || '创建项目初始化 MR 失败，请检查 GitLab 配置和仓库权限');
                    }
                    return;
                  }
                  if (key === 'edit') {
                    openEditProject(record);
                    return;
                  }
                  if (key === 'toggleStatus') {
                    try {
                      await updateProjectMutation.mutateAsync({ id: record.id, data: { ...record, status: toggledStatus } });
                      message.success(record.status === 'active' ? '项目已禁用' : '项目已启用');
                    } catch (error: any) {
                      message.error(error?.response?.data?.message || '项目状态更新失败');
                    }
                    return;
                  }
                  if (key === 'delete') {
                    Modal.confirm({
                      title: '删除项目',
                      content: deleteDisabled ? `该项目已有 ${associationCount} 个关联对象，不能删除。` : `确认删除项目 ${record.name}？`,
                      okText: '删除',
                      cancelText: '取消',
                      okButtonProps: { danger: true, disabled: deleteDisabled },
                      onOk: async () => {
                        if (deleteDisabled) return;
                        try {
                          await deleteProjectMutation.mutateAsync(record);
                          message.success('项目已删除');
                        } catch (error: any) {
                          message.error(error?.response?.data?.message || '删除失败，项目可能存在关联数据');
                          throw error;
                        }
                      },
                    });
                  }
                },
              }}
            >
              <Button size="small" icon={<MoreOutlined />} loading={bootstrapProjectMutation.isPending || updateProjectMutation.isPending || deleteProjectMutation.isPending}>
                更多
              </Button>
            </Dropdown>
          </Space>
        );
      },
    },
  ];

  const environmentColumns: TableColumnsType<DeliveryEnvironment> = [
    { title: '环境', dataIndex: 'name', key: 'name' },
    { title: '类型', dataIndex: 'type', key: 'type', width: 90, render: (value: string) => <Tag>{value}</Tag> },
    { title: '项目', dataIndex: 'projectId', key: 'projectId', render: (value: number) => projectNameById.get(value) || value },
    { title: '分支', dataIndex: 'gitBranch', key: 'gitBranch', width: 130 },
    { title: 'Argo CD 实例', dataIndex: 'argocdInstance', key: 'argocdInstance', render: (_: unknown, record: DeliveryEnvironment) => record.argocdInstance?.name || '默认' },
    { title: 'Argo Project', dataIndex: 'argocdProject', key: 'argocdProject' },
    { title: '目标集群', dataIndex: 'argocdClusterName', key: 'argocdClusterName' },
    { title: '命名空间', dataIndex: 'namespace', key: 'namespace', width: 120 },
    {
      title: '初始化状态',
      dataIndex: 'bootstrapStatus',
      key: 'bootstrapStatus',
      width: 120,
      render: (value?: string) => {
        const status = value || 'pending';
        return <Tag color={statusColor[status] || 'default'}>{bootstrapStatusText(status)}</Tag>;
      },
    },
    {
      title: '初始化 MR',
      dataIndex: 'bootstrapMrUrl',
      key: 'bootstrapMrUrl',
      width: 120,
      render: (value: string, record: DeliveryEnvironment) =>
        value ? <a href={value} target="_blank" rel="noreferrer">{record.bootstrapMrIid ? `!${record.bootstrapMrIid}` : '查看 MR'}</a> : '-',
    },
    {
      title: '生命周期',
      dataIndex: 'lifecycleStatus',
      key: 'lifecycleStatus',
      width: 120,
      render: (value?: string) => {
        const status = value || 'active';
        return <Tag color={statusColor[status] || 'default'}>{lifecycleStatusText(status)}</Tag>;
      },
    },
    {
      title: '下线 MR',
      dataIndex: 'decommissionMrUrl',
      key: 'decommissionMrUrl',
      width: 120,
      render: (value: string, record: DeliveryEnvironment) =>
        value ? <a href={value} target="_blank" rel="noreferrer">{record.decommissionMrIid ? `!${record.decommissionMrIid}` : '查看 MR'}</a> : '-',
    },
    {
      title: '操作',
      key: 'actions',
      width: 260,
      render: (_: unknown, record: DeliveryEnvironment) => {
        const associationCount = environmentAssociationCount(record.id, appsQuery.data || [], releasesQuery.data || []);
        const bootstrapStatus = record.bootstrapStatus || 'pending';
        const lifecycleStatus = record.lifecycleStatus || 'active';
        const initialized = bootstrapStatus !== 'pending';
        const bootstrapSynced = bootstrapStatus === 'synced';
        const active = lifecycleStatus === 'active';
        const deleteDisabled = associationCount > 0 || initialized;
        const decommissionDisabled = !bootstrapSynced || !active;
        const refreshBootstrapDisabled = !record.bootstrapMrUrl || bootstrapStatus !== 'mr_created';
        const syncBootstrapDisabled = bootstrapStatus !== 'merged';
        const refreshDecommissionDisabled = lifecycleStatus !== 'decommissioning';
        const syncDecommissionDisabled = lifecycleStatus !== 'decommission_mr_merged';
        const decommissionItems = [
          { key: 'refreshBootstrap', label: '刷新初始化状态', disabled: refreshBootstrapDisabled },
          { key: 'syncBootstrap', label: 'Sync 初始化', disabled: syncBootstrapDisabled },
          { key: 'preview', label: '下线预览', disabled: !bootstrapSynced },
          { key: 'mr', label: '创建下线 MR', disabled: decommissionDisabled, danger: true },
          { key: 'refresh', label: '刷新下线状态', disabled: refreshDecommissionDisabled },
          { key: 'sync', label: 'Sync/Prune', disabled: syncDecommissionDisabled, danger: true },
          { key: 'delete', label: '删除环境', disabled: deleteDisabled, danger: true },
        ];
        return (
          <Space size="small">
            <Button size="small" loading={previewLoading} onClick={() => openPreview(() => deliveryApi.previewEnvironmentBootstrap(record.id))}>
              初始化预览
            </Button>
            <Button
              size="small"
              disabled={initialized || !active}
              loading={bootstrapEnvironmentMutation.isPending}
              onClick={async () => {
                try {
                  const result = await bootstrapEnvironmentMutation.mutateAsync(record);
                  message.success('初始化 MR 已创建');
                  if (result.mrUrl) {
                    window.open(result.mrUrl, '_blank');
                  }
                } catch {
                  message.error('初始化失败，请检查 GitLab 配置、目标分支和仓库权限');
                }
              }}
            >
              创建 MR
            </Button>
            <Dropdown
              trigger={['click']}
              menu={{
                items: decommissionItems,
                onClick: async ({ key }) => {
                  if (key === 'preview') {
                    await openPreview(() => deliveryApi.previewEnvironmentDecommission(record.id));
                    return;
                  }
                  if (key === 'refreshBootstrap') {
                    try {
                      await refreshBootstrapMutation.mutateAsync(record);
                      message.success('初始化 MR 状态已刷新');
                    } catch (error: any) {
                      message.error(error?.response?.data?.message || '刷新初始化 MR 状态失败');
                    }
                    return;
                  }
                  if (key === 'syncBootstrap') {
                    Modal.confirm({
                      title: 'Sync 初始化环境',
                      content: syncBootstrapDisabled ? `当前状态不允许 Sync 初始化：${bootstrapStatusText(bootstrapStatus)}` : `确认同步 Root Application，让 Argo CD 接管环境 ${record.name}？`,
                      okText: 'Sync',
                      cancelText: '取消',
                      okButtonProps: { disabled: syncBootstrapDisabled },
                      onOk: async () => {
                        if (syncBootstrapDisabled) return;
                        try {
                          await syncBootstrapMutation.mutateAsync(record);
                          message.success('环境初始化已同步');
                        } catch (error: any) {
                          message.error(deliveryErrorMessage(error, 'Sync 初始化失败，请检查 Argo CD 配置和 Root Application 状态'));
                          throw error;
                        }
                      },
                    });
                    return;
                  }
                  if (key === 'refresh') {
                    try {
                      await refreshDecommissionMutation.mutateAsync(record);
                      message.success('下线 MR 状态已刷新');
                    } catch (error: any) {
                      message.error(error?.response?.data?.message || '刷新下线 MR 状态失败');
                    }
                    return;
                  }
                  if (key === 'mr') {
                    Modal.confirm({
                      title: '创建下线 MR',
                      content: decommissionDisabled ? `当前状态不允许下线：${bootstrapStatusText(bootstrapStatus)} / ${lifecycleStatusText(lifecycleStatus)}` : `确认为环境 ${record.name} 创建下线 MR？`,
                      okText: '创建',
                      cancelText: '取消',
                      okButtonProps: { danger: true, disabled: decommissionDisabled },
                      onOk: async () => {
                        if (decommissionDisabled) return;
                        try {
                          const result = await decommissionEnvironmentMutation.mutateAsync(record);
                          message.success('下线 MR 已创建');
                          if (result.mrUrl) {
                            window.open(result.mrUrl, '_blank');
                          }
                        } catch (error: any) {
                          message.error(error?.response?.data?.message || '创建下线 MR 失败，请检查 GitLab 配置和仓库文件状态');
                          throw error;
                        }
                      },
                    });
                    return;
                  }
                  if (key === 'sync') {
                    Modal.confirm({
                      title: 'Sync/Prune 下线环境',
                      content: syncDecommissionDisabled ? `当前状态不允许 Sync/Prune：${lifecycleStatusText(lifecycleStatus)}` : `确认同步 Root Application 并 prune 环境 ${record.name} 的资源？`,
                      okText: 'Sync/Prune',
                      cancelText: '取消',
                      okButtonProps: { danger: true, disabled: syncDecommissionDisabled },
                      onOk: async () => {
                        if (syncDecommissionDisabled) return;
                        try {
                          await syncDecommissionMutation.mutateAsync(record);
                          message.success('已触发 Sync/Prune，环境已归档');
                        } catch (error: any) {
                          message.error(deliveryErrorMessage(error, 'Sync/Prune 失败，请检查 Argo CD 配置和 Root Application 状态'));
                          throw error;
                        }
                      },
                    });
                    return;
                  }
                  if (key === 'delete') {
                    Modal.confirm({
                      title: '删除环境',
                      content: deleteDisabled
                        ? initialized
                          ? `该环境初始化状态为 ${bootstrapStatusText(bootstrapStatus)}，不能直接删除。`
                          : `该环境已有 ${associationCount} 个关联对象，不能删除。`
                        : `确认删除环境 ${record.name}？`,
                      okText: '删除',
                      cancelText: '取消',
                      okButtonProps: { danger: true, disabled: deleteDisabled },
                      onOk: async () => {
                        if (deleteDisabled) return;
                        try {
                          await deleteEnvironmentMutation.mutateAsync(record);
                          message.success('环境已删除');
                        } catch (error: any) {
                          message.error(error?.response?.data?.message || '删除失败，环境可能存在关联数据');
                          throw error;
                        }
                      },
                    });
                  }
                },
              }}
            >
              <Button
                size="small"
                icon={<MoreOutlined />}
                loading={previewLoading || refreshBootstrapMutation.isPending || syncBootstrapMutation.isPending || decommissionEnvironmentMutation.isPending || refreshDecommissionMutation.isPending || syncDecommissionMutation.isPending || deleteEnvironmentMutation.isPending}
              >
                更多
              </Button>
            </Dropdown>
          </Space>
        );
      },
    },
  ];

  const clusterColumns: TableColumnsType<DeliveryCluster> = [
    { title: '集群', dataIndex: 'name', key: 'name' },
    { title: '项目', dataIndex: 'projectId', key: 'projectId', render: (value: number) => projectNameById.get(value) || value },
    {
      title: '接入模式',
      dataIndex: 'accessMode',
      key: 'accessMode',
      width: 130,
      render: (value: string) => {
        const text = value === 'existing' ? '绑定已有' : value === 'in_cluster' ? '默认集群' : '注册新集群';
        return <Tag color={value === 'register' ? 'blue' : 'green'}>{text}</Tag>;
      },
    },
    { title: 'Argo CD 实例', dataIndex: 'argocdInstance', key: 'argocdInstance', render: (_: unknown, record: DeliveryCluster) => record.argocdInstance?.name || '默认' },
    { title: 'Argo 集群名', dataIndex: 'argocdClusterName', key: 'argocdClusterName' },
    { title: 'API Server', dataIndex: 'apiServer', key: 'apiServer', ellipsis: true },
    { title: '命名空间', dataIndex: 'namespace', key: 'namespace', width: 120 },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (value: string) => <Tag color={statusColor[value] || 'default'}>{value}</Tag>,
    },
    {
      title: '最近检测',
      key: 'lastCheck',
      width: 220,
      render: (_: unknown, record: DeliveryCluster) => (
        <Space direction="vertical" size={0}>
          <Text>{formatDateTime(record.lastCheckedAt) || '-'}</Text>
          <Text type={record.status === 'error' ? 'danger' : 'secondary'} ellipsis style={{ maxWidth: 200 }}>
            {record.lastCheckMessage || '-'}
          </Text>
        </Space>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 230,
      fixed: 'right',
      render: (_, record) => {
        const associationCount = (environmentsQuery.data || []).filter(
          (item) =>
            item.projectId === record.projectId &&
            (item.argocdInstanceId || undefined) === (record.argocdInstanceId || undefined) &&
            item.argocdClusterName === record.argocdClusterName
        ).length;
        const registerMode = !record.accessMode || record.accessMode === 'register';
        const unregisterDisabled = !registerMode || !record.apiServer || record.status === 'pending';
        const unregisteredPending = record.status === 'pending' && !record.apiServer && !record.credentialRef;
        const deleteDisabled = associationCount > 0 && !unregisteredPending;
        const deleteTip = deleteDisabled
          ? `该集群已被 ${associationCount} 个环境引用，请先修改或删除关联环境。pending 状态或仅生成过接入 YAML 不会阻止删除。`
          : associationCount > 0
            ? `确认删除集群 ${record.name} 的平台记录？该记录仍被 ${associationCount} 个环境引用，但当前还未完成接入；删除后环境里的 Argo CD 集群名会保留，需要你后续重新绑定或调整。`
            : `确认删除集群 ${record.name} 的平台记录？pending 状态或仅生成过接入 YAML 可以直接删除。`;
        return (
          <Space size="small">
            <Button size="small" disabled={!registerMode} onClick={() => openClusterOnboarding(record)} loading={generateClusterOnboardingMutation.isPending && selectedCluster?.id === record.id}>
              接入 YAML
            </Button>
            <Button size="small" type="primary" disabled={!registerMode} onClick={() => openClusterRegister(record)}>
              注册
            </Button>
            <Dropdown
              trigger={['click']}
              menu={{
                items: [
                  { key: 'preview', label: '接入预览' },
                  { key: 'check', label: '测试连接', disabled: !record.apiServer },
                  { key: 'unregister', label: '从 Argo CD 解绑', disabled: unregisterDisabled, danger: true },
                  { key: 'delete', label: '删除平台记录', disabled: deleteDisabled, danger: true },
                ],
                onClick: async ({ key }) => {
                  if (key === 'preview') {
                    await openPreview(() => deliveryApi.previewClusterOnboarding(record.id));
                    return;
                  }
                  if (key === 'check') {
                    try {
                      const checked = await checkClusterMutation.mutateAsync(record);
                      if (checked.status === 'ready') {
                        message.success(checked.lastCheckMessage || '集群连接检测成功');
                      } else {
                        message.warning(checked.lastCheckMessage || '集群连接检测完成，但状态不是 ready', 6);
                      }
                    } catch (error: any) {
                      message.error(error?.response?.data?.message || '集群连接检测失败');
                    }
                    return;
                  }
                  if (key === 'unregister') {
                    Modal.confirm({
                      title: '从 Argo CD 解绑集群',
                      content: `确认从 Argo CD 删除集群 ${record.argocdClusterName} 的注册信息？这不会删除业务集群中的资源。`,
                      okText: '解绑',
                      cancelText: '取消',
                      okButtonProps: { danger: true, disabled: unregisterDisabled },
                      onOk: async () => {
                        if (unregisterDisabled) return;
                        try {
                          await unregisterClusterMutation.mutateAsync(record);
                          message.success('集群已从 Argo CD 解绑');
                        } catch (error: any) {
                          message.error(error?.response?.data?.message || '解绑失败，请检查 Argo CD 配置');
                          throw error;
                        }
                      },
                    });
                    return;
                  }
                  if (key === 'delete') {
                    Modal.confirm({
                      title: '删除集群接入记录',
                      content: deleteTip,
                      okText: '删除',
                      cancelText: '取消',
                      okButtonProps: { danger: true, disabled: deleteDisabled },
                      onOk: async () => {
                        if (deleteDisabled) return;
                        try {
                          await deleteClusterMutation.mutateAsync(record);
                          message.success('集群接入记录已删除');
                        } catch (error: any) {
                          message.error(error?.response?.data?.message || '删除失败，集群可能存在关联数据');
                          throw error;
                        }
                      },
                    });
                  }
                },
              }}
            >
              <Button
                size="small"
                icon={<MoreOutlined />}
                loading={checkClusterMutation.isPending || unregisterClusterMutation.isPending || deleteClusterMutation.isPending}
              >
                更多
              </Button>
            </Dropdown>
          </Space>
        );
      },
    },
  ];

  const templateColumns: TableColumnsType<DeliveryTemplate> = [
    { title: '模板', dataIndex: 'name', key: 'name' },
    { title: '编码', dataIndex: 'code', key: 'code' },
    { title: 'Chart 仓库', dataIndex: 'chartRepoUrl', key: 'chartRepoUrl', ellipsis: true },
    { title: 'Chart 路径', dataIndex: 'chartPath', key: 'chartPath' },
    { title: '默认 Chart 版本', dataIndex: 'chartVersion', key: 'chartVersion', width: 180 },
    { title: '启用', dataIndex: 'enabled', key: 'enabled', width: 90, render: (value: boolean) => <Tag color={value ? 'green' : 'default'}>{value ? '是' : '否'}</Tag> },
    {
      title: '操作',
      key: 'actions',
      width: 230,
      render: (_, record) => {
        const associationCount = (appsQuery.data || []).filter((item) => item.templateId === record.id).length;
        const deleteDisabled = associationCount > 0;
        return (
          <Space size="small">
            <Button size="small" loading={previewLoading} onClick={() => openPreview(() => deliveryApi.previewTemplate(record.id))}>
              预览
            </Button>
            <Button
              size="small"
              loading={validateTemplateMutation.isPending}
              onClick={async () => {
                try {
                  const result = await validateTemplateMutation.mutateAsync(record);
                  if (result.valid) {
                    message.success(result.message);
                  } else {
                    message.error(result.message);
                  }
                } catch (error: any) {
                  message.error(error?.response?.data?.message || '模板校验失败，请检查 GitLab 配置和仓库权限');
                }
              }}
            >
              校验
            </Button>
            <Dropdown
              trigger={['click']}
              menu={{
                items: [
                  { key: 'versions', label: '版本管理' },
                  { key: 'edit', label: '编辑模板' },
                  { key: 'delete', label: '删除模板', disabled: deleteDisabled, danger: true },
                ],
                onClick: ({ key }) => {
                  if (key === 'versions') {
                    void openTemplateVersions(record);
                    return;
                  }
                  if (key === 'edit') {
                    openEditTemplate(record);
                    return;
                  }
                  if (key === 'delete') {
                    Modal.confirm({
                      title: '删除模板',
                      content: deleteDisabled ? `该模板已有 ${associationCount} 个服务实例引用，不能删除。` : `确认删除模板 ${record.name}？`,
                      okText: '删除',
                      cancelText: '取消',
                      okButtonProps: { danger: true, disabled: deleteDisabled },
                      onOk: async () => {
                        if (deleteDisabled) return;
                        try {
                          await deleteTemplateMutation.mutateAsync(record);
                          message.success('模板已删除');
                        } catch (error: any) {
                          message.error(error?.response?.data?.message || '删除失败，模板可能存在引用');
                          throw error;
                        }
                      },
                    });
                  }
                },
              }}
            >
              <Button size="small" icon={<MoreOutlined />} loading={deleteTemplateMutation.isPending}>
                更多
              </Button>
            </Dropdown>
          </Space>
        );
      },
    },
  ];

  const appColumns: TableColumnsType<DeliveryApp> = [
    { title: '服务', dataIndex: 'serviceName', key: 'serviceName' },
    { title: '项目', dataIndex: 'projectId', key: 'projectId', render: (value: number) => projectNameById.get(value) || value },
    { title: '环境', dataIndex: 'environmentId', key: 'environmentId', render: (value: number) => environmentNameById.get(value) || value },
    { title: '模板', dataIndex: 'templateId', key: 'templateId', render: (value: number) => templateNameById.get(value) || value },
    { title: 'Chart 版本', dataIndex: 'chartVersion', key: 'chartVersion' },
    { title: 'Argo 应用', dataIndex: 'argocdAppName', key: 'argocdAppName' },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (value: string) => <Tag color={statusColor[value] || 'default'}>{value}</Tag>,
    },
    {
      title: '操作',
      key: 'actions',
      width: 220,
      render: (_: unknown, record: DeliveryApp) => {
        const active = record.status === 'active';
        const runtimeReadable = active || record.status === 'decommissioning';
        const disabled = !active;
        const inDecommission = record.status === 'decommissioning';
        return (
          <Space size={4}>
            <Button size="small" disabled={!runtimeReadable} onClick={() => showAppRuntimeStatus(record)}>
              状态
            </Button>
            <Button
              size="small"
              disabled={disabled}
              loading={syncAppMutation.isPending}
              onClick={async () => {
                try {
                  await syncAppMutation.mutateAsync(record);
                  message.success('已触发同步');
                } catch {
                  message.error('同步失败，请检查 Argo CD 配置');
                }
              }}
            >
              Sync
            </Button>
            <Dropdown
              trigger={['click']}
              menu={{
                items: [
                  { key: 'runtimeStatus', label: '查看运行状态', disabled: !runtimeReadable },
                  { key: 'imageRelease', label: '创建版本发布单', disabled },
                  { key: 'decommissionPreview', label: '下线预览', disabled },
                  { key: 'decommission', label: '创建下线发布单', disabled: !active || inDecommission, danger: true },
                  { key: 'upgrade', label: '模板版本升级', disabled },
                  { key: 'promote', label: 'Promote', disabled },
                  { key: 'promote_full', label: 'Full Promote', disabled },
                  { key: 'abort', label: 'Abort', disabled, danger: true },
                  { key: 'retry', label: 'Retry', disabled },
                  { key: 'restart', label: 'Restart', disabled, danger: true },
                ],
                onClick: async ({ key }) => {
                  if (key === 'runtimeStatus') {
                    await showAppRuntimeStatus(record);
                    return;
                  }
                  if (key === 'imageRelease') {
                    openAppImageRelease(record);
                    return;
                  }
                  if (key === 'decommissionPreview') {
                    await openPreview(() => deliveryApi.previewAppDecommission(record.id));
                    return;
                  }
                  if (key === 'decommission') {
                    Modal.confirm({
                      title: '创建服务下线发布单',
                      content: `确认创建服务 ${record.serviceName} 的下线发布单？`,
                      okText: '创建',
                      cancelText: '取消',
                      okButtonProps: { danger: true, disabled: !active || inDecommission },
                      onOk: async () => {
                        if (!active || inDecommission) return;
                        try {
                          const release = await createAppDecommissionReleaseMutation.mutateAsync(record);
                          message.success('服务下线发布单已创建');
                          navigate(`/delivery/releases/${release.id}`);
                        } catch (error: any) {
                          message.error(error?.response?.data?.message || '创建服务下线发布单失败');
                          throw error;
                        }
                      },
                    });
                    return;
                  }
                  if (key === 'upgrade') {
                    await openAppTemplateUpgrade(record);
                    return;
                  }
                  const labelMap: Record<string, string> = {
                    promote: 'Promote',
                    promote_full: 'Full',
                    abort: 'Abort',
                    retry: 'Retry',
                    restart: 'Restart',
                  };
                  try {
                    await rolloutActionMutation.mutateAsync({
                      app: record,
                      action: key as 'promote' | 'promote_full' | 'abort' | 'retry' | 'restart',
                    });
                    message.success(`${labelMap[key] || key} 已触发`);
                  } catch {
                    message.error(`${labelMap[key] || key} 失败，请检查 Argo CD Rollout 权限`);
                  }
                },
              }}
            >
              <Button
                size="small"
                icon={<MoreOutlined />}
                loading={
                  rolloutActionMutation.isPending ||
                  createTemplateUpgradeReleaseMutation.isPending ||
                  createAppImageReleaseMutation.isPending ||
                  createAppDecommissionReleaseMutation.isPending
                }
              >
                更多
              </Button>
            </Dropdown>
          </Space>
        );
      },
    },
  ];

  const releaseColumns: TableColumnsType<DeliveryRelease> = [
    {
      title: '发布单',
      dataIndex: 'title',
      key: 'title',
      render: (value: string, record: DeliveryRelease) => <Link to={`/delivery/releases/${record.id}`}>{value}</Link>,
    },
    { title: '服务', dataIndex: 'appId', key: 'appId', render: (value: number) => appNameById.get(value) || value },
    { title: '环境', dataIndex: 'environmentId', key: 'environmentId', render: (value: number) => environmentNameById.get(value) || value },
    {
      title: '目标版本',
      key: 'target',
      ellipsis: true,
      render: (_: unknown, record: DeliveryRelease) => record.imageTag || record.targetChartVersion || record.targetAppStatus || '-',
    },
    { title: '目标分支', dataIndex: 'targetBranch', key: 'targetBranch', width: 130 },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 150,
      render: (value: string) => <Tag color={statusColor[value] || 'default'}>{releaseStatusText(value)}</Tag>,
    },
    {
      title: 'MR',
      dataIndex: 'mrUrl',
      key: 'mrUrl',
      ellipsis: true,
      render: (value: string, record: DeliveryRelease) =>
        value ? <a href={value} target="_blank" rel="noreferrer">{record.mrIid ? `!${record.mrIid}` : '查看 MR'}</a> : '-',
    },
    {
      title: '操作',
      key: 'actions',
      width: 300,
      render: (_: unknown, record: DeliveryRelease) => {
        const submitDisabled = record.status !== 'draft' && record.status !== 'rejected';
        const approveDisabled = record.status !== 'pending_approval';
        const createMRDisabled = !!record.mrUrl || record.status !== 'approved';
	        const refreshMRDisabled = !record.mrUrl || (record.status !== 'mr_created' && record.status !== 'approved');
	        const syncDisabled = record.status !== 'sync_pending';
	        const waitingPromote = record.status === 'waiting_promote';
	        const refreshRuntimeDisabled = record.status !== 'syncing' && record.status !== 'rollout_running' && !waitingPromote;
        const deleteDisabled = (record.status !== 'draft' && record.status !== 'rejected') || !!record.mrUrl;
	        const runPrimaryAction = async () => {
	          try {
            if (!submitDisabled) {
              await submitReleaseMutation.mutateAsync(record);
              message.success('已提交审批');
              return;
            }
            if (!approveDisabled) {
              await approveReleaseMutation.mutateAsync(record);
              message.success('已审批通过');
              return;
            }
            if (!createMRDisabled) {
              await createMergeRequestMutation.mutateAsync(record);
              message.success('MR 已创建');
              return;
            }
	            if (!syncDisabled) {
	              await syncReleaseMutation.mutateAsync(record);
	              message.success('已触发 Sync');
	              return;
	            }
	            if (waitingPromote) {
	              await approveRuntimeActionMutation.mutateAsync({ release: record, action: 'promote' });
	              message.success('运行期审批已记录，满足审批人数后会自动 Promote');
	              return;
	            }
	            if (!refreshRuntimeDisabled) {
	              await refreshReleaseRuntimeMutation.mutateAsync(record);
	              message.success('运行态已刷新');
            }
          } catch (error: any) {
            message.error(error?.response?.data?.message || '发布单操作失败');
          }
        };
        const primaryLabel = !submitDisabled
          ? '提审'
          : !approveDisabled
            ? '通过'
            : !createMRDisabled
	              ? '创建 MR'
	              : !syncDisabled
	                ? 'Sync'
	                : waitingPromote
	                  ? '审批 Promote'
	                  : !refreshRuntimeDisabled
	                    ? '刷新运行态'
	                    : '等待';
	        const primaryDisabled = submitDisabled && approveDisabled && createMRDisabled && syncDisabled && !waitingPromote && refreshRuntimeDisabled;
        return (
          <Space size={4}>
            <Button size="small" loading={previewLoading} onClick={() => openPreview(() => deliveryApi.previewRelease(record.id))}>
              预览
            </Button>
            <Button
              size="small"
              type="primary"
              disabled={primaryDisabled}
              loading={
                submitReleaseMutation.isPending ||
                approveReleaseMutation.isPending ||
                createMergeRequestMutation.isPending ||
	                syncReleaseMutation.isPending ||
	                refreshReleaseRuntimeMutation.isPending ||
	                approveRuntimeActionMutation.isPending
	              }
              onClick={runPrimaryAction}
            >
              {primaryLabel}
            </Button>
            <Dropdown
              trigger={['click']}
              menu={{
                items: [
	                  { key: 'reject', label: '驳回', disabled: approveDisabled, danger: true },
	                  { key: 'refreshMR', label: '刷新 MR 状态', disabled: refreshMRDisabled },
	                  { key: 'refreshRuntime', label: '刷新运行态', disabled: refreshRuntimeDisabled },
	                  { key: 'runtimePromoteFull', label: '审批 Full Promote', disabled: !waitingPromote },
	                  { key: 'runtimeAbort', label: '审批 Abort', disabled: !waitingPromote, danger: true },
	                  { key: 'runtimeRejectPromote', label: '拒绝 Promote', disabled: !waitingPromote, danger: true },
                  { key: 'reopen', label: '重新编辑', disabled: deleteDisabled },
                  { key: 'delete', label: '废弃草稿', disabled: deleteDisabled, danger: true },
	                ],
                onClick: async ({ key }) => {
                  try {
                    if (key === 'reopen') {
                      await reopenReleaseAsOnboard(record);
                      return;
                    }
                    if (key === 'delete') {
                      Modal.confirm({
                        title: '废弃发布单草稿',
                        content: '确认废弃该发布单？如果这是首次接入生成的草稿服务实例，也会一并删除，之后可以重新接入同名服务。',
                        okText: '废弃',
                        okButtonProps: { danger: true },
                        cancelText: '取消',
                        onOk: async () => {
                          await deleteReleaseMutation.mutateAsync(record);
                          message.success('发布单草稿已废弃');
                        },
                      });
                      return;
                    }
                    if (key === 'reject') {
                      await rejectReleaseMutation.mutateAsync(record);
                      message.success('已驳回');
                    }
                    if (key === 'refreshMR') {
                      await refreshReleaseMergeRequestMutation.mutateAsync(record);
                      message.success('MR 状态已刷新');
                    }
	                    if (key === 'refreshRuntime') {
	                      await refreshReleaseRuntimeMutation.mutateAsync(record);
	                      message.success('运行态已刷新');
	                    }
	                    if (key === 'runtimePromoteFull') {
	                      await approveRuntimeActionMutation.mutateAsync({ release: record, action: 'promote_full' });
	                      message.success('运行期审批已记录，满足审批人数后会自动 Full Promote');
	                    }
	                    if (key === 'runtimeAbort') {
	                      await approveRuntimeActionMutation.mutateAsync({ release: record, action: 'abort' });
	                      message.success('Abort 审批已记录，满足审批人数后会自动 Abort');
	                    }
	                    if (key === 'runtimeRejectPromote') {
	                      await rejectRuntimeActionMutation.mutateAsync({ release: record, stage: 'promote' });
	                      message.success('已拒绝 Promote，发布单已中止');
	                    }
                  } catch (error: any) {
                    message.error(error?.response?.data?.message || '发布单操作失败');
                  }
                },
              }}
            >
              <Button size="small" icon={<MoreOutlined />}>
                更多
              </Button>
            </Dropdown>
          </Space>
        );
      },
    },
  ];

  const templateVersionColumns: TableColumnsType<DeliveryTemplateVersion> = [
    { title: '版本', dataIndex: 'chartVersion', key: 'chartVersion' },
    { title: '默认', dataIndex: 'isDefault', key: 'isDefault', width: 80, render: (value: boolean) => value ? <Tag color="green">默认</Tag> : '-' },
    { title: '启用', dataIndex: 'enabled', key: 'enabled', width: 80, render: (value: boolean) => <Tag color={value ? 'green' : 'default'}>{value ? '是' : '否'}</Tag> },
    { title: '废弃', dataIndex: 'deprecated', key: 'deprecated', width: 80, render: (value: boolean) => <Tag color={value ? 'volcano' : 'default'}>{value ? '是' : '否'}</Tag> },
    { title: '说明', dataIndex: 'description', key: 'description', ellipsis: true },
    {
      title: '操作',
      key: 'actions',
      width: 150,
      render: (_: unknown, record: DeliveryTemplateVersion) => (
        <Space size="small">
          <Button
            size="small"
            disabled={record.isDefault || !record.enabled || record.deprecated || !versionTemplate}
            loading={setDefaultTemplateVersionMutation.isPending}
            onClick={async () => {
              if (!versionTemplate) return;
              try {
                await setDefaultTemplateVersionMutation.mutateAsync({ template: versionTemplate, version: record });
                message.success('默认版本已更新');
                await refreshTemplateVersions(versionTemplate);
              } catch (error: any) {
                message.error(error?.response?.data?.message || '设置默认版本失败');
              }
            }}
          >
            设默认
          </Button>
          <Button
            size="small"
            danger
            disabled={record.isDefault || !versionTemplate}
            loading={deleteTemplateVersionMutation.isPending}
            onClick={() => {
              if (!versionTemplate) return;
              Modal.confirm({
                title: '删除模板版本',
                content: `确认删除版本 ${record.chartVersion}？已被服务实例引用的版本会被后端拦截。`,
                okText: '删除',
                cancelText: '取消',
                okButtonProps: { danger: true, disabled: record.isDefault },
                onOk: async () => {
                  if (!versionTemplate || record.isDefault) return;
                  try {
                    await deleteTemplateVersionMutation.mutateAsync({ template: versionTemplate, version: record });
                    message.success('模板版本已删除');
                    await refreshTemplateVersions(versionTemplate);
                  } catch (error: any) {
                    message.error(error?.response?.data?.message || '删除模板版本失败');
                    throw error;
                  }
                },
              });
            }}
          >
            删除
          </Button>
        </Space>
      ),
    },
  ];

  const gitProviderColumns: TableColumnsType<DeliveryGitProvider> = [
    { title: '名称', dataIndex: 'name', key: 'name' },
    { title: 'GitLab 地址', dataIndex: 'baseUrl', key: 'baseUrl', ellipsis: true },
    { title: '默认分支', dataIndex: 'defaultBranch', key: 'defaultBranch', width: 120 },
    { title: 'Token', dataIndex: 'tokenSet', key: 'tokenSet', width: 100, render: (value: boolean) => <Tag color={value ? 'green' : 'default'}>{value ? '已配置' : '未配置'}</Tag> },
    { title: '默认', dataIndex: 'isDefault', key: 'isDefault', width: 90, render: (value: boolean) => value ? <Tag color="green">默认</Tag> : '-' },
    { title: '启用', dataIndex: 'enabled', key: 'enabled', width: 90, render: (value: boolean) => <Tag color={value ? 'green' : 'default'}>{value ? '是' : '否'}</Tag> },
    {
      title: '操作',
      key: 'actions',
      width: 160,
      render: (_: unknown, record: DeliveryGitProvider) => (
        <Space size="small">
          <Button size="small" onClick={() => openEditGitProvider(record)}>编辑</Button>
          <Button
            size="small"
            danger
            loading={deleteGitProviderMutation.isPending}
            onClick={() => Modal.confirm({
              title: '删除 GitLab 配置',
              content: `确认删除 ${record.name}？`,
              okText: '删除',
              okButtonProps: { danger: true },
              onOk: () => deleteGitProviderMutation.mutateAsync(record),
            })}
          >
            删除
          </Button>
        </Space>
      ),
    },
  ];

  const argoCDInstanceColumns: TableColumnsType<DeliveryArgoCDInstance> = [
    { title: '名称', dataIndex: 'name', key: 'name' },
    { title: 'Argo CD 地址', dataIndex: 'baseUrl', key: 'baseUrl', ellipsis: true },
    { title: '命名空间', dataIndex: 'namespace', key: 'namespace', width: 120 },
    { title: 'TLS', dataIndex: 'insecureSkipTlsVerify', key: 'insecureSkipTlsVerify', width: 110, render: (value: boolean) => <Tag color={value ? 'orange' : 'green'}>{value ? '跳过校验' : '校验证书'}</Tag> },
    { title: 'Token', dataIndex: 'tokenSet', key: 'tokenSet', width: 100, render: (value: boolean) => <Tag color={value ? 'green' : 'default'}>{value ? '已配置' : '未配置'}</Tag> },
    { title: '默认', dataIndex: 'isDefault', key: 'isDefault', width: 90, render: (value: boolean) => value ? <Tag color="green">默认</Tag> : '-' },
    {
      title: '状态',
      dataIndex: 'lastCheckStatus',
      key: 'lastCheckStatus',
      width: 100,
      render: (value: string) =>
        value ? <Tag color={value === 'ready' ? 'green' : value === 'warning' ? 'orange' : 'red'}>{value}</Tag> : '-',
    },
    {
      title: '最近检查',
      key: 'lastCheck',
      width: 280,
      render: (_: unknown, record: DeliveryArgoCDInstance) => (
        <Space direction="vertical" size={0}>
          <Text>{formatDateTime(record.lastCheckedAt) || '-'}</Text>
          <Text
            type={record.lastCheckStatus === 'error' ? 'danger' : record.lastCheckStatus === 'warning' ? 'warning' : 'secondary'}
            ellipsis={{ tooltip: record.lastCheckMessage || '-' }}
            style={{ maxWidth: 260 }}
          >
            {record.lastCheckMessage || '-'}
          </Text>
        </Space>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 220,
      render: (_: unknown, record: DeliveryArgoCDInstance) => (
        <Space size="small">
          <Button size="small" loading={checkArgoCDInstanceMutation.isPending} onClick={async () => {
            try {
              const result = await checkArgoCDInstanceMutation.mutateAsync(record);
              const detail = result.lastCheckMessage || '连接检查完成';
              if (result.lastCheckStatus === 'ready') {
                message.success(detail);
              } else if (result.lastCheckStatus === 'warning') {
                message.warning(detail, 6);
              } else {
                message.error(detail, 8);
              }
            } catch (error: any) {
              message.error(error?.response?.data?.message || '连接检查失败');
            }
          }}>检查</Button>
          <Button size="small" onClick={() => openEditArgoCDInstance(record)}>编辑</Button>
          <Button
            size="small"
            danger
            loading={deleteArgoCDInstanceMutation.isPending}
            onClick={() => Modal.confirm({
              title: '删除 Argo CD 实例',
              content: `确认删除 ${record.name}？已被环境引用时后端会拦截。`,
              okText: '删除',
              okButtonProps: { danger: true },
              onOk: () => deleteArgoCDInstanceMutation.mutateAsync(record),
            })}
          >
            删除
          </Button>
        </Space>
      ),
    },
  ];

  const pageItems = [
    {
      key: 'projects',
      label: '项目',
      children: (
        <Table rowKey="id" columns={projectColumns} dataSource={projectsQuery.data || []} loading={projectsQuery.isLoading} pagination={{ pageSize: 10 }} scroll={{ x: 'max-content' }} />
      ),
    },
    {
      key: 'environments',
      label: '环境',
      children: (
        <Table rowKey="id" columns={environmentColumns} dataSource={environmentsQuery.data || []} loading={environmentsQuery.isLoading} pagination={{ pageSize: 10 }} scroll={{ x: 'max-content' }} />
      ),
    },
    {
      key: 'clusters',
      label: '集群接入',
      children: (
        <Table rowKey="id" columns={clusterColumns} dataSource={clustersQuery.data || []} loading={clustersQuery.isLoading} pagination={{ pageSize: 10 }} scroll={{ x: 'max-content' }} />
      ),
    },
    {
      key: 'templates',
      label: '模板',
      children: (
        <Table rowKey="id" columns={templateColumns} dataSource={templatesQuery.data || []} loading={templatesQuery.isLoading} pagination={{ pageSize: 10 }} scroll={{ x: 'max-content' }} />
      ),
    },
    {
      key: 'apps',
      label: '服务实例',
      children: (
        <Table rowKey="id" columns={appColumns} dataSource={appsQuery.data || []} loading={appsQuery.isLoading} pagination={{ pageSize: 10 }} scroll={{ x: 'max-content' }} />
      ),
    },
    {
      key: 'releases',
      label: '发布单',
      children: (
        <Table rowKey="id" columns={releaseColumns} dataSource={releasesQuery.data || []} loading={releasesQuery.isLoading} pagination={{ pageSize: 10 }} scroll={{ x: 'max-content' }} />
      ),
    },
    {
      key: 'settings',
      label: '平台配置',
      children: (
        <Space direction="vertical" className="w-full" size="large">
          <div className="border border-gray-200 rounded p-4">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold m-0">默认策略</h3>
                <Text type="secondary">用于没有单独审批策略的环境，以及默认 GitLab / Argo CD 选择。</Text>
              </div>
            </div>
            <Form
              key={platformSettingQuery.data?.updatedAt || 'platform-setting'}
              layout="vertical"
              initialValues={{
                defaultGitProviderId: platformSettingQuery.data?.defaultGitProviderId,
                defaultArgoCDInstanceId: platformSettingQuery.data?.defaultArgoCDInstanceId,
                uatRequiredApprovals: platformSettingQuery.data?.uatRequiredApprovals ?? 1,
                prodRequiredApprovals: platformSettingQuery.data?.prodRequiredApprovals ?? 2,
                allowUatSelfApprove: platformSettingQuery.data?.allowUatSelfApprove ?? true,
                allowProdSelfApprove: platformSettingQuery.data?.allowProdSelfApprove ?? false,
              }}
              onFinish={async (values) => {
                try {
                  await updatePlatformSettingMutation.mutateAsync(values);
                  message.success('平台默认策略已保存');
                } catch (error: any) {
                  message.error(error?.response?.data?.message || '保存平台默认策略失败');
                }
              }}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Form.Item name="defaultGitProviderId" label="默认 GitLab 配置">
                  <Select allowClear options={gitProviderOptions} placeholder="选择默认 GitLab" />
                </Form.Item>
                <Form.Item name="defaultArgoCDInstanceId" label="默认 Argo CD 实例">
                  <Select allowClear options={argoCDInstanceOptions} placeholder="选择默认 Argo CD" />
                </Form.Item>
                <Form.Item name="uatRequiredApprovals" label="UAT 默认审批人数">
                  <InputNumber min={1} className="w-full" />
                </Form.Item>
                <Form.Item name="prodRequiredApprovals" label="PROD 默认审批人数">
                  <InputNumber min={1} className="w-full" />
                </Form.Item>
                <Form.Item name="allowUatSelfApprove" label="UAT 允许自审" valuePropName="checked">
                  <Switch />
                </Form.Item>
                <Form.Item name="allowProdSelfApprove" label="PROD 允许自审" valuePropName="checked">
                  <Switch />
                </Form.Item>
              </div>
              <Button type="primary" htmlType="submit" loading={updatePlatformSettingMutation.isPending}>
                保存默认策略
              </Button>
            </Form>
          </div>
          <div className="border border-gray-200 rounded p-4">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold m-0">GitLab 配置</h3>
                <Text type="secondary">用于创建分支、提交 GitOps 文件和创建 MR。</Text>
              </div>
              <Button type="primary" onClick={() => openCreateModal('gitProvider')}>新建 GitLab</Button>
            </div>
            <Table rowKey="id" columns={gitProviderColumns} dataSource={gitProvidersQuery.data || []} loading={gitProvidersQuery.isLoading} pagination={false} />
          </div>
          <div className="border border-gray-200 rounded p-4">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold m-0">Argo CD 实例</h3>
                <Text type="secondary">环境会绑定具体 Argo CD 实例，发布详情可跳转到对应 Application。</Text>
              </div>
              <Button type="primary" onClick={() => openCreateModal('argocdInstance')}>新建 Argo CD</Button>
            </div>
            <Table rowKey="id" columns={argoCDInstanceColumns} dataSource={argoCDInstancesQuery.data || []} loading={argoCDInstancesQuery.isLoading} pagination={false} />
          </div>
        </Space>
      ),
    },
  ];
  const currentPage = pageItems.find((item) => item.key === activeTab) || pageItems[0];

  return (
    <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold m-0">GitOps发布</h1>
          <Text type="secondary">基于 GitLab MR、Argo CD 和 GitOps 仓库管理项目发布。</Text>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={refreshAll}>
            刷新
          </Button>
          {activeTab === 'apps' && (
            <Button type="primary" onClick={() => openCreateModal('onboard')}>
              接入服务
            </Button>
          )}
          {activeTab !== 'apps' && activeTab !== 'settings' && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreateModal(activeTab)}>
              新建
            </Button>
          )}
        </Space>
      </div>

      <div className="bg-white border border-gray-200 rounded p-4">
        <div className="mb-4">
          <h2 className="text-lg font-semibold m-0">{currentPage.label}</h2>
        </div>
        {currentPage.children}
      </div>

      <Modal
        title={modalTitle(modalType, editingTemplate, editingProject)}
        open={!!modalType}
        onCancel={closeModal}
        onOk={submitCreate}
        footer={
          modalType === 'onboard'
            ? [
                onboardStep > 0 ? (
                  <Button key="prev" onClick={previousOnboardStep}>
                    上一步
                  </Button>
                ) : null,
                onboardStep < 3 ? (
                  <Button key="next" type="primary" onClick={nextOnboardStep}>
                    下一步
                  </Button>
                ) : null,
                <Button key="preview" disabled={onboardStep !== 3} loading={previewLoading} onClick={previewOnboard}>
                  预览变更
                </Button>,
                <Button key="cancel" onClick={closeModal}>
                  取消
                </Button>,
                <Button key="submit" type="primary" disabled={onboardStep !== 3} loading={onboardServiceMutation.isPending} onClick={submitCreate}>
                  确认接入
                </Button>,
              ]
            : undefined
        }
        width={modalType === 'onboard' ? 1180 : 760}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          {modalType === 'onboard'
            ? renderOnboardWizard(onboardStep, projectOptions, environmentOptions, templateOptions, selectedOnboardTemplate)
            : renderModalFields(modalType, projectOptions, environmentOptions, appOptions, argoCDInstanceOptions, clusterOptions)}
        </Form>
      </Modal>

      <Modal
        title={`${versionTemplate?.name || ''} 版本管理`}
        open={templateVersionModalOpen}
        onCancel={() => setTemplateVersionModalOpen(false)}
        footer={<Button onClick={() => setTemplateVersionModalOpen(false)}>关闭</Button>}
        width={980}
        destroyOnHidden
      >
        <Space direction="vertical" className="w-full" size="middle">
          <Form form={templateVersionForm} layout="vertical">
            <Space.Compact block>
              <Form.Item name="chartVersion" label="Chart 版本" className="w-1/3" rules={[{ required: true }]}>
                <Input placeholder="rollout-service-v0.2.0" />
              </Form.Item>
              <Form.Item name="enabled" label="启用" className="w-1/3" valuePropName="checked">
                <Switch />
              </Form.Item>
              <Form.Item name="deprecated" label="废弃" className="w-1/3" valuePropName="checked">
                <Switch />
              </Form.Item>
            </Space.Compact>
            <Form.Item name="valuesSchema" label="Values Schema">
              <Input.TextArea rows={4} placeholder="可选，填写该版本对应的 JSON Schema" />
            </Form.Item>
            <Form.Item name="description" label="版本说明">
              <Input.TextArea rows={2} />
            </Form.Item>
            <Button type="primary" loading={createTemplateVersionMutation.isPending} onClick={submitTemplateVersion}>
              新增版本
            </Button>
          </Form>
          <Table rowKey="id" columns={templateVersionColumns} dataSource={templateVersions} pagination={false} />
        </Space>
      </Modal>

      <Modal
        title={`${imageReleaseApp?.serviceName || ''} 创建版本发布单`}
        open={imageReleaseModalOpen}
        onCancel={() => setImageReleaseModalOpen(false)}
        footer={[
          <Button key="preview" loading={previewLoading} onClick={previewAppImageRelease}>
            预览变更
          </Button>,
          <Button key="cancel" onClick={() => setImageReleaseModalOpen(false)}>
            取消
          </Button>,
          <Button key="submit" type="primary" loading={createAppImageReleaseMutation.isPending} onClick={submitAppImageRelease}>
            创建发布单
          </Button>,
        ]}
        width={640}
        destroyOnHidden
      >
        <Alert
          type="info"
          showIcon
          message="创建后会进入发布单流程，按审批、MR、Sync 顺序推进，不会直接修改运行中服务。"
          className="mb-4"
        />
        <Form form={imageReleaseForm} layout="vertical">
          <Form.Item name="imageTag" label="目标镜像 Tag" rules={[{ required: true }]}>
            <Input placeholder="uat-20260625.1" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`${upgradeApp?.serviceName || ''} 模板版本升级`}
        open={upgradeModalOpen}
        onCancel={() => setUpgradeModalOpen(false)}
        footer={[
          <Button key="preview" loading={previewLoading} onClick={previewAppTemplateUpgrade}>
            预览变更
          </Button>,
          <Button key="cancel" onClick={() => setUpgradeModalOpen(false)}>
            取消
          </Button>,
          <Button key="submit" type="primary" loading={createTemplateUpgradeReleaseMutation.isPending} onClick={submitAppTemplateUpgrade}>
            创建发布单
          </Button>,
        ]}
        width={640}
        destroyOnHidden
      >
        <Alert type="info" showIcon message={`当前 Chart 版本：${upgradeApp?.chartVersion || '-'}`} className="mb-4" />
        <Form form={upgradeForm} layout="vertical">
          <Form.Item name="chartVersion" label="目标模板版本" rules={[{ required: true }]}>
            <Select
              placeholder="选择目标版本"
              options={upgradeVersions.map((item) => ({
                label: `${item.chartVersion}${item.isDefault ? '（默认）' : ''}`,
                value: item.chartVersion,
              }))}
            />
          </Form.Item>
        </Form>
      </Modal>

      <DeliveryPreviewDrawer
        open={previewOpen}
        preview={preview}
        onClose={() => setPreviewOpen(false)}
      />

      <Modal
        title={`${selectedCluster?.name || ''} 生成接入 YAML`}
        open={onboardingConfigOpen}
        onCancel={() => setOnboardingConfigOpen(false)}
        onOk={submitClusterOnboarding}
        confirmLoading={generateClusterOnboardingMutation.isPending}
        okText="生成"
        cancelText="取消"
        width={680}
      >
        <Alert
          type="info"
          showIcon
          message="namespace 级适合只部署到固定命名空间；cluster 级适合模板需要 PV、Namespace、集群级 Ingress 等资源。"
          className="mb-4"
        />
        <Form form={onboardingForm} layout="vertical">
          <Form.Item name="namespace" label="ServiceAccount 命名空间" rules={[{ required: true }]}>
            <Input placeholder="default" />
          </Form.Item>
          <Form.Item name="serviceAccountName" label="ServiceAccount 名称" rules={[{ required: true }]}>
            <Input placeholder="argocd-delivery-manager" />
          </Form.Item>
          <Form.Item name="permissionMode" label="权限范围" rules={[{ required: true }]}>
            <Select
              options={[
                { label: 'namespace 级：仅管理默认命名空间内资源', value: 'namespace' },
                { label: 'cluster 级：允许管理集群级资源', value: 'cluster' },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`${selectedCluster?.name || ''} 接入 YAML`}
        open={!!onboardingResult}
        onCancel={() => setOnboardingResult(null)}
        footer={[
          <Button key="copy" icon={<CopyOutlined />} onClick={copyClusterOnboardingYAML}>
            复制 YAML
          </Button>,
          <Button key="download" icon={<DownloadOutlined />} onClick={downloadClusterOnboardingYAML}>
            下载
          </Button>,
          <Button key="close" type="primary" onClick={() => setOnboardingResult(null)}>
            关闭
          </Button>,
        ]}
        width={920}
      >
        {onboardingResult && (
          <Space direction="vertical" className="w-full" size="middle">
            <Text type="secondary">先在业务集群执行下面的 YAML，再使用命令导出 server、token、caData 并回填注册。</Text>
            <Space>
              <Tag color={onboardingResult.permissionMode === 'cluster' ? 'volcano' : 'blue'}>
                {onboardingResult.permissionMode === 'cluster' ? 'cluster 级权限' : 'namespace 级权限'}
              </Tag>
              <Tag>{onboardingResult.serviceAccountName}</Tag>
              <Tag>{onboardingResult.namespace}</Tag>
            </Space>
            <Input.TextArea value={onboardingResult.manifest} rows={16} readOnly />
            <Input addonBefore="Token" value={onboardingResult.tokenCommand} readOnly />
            <Input addonBefore="Server" value={onboardingResult.serverCommand} readOnly />
            <Input addonBefore="CA" value={onboardingResult.caCommand} readOnly />
          </Space>
        )}
      </Modal>

      <Modal
        title={`${selectedCluster?.name || ''} 注册到 Argo CD`}
        open={registerModalOpen}
        onCancel={() => setRegisterModalOpen(false)}
        onOk={submitClusterRegister}
        confirmLoading={registerClusterMutation.isPending}
        width={760}
      >
        <Form form={registerForm} layout="vertical">
          <Form.Item name="apiServer" label="API Server" rules={[{ required: true }]}>
            <Input placeholder="https://x.x.x.x:6443" />
          </Form.Item>
          <Form.Item name="token" label="ServiceAccount Token" rules={[{ required: true }]}>
            <Input.TextArea rows={4} placeholder="kubectl -n default create token argocd-delivery-manager 的输出" />
          </Form.Item>
          <Form.Item name="caData" label="CA Data">
            <Input.TextArea rows={3} placeholder="certificate-authority-data，开启 insecure 时可不填" />
          </Form.Item>
          <Form.Item name="clusterResources" label="允许管理集群级资源" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item name="insecure" label="跳过 TLS 校验" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

function modalTitle(type: ModalType, editingTemplate?: DeliveryTemplate | null, editingProject?: DeliveryProject | null) {
  if (type === 'projects' && editingProject) {
    return '编辑项目';
  }
  if (type === 'templates' && editingTemplate) {
    return '编辑模板';
  }
  const titles: Record<Exclude<ModalType, null>, string> = {
    projects: '新建项目',
    environments: '新建环境',
    clusters: '新建集群接入',
    templates: '新建模板',
    releases: '新建发布单',
    onboard: '接入服务并生成 GitOps 文件',
    gitProvider: 'GitLab 配置',
    argocdInstance: 'Argo CD 实例',
  };
  return type ? titles[type] : '';
}

function defaultOnboardFormValues() {
  return {
    replicas: 1,
    imagePullPolicy: 'Always',
    stdin: false,
    tty: false,
    privileged: false,
    containerPorts: [{ name: 'http', containerPort: 8080, protocol: 'TCP' }],
    servicePorts: [{ name: 'http', port: 80, targetPort: 'http', protocol: 'TCP' }],
    envVars: [],
    localVolumes: [],
    emptyDirVolumes: [],
    pvcMounts: [],
    readinessEnabled: true,
    readinessType: 'http',
    readinessPath: '/ready',
    readinessPort: 'http',
    readinessScheme: 'HTTP',
    readinessHttpHeaders: [],
    readinessInitialDelaySeconds: 3,
    readinessPeriodSeconds: 10,
    readinessTimeoutSeconds: 1,
    readinessSuccessThreshold: 1,
    readinessFailureThreshold: 3,
    livenessEnabled: true,
    livenessType: 'http',
    livenessPath: '/live',
    livenessPort: 'http',
    livenessScheme: 'HTTP',
    livenessHttpHeaders: [],
    livenessInitialDelaySeconds: 3,
    livenessPeriodSeconds: 10,
    livenessTimeoutSeconds: 1,
    livenessSuccessThreshold: 1,
    livenessFailureThreshold: 3,
    cpuRequest: '100m',
    memoryRequest: '128Mi',
    cpuLimit: '500m',
    memoryLimit: '512Mi',
    configMapEnabled: false,
    secretEnabled: false,
    rolloutStrategyType: 'canary',
    canaryMaxUnavailableValue: 0,
    canaryMaxUnavailableUnit: '',
    canaryMaxSurgeValue: 25,
    canaryMaxSurgeUnit: '%',
    canarySteps: [
      { weight: 10, pauseType: 'duration', duration: '300s' },
      { weight: 50, pauseType: 'duration', duration: '300s' },
      { weight: 100, pauseType: 'none' },
    ],
    blueGreenAutoPromotion: false,
    blueGreenAutoPromotionSeconds: 0,
    blueGreenScaleDownDelaySeconds: 30,
    blueGreenPreviewReplicaCount: undefined,
    rolloutMinReadySeconds: 0,
    nodeAffinityRows: [],
    podAffinityRows: [],
    podAntiAffinityRows: [],
    tolerationRows: [],
    startupEnabled: false,
    startupType: 'http',
    startupPath: '/startup',
    startupPort: 'http',
    startupScheme: 'HTTP',
    startupHttpHeaders: [],
    startupInitialDelaySeconds: 3,
    startupPeriodSeconds: 10,
    startupTimeoutSeconds: 1,
    startupSuccessThreshold: 1,
    startupFailureThreshold: 3,
    autoscalingEnabled: false,
    autoscalingMinReplicas: 1,
    autoscalingMaxReplicas: 3,
    autoscalingCpu: 80,
    scheduledScalingEnabled: false,
    scheduledScalingTimezone: 'Asia/Shanghai',
    scheduledScalingStart: '0 9 * * *',
    scheduledScalingEnd: '0 18 * * *',
    scheduledScalingReplicas: 3,
    persistenceEnabled: false,
    dnsPolicy: 'ClusterFirst',
    restartPolicy: 'Always',
    terminationGracePeriodSeconds: 30,
  };
}

function normalizeOnboardValues(values: any): OnboardDeliveryServiceRequest {
  const podYaml = mergePodYaml(values);
  const volumeResult = buildVolumeYAML(values.localVolumes, values.emptyDirVolumes, values.pvcMounts);
  return {
    ...values,
    imagePullSecrets: parseListText(values.imagePullSecretsText),
    command: parseListText(values.commandText),
    args: parseListText(values.argsText),
    postStartCommand: parseListText(values.postStartCommandText),
    preStopCommand: parseListText(values.preStopCommandText),
    canaryMaxUnavailable: formatRolloutAmount(values.canaryMaxUnavailableValue, values.canaryMaxUnavailableUnit),
    canaryMaxSurge: formatRolloutAmount(values.canaryMaxSurgeValue, values.canaryMaxSurgeUnit),
    canaryStepsYaml: buildCanaryStepsYAML(values.canarySteps),
    readinessCommand: parseListText(values.readinessCommandText),
    readinessHttpHeaders: normalizeHeaders(values.readinessHttpHeaders),
    livenessCommand: parseListText(values.livenessCommandText),
    livenessHttpHeaders: normalizeHeaders(values.livenessHttpHeaders),
    startupCommand: parseListText(values.startupCommandText),
    startupHttpHeaders: normalizeHeaders(values.startupHttpHeaders),
    containerPort: firstNumber(values.containerPorts?.[0]?.containerPort, 8080),
    servicePort: firstNumber(values.servicePorts?.[0]?.port, 80),
    containerPortsYaml: buildContainerPortsYAML(values.containerPorts),
    servicePortsYaml: buildServicePortsYAML(values.servicePorts),
    containerEnvYaml: buildEnvVarsYAML(values.envVars),
    volumeMountsYaml: volumeResult.volumeMountsYaml,
    volumesYaml: volumeResult.volumesYaml,
    configMapData: values.configMapEnabled ? rowsToRecord(values.configMapRows) : {},
    secretData: values.secretEnabled ? rowsToRecord(values.secretRows) : {},
    podYaml,
    extraValuesYaml: objectToSimpleYAML(values.templateValues),
  };
}

async function validateAndGetOnboardValues(form: FormInstance): Promise<any> {
  await form.validateFields(['projectId', 'environmentId', 'templateId', 'serviceName', 'imageRepository', 'imageTag']);
  return form.getFieldsValue(true);
}

type TemplateSchemaProperty = {
  type?: string;
  title?: string;
  description?: string;
  default?: string | number | boolean;
  enum?: Array<string | number | boolean>;
};

function parseTemplateValuesSchema(template?: DeliveryTemplate): { properties: Record<string, TemplateSchemaProperty>; required: string[] } | null {
  const raw = template?.valuesSchema?.trim();
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.properties || typeof parsed.properties !== 'object') {
      return null;
    }
    return {
      properties: parsed.properties,
      required: Array.isArray(parsed.required) ? parsed.required : [],
    };
  } catch {
    return null;
  }
}

function renderTemplateSchemaFields(template?: DeliveryTemplate) {
  const schema = parseTemplateValuesSchema(template);
  if (!schema) {
    return null;
  }
  const entries = Object.entries(schema.properties);
  if (!entries.length) {
    return null;
  }
  return (
    <>
      <Alert type="info" showIcon message="以下字段来自模板 Values Schema，会追加写入服务 values 文件。" />
      {entries.map(([key, property]) => {
        const label = property.title || key;
        const rules = schema.required.includes(key) ? [{ required: true, message: `请填写${label}` }] : undefined;
        if (property.enum?.length) {
          return (
            <Form.Item key={key} name={['templateValues', key]} label={label} rules={rules} tooltip={property.description}>
              <Select options={property.enum.map((item) => ({ label: String(item), value: item }))} placeholder={property.description} />
            </Form.Item>
          );
        }
        if (property.type === 'boolean') {
          return (
            <Form.Item key={key} name={['templateValues', key]} label={label} valuePropName="checked" tooltip={property.description}>
              <Switch />
            </Form.Item>
          );
        }
        if (property.type === 'number' || property.type === 'integer') {
          return (
            <Form.Item key={key} name={['templateValues', key]} label={label} rules={rules} tooltip={property.description}>
              <InputNumber className="w-full" placeholder={property.description} />
            </Form.Item>
          );
        }
        if (property.type === 'object' || property.type === 'array') {
          return (
            <Form.Item key={key} name={['templateValues', key]} label={label} rules={rules} tooltip={property.description}>
              <Input disabled placeholder="复杂对象请在模板 Schema 中拆分为具体字段后填写" />
            </Form.Item>
          );
        }
        return (
          <Form.Item key={key} name={['templateValues', key]} label={label} rules={rules} tooltip={property.description}>
            <Input placeholder={property.description} />
          </Form.Item>
        );
      })}
    </>
  );
}

function renderOnboardWizard(
  step: number,
  projectOptions: Array<{ label: string; value: number }>,
  environmentOptions: Array<{ label: string; value: number }>,
  templateOptions: Array<{ label: string; value: number }>,
  selectedTemplate?: DeliveryTemplate
) {
  const steps = [
    { title: '应用基本信息' },
    { title: '容器配置' },
    { title: '高级配置' },
    { title: '创建完成' },
  ];
  return (
    <div className="space-y-5">
      <Steps current={step} items={steps} />
      <div className="grid grid-cols-[1fr_220px] gap-5">
        <div className="space-y-4">
          {step === 0 && (
            <div className="border border-gray-200 rounded p-5">
              <h3 className="text-base font-semibold mt-0 mb-4">应用基本信息</h3>
              <div className="grid grid-cols-2 gap-x-4">
                <Form.Item name="projectId" label="项目" rules={[{ required: true }]}>
                  <Select options={projectOptions} placeholder="选择项目" />
                </Form.Item>
                <Form.Item name="environmentId" label="环境" rules={[{ required: true }]}>
                  <Select options={environmentOptions} placeholder="选择环境" />
                </Form.Item>
                <Form.Item name="templateId" label="模板" rules={[{ required: true }]}>
                  <Select options={templateOptions} placeholder="选择模板" />
                </Form.Item>
                <Form.Item
                  name="chartVersion"
                  label="模板版本"
                  tooltip="该服务使用的 Helm Chart targetRevision。不填时，优先使用模板版本列表中已设为默认的启用版本；没有默认版本时再使用模板管理中的默认 Chart 版本。"
                >
                  <Input placeholder="不填则使用模板默认版本，例如 v0.1.0" />
                </Form.Item>
                <Form.Item
                  name="serviceName"
                  label="服务名称"
                  tooltip="当前要部署的具体服务实例名称，会用于 GitOps 文件路径、Argo CD Application、Helm release 和 Kubernetes 资源名。"
                  rules={[
                    { required: true },
                    { pattern: /^[a-z0-9]([-a-z0-9]{0,61}[a-z0-9])?$/, message: '仅支持小写字母、数字和短划线，不能以短划线开头或结尾' },
                  ]}
                >
                  <Input placeholder="例如 online-cashier，会用于资源名和 GitOps 文件路径" />
                </Form.Item>
                <Form.Item
                  name="argocdAppName"
                  label="Argo CD 应用名"
                  tooltip="Argo CD 中 Application 资源的名称。不填则自动生成：服务名称-环境名。用于 Argo CD 展示、同步、状态查询和 Rollout 操作定位。"
                >
                  <Input placeholder="不填则自动生成：服务名称-环境名，例如 online-cashier-uat" />
                </Form.Item>
                <Form.Item name="replicas" label="副本数量">
                  <InputNumber min={1} className="w-full" />
                </Form.Item>
                <Form.Item
                  name="partOf"
                  label="所属业务系统"
                  tooltip="仅作为资源归属标签 app.kubernetes.io/part-of，用于分组、检索、监控和成本归属，不影响资源名。"
                >
                  <Input placeholder="例如 online-pay，仅作为资源归属标签" />
                </Form.Item>
              </div>
            </div>
          )}

          {step === 1 && (
            <>
              <div className="border border-gray-200 rounded p-5">
                <h3 className="text-base font-semibold mt-0 mb-4">基本配置</h3>
                <Form.Item name="imageRepository" label="镜像名称" rules={[{ required: true }]}>
                  <Input placeholder="registry.example.com/online-pay/online-cashier" />
                </Form.Item>
                <div className="grid grid-cols-3 gap-x-4">
                  <Form.Item name="imageTag" label="镜像 Tag" rules={[{ required: true }]}>
                    <Input placeholder="uat-20260625.1" />
                  </Form.Item>
                  <Form.Item name="imagePullPolicy" label="镜像拉取策略">
                    <Select options={[{ label: 'Always', value: 'Always' }, { label: 'IfNotPresent', value: 'IfNotPresent' }]} />
                  </Form.Item>
                  <Form.Item name="imagePullSecretsText" label="镜像拉取 Secret">
                    <Input placeholder="多个用逗号或换行分隔" />
                  </Form.Item>
                </div>
                <div className="grid grid-cols-3 gap-x-4">
                  <Form.Item name="cpuRequest" label="所需 CPU">
                    <Input placeholder="100m" />
                  </Form.Item>
                  <Form.Item name="memoryRequest" label="所需内存">
                    <Input placeholder="128Mi" />
                  </Form.Item>
                  <Form.Item name="ephemeralStorageRequest" label="所需临时存储">
                    <Input placeholder="2Gi" />
                  </Form.Item>
                  <Form.Item name="cpuLimit" label="限制 CPU">
                    <Input placeholder="500m" />
                  </Form.Item>
                  <Form.Item name="memoryLimit" label="限制内存">
                    <Input placeholder="512Mi" />
                  </Form.Item>
                  <Form.Item name="ephemeralStorageLimit" label="限制临时存储">
                    <Input placeholder="2Gi" />
                  </Form.Item>
                </div>
                <div className="grid grid-cols-2 gap-x-4">
                  <Form.Item name="commandText" label="启动命令">
                    <Input placeholder='多个用逗号分隔，例如 /bin/sh,-c' />
                  </Form.Item>
                  <Form.Item name="argsText" label="启动参数">
                    <Input placeholder='多个用逗号分隔，例如 java,-jar,app.jar' />
                  </Form.Item>
                </div>
                <div className="grid grid-cols-2 gap-x-4">
                  <Form.Item name="postStartCommandText" label="启动后处理命令">
                    <Input placeholder='多个用逗号分隔，例如 /bin/sh,-c,echo started' />
                  </Form.Item>
                  <Form.Item name="preStopCommandText" label="停止前处理命令">
                    <Input placeholder='多个用逗号分隔，例如 /bin/sh,-c,sleep 10' />
                  </Form.Item>
                </div>
                <div className="grid grid-cols-3 gap-x-4">
                  <Form.Item name="stdin" label="stdin" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                  <Form.Item name="tty" label="tty" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                  <Form.Item name="privileged" label="特权容器" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </div>
              </div>
              <div className="border border-gray-200 rounded p-5">
                <h3 className="text-base font-semibold mt-0 mb-4">端口设置</h3>
                <Form.List name="containerPorts">
                  {(fields, { add, remove }) => (
                    <div className="mb-4">
                      <div className="flex items-center gap-3 mb-2">
                        <Text strong>容器端口</Text>
                        <Button type="link" size="small" onClick={() => add({ protocol: 'TCP' })}>
                          新增
                        </Button>
                      </div>
                      {fields.map((field) => (
                        <div
                          key={field.key}
                          className="grid grid-cols-[minmax(220px,1fr)_minmax(220px,1fr)_120px_88px] gap-2 mb-2 w-full"
                        >
                          <div className="min-w-0">
                            <Form.Item name={[field.name, 'name']} noStyle rules={[{ required: true }]}>
                              <Input placeholder="名称，例如 http" />
                            </Form.Item>
                          </div>
                          <div className="min-w-0">
                            <Form.Item name={[field.name, 'containerPort']} noStyle rules={[{ required: true }]}>
                              <InputNumber min={1} max={65535} style={{ width: '100%' }} placeholder="容器端口" />
                            </Form.Item>
                          </div>
                          <div className="min-w-0">
                            <Form.Item name={[field.name, 'protocol']} noStyle>
                              <Select className="w-full" options={[{ label: 'TCP', value: 'TCP' }, { label: 'UDP', value: 'UDP' }]} />
                            </Form.Item>
                          </div>
                          <Button className="w-full" danger onClick={() => remove(field.name)}>
                            删除
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </Form.List>
                <Form.List name="servicePorts">
                  {(fields, { add, remove }) => (
                    <div>
                      <div className="flex items-center gap-3 mb-2">
                        <Text strong>Service 端口</Text>
                        <Button type="link" size="small" onClick={() => add({ protocol: 'TCP' })}>
                          新增
                        </Button>
                      </div>
                      {fields.map((field) => (
                        <div
                          key={field.key}
                          className="grid grid-cols-[minmax(180px,1fr)_minmax(180px,0.8fr)_minmax(180px,1fr)_120px_88px] gap-2 mb-2 w-full"
                        >
                          <div className="min-w-0">
                            <Form.Item name={[field.name, 'name']} noStyle rules={[{ required: true }]}>
                              <Input placeholder="名称，例如 http" />
                            </Form.Item>
                          </div>
                          <div className="min-w-0">
                            <Form.Item name={[field.name, 'port']} noStyle rules={[{ required: true }]}>
                              <InputNumber min={1} max={65535} style={{ width: '100%' }} placeholder="服务端口" />
                            </Form.Item>
                          </div>
                          <div className="min-w-0">
                            <Form.Item name={[field.name, 'targetPort']} noStyle>
                              <Input placeholder="目标端口名或端口" />
                            </Form.Item>
                          </div>
                          <div className="min-w-0">
                            <Form.Item name={[field.name, 'protocol']} noStyle>
                              <Select className="w-full" options={[{ label: 'TCP', value: 'TCP' }, { label: 'UDP', value: 'UDP' }]} />
                            </Form.Item>
                          </div>
                          <Button className="w-full" danger onClick={() => remove(field.name)}>
                            删除
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </Form.List>
              </div>
              <div className="border border-gray-200 rounded p-5">
                <h3 className="text-base font-semibold mt-0 mb-4">环境变量</h3>
                <Form.List name="envVars">
                  {(fields, { add, remove }) => (
                    <>
                      <Button type="link" size="small" className="mb-2" onClick={() => add({ type: 'literal' })}>
                        新增
                      </Button>
                      {fields.map((field) => (
                        <Space.Compact key={field.key} block className="mb-2">
                          <Form.Item name={[field.name, 'type']} noStyle>
                            <Select
                              options={[
                                { label: '自定义', value: 'literal' },
                                { label: 'Pod 字段', value: 'fieldRef' },
                                { label: 'ConfigMap 引用', value: 'configMapKeyRef' },
                                { label: 'Secret 引用', value: 'secretKeyRef' },
                              ]}
                            />
                          </Form.Item>
                          <Form.Item name={[field.name, 'name']} noStyle rules={[{ required: true }]}>
                            <Input placeholder="变量名称，例如 SPRING_PROFILES_ACTIVE" />
                          </Form.Item>
                          <Form.Item name={[field.name, 'value']} noStyle rules={[{ required: true }]}>
                            <Input placeholder="变量值；引用格式为 名称:key" />
                          </Form.Item>
                          <Button danger onClick={() => remove(field.name)}>
                            删除
                          </Button>
                        </Space.Compact>
                      ))}
                    </>
                  )}
                </Form.List>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="border border-gray-200 rounded p-5">
                <h3 className="text-base font-semibold mt-0 mb-4">健康检查</h3>
                <ProbeConfigSection title="存活检查" prefix="liveness" />
                <ProbeConfigSection title="就绪检查" prefix="readiness" />
                <ProbeConfigSection title="启动探测" prefix="startup" />
              </div>
              <div className="border border-gray-200 rounded p-5">
                <h3 className="text-base font-semibold mt-0 mb-4">数据卷</h3>
                <Form.Item name="persistenceEnabled" label="启用 PVC" valuePropName="checked">
                  <Switch />
                </Form.Item>
                <Form.Item noStyle shouldUpdate={(prev, current) => prev.persistenceEnabled !== current.persistenceEnabled}>
                  {({ getFieldValue }) =>
                    getFieldValue('persistenceEnabled') ? (
                      <div className="grid grid-cols-3 gap-x-4">
                        <Form.Item name="pvcName" label="PVC 名称" rules={[{ required: true }]}>
                          <Input placeholder="online-cashier-data" />
                        </Form.Item>
                        <Form.Item name="pvcSize" label="PVC 容量" rules={[{ required: true }]}>
                          <Input placeholder="10Gi" />
                        </Form.Item>
                        <Form.Item name="storageClassName" label="StorageClass">
                          <Input placeholder="可选" />
                        </Form.Item>
                      </div>
                    ) : null
                  }
                </Form.Item>
                <Form.List name="localVolumes">
                  {(fields, { add, remove }) => (
                    <div className="mb-4">
                      <div className="flex items-center gap-3 mb-2">
                        <Text strong>本地存储</Text>
                        <Button type="link" size="small" onClick={() => add()}>
                          新增
                        </Button>
                      </div>
                      {fields.map((field) => (
                        <Space.Compact key={field.key} block className="mb-2">
                          <Form.Item name={[field.name, 'name']} noStyle rules={[{ required: true }]}>
                            <Input placeholder="名称，例如 log-volume" />
                          </Form.Item>
                          <Form.Item name={[field.name, 'hostPath']} noStyle rules={[{ required: true }]}>
                            <Input placeholder="主机路径，例如 /data/logs" />
                          </Form.Item>
                          <Form.Item name={[field.name, 'mountPath']} noStyle rules={[{ required: true }]}>
                            <Input placeholder="容器路径，例如 /logs" />
                          </Form.Item>
                          <Form.Item name={[field.name, 'subPath']} noStyle>
                            <Input placeholder="子路径，可选" />
                          </Form.Item>
                          <Button danger onClick={() => remove(field.name)}>
                            删除
                          </Button>
                        </Space.Compact>
                      ))}
                    </div>
                  )}
                </Form.List>
                <Form.List name="emptyDirVolumes">
                  {(fields, { add, remove }) => (
                    <div className="mb-4">
                      <div className="flex items-center gap-3 mb-2">
                        <Text strong>空目录 emptyDir</Text>
                        <Button type="link" size="small" onClick={() => add({ medium: 'default' })}>
                          新增
                        </Button>
                      </div>
                      {fields.map((field) => (
                        <Space.Compact key={field.key} block className="mb-2">
                          <Form.Item name={[field.name, 'name']} noStyle rules={[{ required: true }]}>
                            <Input placeholder="名称，例如 tmp-volume" />
                          </Form.Item>
                          <Form.Item name={[field.name, 'mountPath']} noStyle rules={[{ required: true }]}>
                            <Input placeholder="容器路径，例如 /tmp" />
                          </Form.Item>
                          <Form.Item name={[field.name, 'subPath']} noStyle>
                            <Input placeholder="子路径，可选" />
                          </Form.Item>
                          <Form.Item name={[field.name, 'medium']} noStyle>
                            <Select
                              placeholder="介质"
                              options={[
                                { label: '默认磁盘', value: 'default' },
                                { label: '内存 Memory', value: 'Memory' },
                              ]}
                            />
                          </Form.Item>
                          <Form.Item name={[field.name, 'sizeLimit']} noStyle>
                            <Input placeholder="容量限制，可选，例如 512Mi" />
                          </Form.Item>
                          <Button danger onClick={() => remove(field.name)}>
                            删除
                          </Button>
                        </Space.Compact>
                      ))}
                    </div>
                  )}
                </Form.List>
                <Form.List name="pvcMounts">
                  {(fields, { add, remove }) => (
                    <div>
                      <div className="flex items-center gap-3 mb-2">
                        <Text strong>云存储声明 PVC</Text>
                        <Button type="link" size="small" onClick={() => add()}>
                          新增
                        </Button>
                      </div>
                      {fields.map((field) => (
                        <Space.Compact key={field.key} block className="mb-2">
                          <Form.Item name={[field.name, 'name']} noStyle rules={[{ required: true }]}>
                            <Input placeholder="名称，例如 data-volume" />
                          </Form.Item>
                          <Form.Item name={[field.name, 'claimName']} noStyle rules={[{ required: true }]}>
                            <Input placeholder="PVC 名称" />
                          </Form.Item>
                          <Form.Item name={[field.name, 'mountPath']} noStyle rules={[{ required: true }]}>
                            <Input placeholder="容器路径，例如 /data" />
                          </Form.Item>
                          <Form.Item name={[field.name, 'subPath']} noStyle>
                            <Input placeholder="子路径，可选" />
                          </Form.Item>
                          <Button danger onClick={() => remove(field.name)}>
                            删除
                          </Button>
                        </Space.Compact>
                      ))}
                    </div>
                  )}
                </Form.List>
              </div>
              <div className="border border-gray-200 rounded p-5">
                <h3 className="text-base font-semibold mt-0 mb-4">配置项</h3>
                <div className="grid grid-cols-2 gap-x-4">
                  <Form.Item name="configMapEnabled" label="启用 ConfigMap" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                  <Form.Item name="secretEnabled" label="启用 Secret" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </div>
                <Form.Item noStyle shouldUpdate={(prev, current) => prev.configMapEnabled !== current.configMapEnabled}>
                  {({ getFieldValue }) =>
                    getFieldValue('configMapEnabled') ? (
                      <Form.List name="configMapRows">
                        {(fields, { add, remove }) => (
                          <div className="mb-4">
                            <div className="flex items-center gap-3 mb-2">
                              <Text strong>ConfigMap 配置</Text>
                              <Button type="link" size="small" onClick={() => add()}>
                                新增
                              </Button>
                            </div>
                            {fields.map((field) => (
                              <Space.Compact key={field.key} block className="mb-2">
                                <Form.Item name={[field.name, 'key']} noStyle rules={[{ required: true }]}>
                                  <Input placeholder="名称，例如 SPRING_PROFILES_ACTIVE" />
                                </Form.Item>
                                <Form.Item name={[field.name, 'value']} noStyle rules={[{ required: true }]}>
                                  <Input placeholder="值，例如 uat" />
                                </Form.Item>
                                <Button danger onClick={() => remove(field.name)}>
                                  删除
                                </Button>
                              </Space.Compact>
                            ))}
                          </div>
                        )}
                      </Form.List>
                    ) : null
                  }
                </Form.Item>
                <Form.Item noStyle shouldUpdate={(prev, current) => prev.secretEnabled !== current.secretEnabled}>
                  {({ getFieldValue }) =>
                    getFieldValue('secretEnabled') ? (
                      <Form.List name="secretRows">
                        {(fields, { add, remove }) => (
                          <div>
                            <div className="flex items-center gap-3 mb-2">
                              <Text strong>Secret 配置</Text>
                              <Button type="link" size="small" onClick={() => add()}>
                                新增
                              </Button>
                            </div>
                            {fields.map((field) => (
                              <Space.Compact key={field.key} block className="mb-2">
                                <Form.Item name={[field.name, 'key']} noStyle rules={[{ required: true }]}>
                                  <Input placeholder="名称，例如 DB_PASSWORD" />
                                </Form.Item>
                                <Form.Item name={[field.name, 'value']} noStyle rules={[{ required: true }]}>
                                  <Input.Password placeholder="值" />
                                </Form.Item>
                                <Button danger onClick={() => remove(field.name)}>
                                  删除
                                </Button>
                              </Space.Compact>
                            ))}
                          </div>
                        )}
                      </Form.List>
                    ) : null
                  }
                </Form.Item>
              </div>
              <div className="border border-gray-200 rounded p-5">
                <h3 className="text-base font-semibold mt-0 mb-4">调度与模板扩展</h3>
                <div className="border border-gray-100 rounded p-4 mb-4">
                  <Form.Item name="autoscalingEnabled" label="指标伸缩 HPA" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                  <Form.Item noStyle shouldUpdate={(prev, current) => prev.autoscalingEnabled !== current.autoscalingEnabled}>
                    {({ getFieldValue }) =>
                      getFieldValue('autoscalingEnabled') ? (
                        <div className="grid grid-cols-3 gap-x-4">
                          <Form.Item name="autoscalingMinReplicas" label="最小副本">
                            <InputNumber min={1} className="w-full" />
                          </Form.Item>
                          <Form.Item name="autoscalingMaxReplicas" label="最大副本">
                            <InputNumber min={1} className="w-full" />
                          </Form.Item>
                          <Form.Item name="autoscalingCpu" label="CPU 目标利用率">
                            <InputNumber min={1} max={100} className="w-full" addonAfter="%" />
                          </Form.Item>
                        </div>
                      ) : null
                    }
                  </Form.Item>
                </div>
                <div className="border border-gray-100 rounded p-4 mb-4">
                  <Form.Item name="scheduledScalingEnabled" label="定时伸缩 KEDA" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                  <Form.Item noStyle shouldUpdate={(prev, current) => prev.scheduledScalingEnabled !== current.scheduledScalingEnabled}>
                    {({ getFieldValue }) =>
                      getFieldValue('scheduledScalingEnabled') ? (
                        <div className="grid grid-cols-5 gap-x-4">
                          <Form.Item name="scheduledScalingTimezone" label="时区">
                            <Input placeholder="Asia/Shanghai" />
                          </Form.Item>
                          <Form.Item name="scheduledScalingStart" label="开始 Cron">
                            <Input placeholder="0 9 * * *" />
                          </Form.Item>
                          <Form.Item name="scheduledScalingEnd" label="结束 Cron">
                            <Input placeholder="0 18 * * *" />
                          </Form.Item>
                          <Form.Item name="scheduledScalingReplicas" label="目标副本">
                            <InputNumber min={1} className="w-full" />
                          </Form.Item>
                        </div>
                      ) : null
                    }
                  </Form.Item>
                </div>
                <div className="grid grid-cols-3 gap-x-4">
                  <Form.Item name="dnsPolicy" label="DNS 策略">
                    <Select options={[{ label: 'ClusterFirst', value: 'ClusterFirst' }, { label: 'Default', value: 'Default' }, { label: 'None', value: 'None' }]} />
                  </Form.Item>
                  <Form.Item name="restartPolicy" label="重启策略">
                    <Select options={[{ label: 'Always', value: 'Always' }, { label: 'OnFailure', value: 'OnFailure' }, { label: 'Never', value: 'Never' }]} />
                  </Form.Item>
                  <Form.Item name="terminationGracePeriodSeconds" label="优雅终止时间">
                    <InputNumber min={0} className="w-full" addonAfter="秒" />
                  </Form.Item>
                </div>
                {renderTemplateSchemaFields(selectedTemplate)}
              </div>
              <div className="border border-gray-200 rounded p-5">
                <h3 className="text-base font-semibold mt-0 mb-4">发布策略</h3>
                <Form.Item name="rolloutStrategyType" label="策略类型">
                  <Radio.Group
                    options={[
                      { label: '金丝雀发布 Canary', value: 'canary' },
                      { label: '蓝绿发布 BlueGreen', value: 'blueGreen' },
                    ]}
                  />
                </Form.Item>
                <Form.Item noStyle shouldUpdate={(prev, current) => prev.rolloutStrategyType !== current.rolloutStrategyType}>
                  {({ getFieldValue }) =>
                    getFieldValue('rolloutStrategyType') === 'blueGreen' ? (
                      <div className="grid grid-cols-4 gap-x-4">
                        <Form.Item name="blueGreenAutoPromotion" label="自动切流" valuePropName="checked">
                          <Switch />
                        </Form.Item>
                        <Form.Item name="blueGreenAutoPromotionSeconds" label="自动切流等待">
                          <InputNumber min={0} style={{ width: '100%' }} addonAfter="秒" />
                        </Form.Item>
                        <Form.Item name="blueGreenScaleDownDelaySeconds" label="旧版本缩容延迟">
                          <InputNumber min={0} style={{ width: '100%' }} addonAfter="秒" />
                        </Form.Item>
                        <Form.Item name="blueGreenPreviewReplicaCount" label="预览副本数">
                          <InputNumber min={1} style={{ width: '100%' }} placeholder="默认同副本数" />
                        </Form.Item>
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-3 gap-x-5 max-w-[720px]">
                          <Form.Item label="不可用Pod最大数量">
                            <Space.Compact block>
                              <Form.Item name="canaryMaxUnavailableValue" noStyle>
                                <InputNumber min={0} style={{ width: '100%' }} />
                              </Form.Item>
                              <Form.Item name="canaryMaxUnavailableUnit" noStyle>
                                <Select style={{ width: 72 }} options={[{ label: '%', value: '%' }, { label: '个', value: '' }]} />
                              </Form.Item>
                            </Space.Compact>
                          </Form.Item>
                          <Form.Item label="超过期望的Pod数量">
                            <Space.Compact block>
                              <Form.Item name="canaryMaxSurgeValue" noStyle>
                                <InputNumber min={0} style={{ width: '100%' }} />
                              </Form.Item>
                              <Form.Item name="canaryMaxSurgeUnit" noStyle>
                                <Select style={{ width: 72 }} options={[{ label: '%', value: '%' }, { label: '个', value: '' }]} />
                              </Form.Item>
                            </Space.Compact>
                          </Form.Item>
                          <Form.Item name="rolloutMinReadySeconds" label="最小准备时间">
                            <InputNumber min={0} style={{ width: '100%' }} addonAfter="秒" />
                          </Form.Item>
                        </div>
                        <CanaryStepsEditor />
                      </>
                    )
                  }
                </Form.Item>
              </div>
              <div className="border border-gray-200 rounded p-5">
                <h3 className="text-base font-semibold mt-0 mb-4">调度设置</h3>
                <SchedulingRuleList name="nodeAffinityRows" title="节点亲和性" valuePlaceholder="值，多个用逗号分隔" />
                <SchedulingRuleList name="podAffinityRows" title="应用亲和性" showTopology />
                <SchedulingRuleList name="podAntiAffinityRows" title="应用反亲和性" showTopology />
                <TolerationRuleList />
              </div>
              <div className="border border-gray-200 rounded p-5">
                <h3 className="text-base font-semibold mt-0 mb-4">标签和注解</h3>
                <Form.List name="podLabels">
                  {(fields, { add, remove }) => (
                    <div className="mb-4">
                      <div className="flex items-center gap-3 mb-2">
                        <Text strong>Pod 标签</Text>
                        <Button type="link" size="small" onClick={() => add()}>
                          添加
                        </Button>
                      </div>
                      {fields.map((field) => (
                        <Space.Compact key={field.key} block className="mb-2">
                          <Form.Item name={[field.name, 'key']} noStyle>
                            <Input placeholder="名称，例如 app" />
                          </Form.Item>
                          <Form.Item name={[field.name, 'value']} noStyle>
                            <Input placeholder="值，例如 online-cashier" />
                          </Form.Item>
                          <Button danger onClick={() => remove(field.name)}>
                            删除
                          </Button>
                        </Space.Compact>
                      ))}
                    </div>
                  )}
                </Form.List>
                <Form.List name="podAnnotations">
                  {(fields, { add, remove }) => (
                    <div>
                      <div className="flex items-center gap-3 mb-2">
                        <Text strong>Pod 注解</Text>
                        <Button type="link" size="small" onClick={() => add()}>
                          添加
                        </Button>
                      </div>
                      {fields.map((field) => (
                        <Space.Compact key={field.key} block className="mb-2">
                          <Form.Item name={[field.name, 'key']} noStyle>
                            <Input placeholder="名称，例如 prometheus.io/scrape" />
                          </Form.Item>
                          <Form.Item name={[field.name, 'value']} noStyle>
                            <Input placeholder="值，例如 true" />
                          </Form.Item>
                          <Button danger onClick={() => remove(field.name)}>
                            删除
                          </Button>
                        </Space.Compact>
                      ))}
                    </div>
                  )}
                </Form.List>
              </div>
            </>
          )}

          {step === 3 && (
            <div className="border border-gray-200 rounded p-5">
              <h3 className="text-base font-semibold mt-0 mb-4">创建确认</h3>
              <Form.Item noStyle shouldUpdate>
                {({ getFieldsValue }) => {
                  const values = getFieldsValue(true);
                  return (
                    <Descriptions column={2} bordered size="small">
                      <Descriptions.Item label="服务名称">{values.serviceName || '-'}</Descriptions.Item>
                      <Descriptions.Item label="副本数">{values.replicas || '-'}</Descriptions.Item>
                      <Descriptions.Item label="镜像">{values.imageRepository || '-'}</Descriptions.Item>
                      <Descriptions.Item label="镜像 Tag">{values.imageTag || '-'}</Descriptions.Item>
                      <Descriptions.Item label="容器端口">{values.containerPorts?.length || 0} 个</Descriptions.Item>
                      <Descriptions.Item label="服务端口">{values.servicePorts?.length || 0} 个</Descriptions.Item>
                      <Descriptions.Item label="ConfigMap">{values.configMapEnabled ? '启用' : '未启用'}</Descriptions.Item>
                      <Descriptions.Item label="Secret">{values.secretEnabled ? '启用' : '未启用'}</Descriptions.Item>
                      <Descriptions.Item label="PVC">{values.persistenceEnabled ? '启用' : '未启用'}</Descriptions.Item>
                      <Descriptions.Item label="Argo CD 应用名">{values.argocdAppName || '自动生成'}</Descriptions.Item>
                    </Descriptions>
                  );
                }}
              </Form.Item>
              <Alert className="mt-4" type="info" showIcon message="点击确认接入后，会创建首次接入发布单。后续仍需走审批、MR、Sync 流程。" />
            </div>
          )}
        </div>
        <div className="border border-gray-200 rounded p-4 h-fit sticky top-0">
          <Text strong>配置概述</Text>
          <div className="mt-3 space-y-2 text-sm text-gray-500">
            <div className={step === 0 ? 'text-blue-600 font-medium' : ''}>基本配置</div>
            <div className={step === 1 ? 'text-blue-600 font-medium' : ''}>镜像与资源</div>
            <div className={step === 1 ? 'text-blue-600 font-medium' : ''}>端口设置</div>
            <div className={step === 2 ? 'text-blue-600 font-medium' : ''}>健康检查</div>
            <div className={step === 2 ? 'text-blue-600 font-medium' : ''}>数据卷</div>
            <div className={step === 2 ? 'text-blue-600 font-medium' : ''}>配置项</div>
            <div className={step === 2 ? 'text-blue-600 font-medium' : ''}>发布策略</div>
            <div className={step === 2 ? 'text-blue-600 font-medium' : ''}>调度与高级配置</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function objectToSimpleYAML(value?: Record<string, any>): string {
  if (!value || typeof value !== 'object') {
    return '';
  }
  return Object.entries(value)
    .filter(([, item]) => item !== undefined && item !== null && item !== '')
    .map(([key, item]) => {
      if (typeof item === 'boolean' || typeof item === 'number') {
        return `${key}: ${item}`;
      }
      const text = String(item);
      if (text.includes('\n')) {
        return `${key}:\n${text.split('\n').map((line) => `  ${line}`).join('\n')}`;
      }
      return `${key}: ${JSON.stringify(text)}`;
    })
    .join('\n');
}

function mergePodYaml(values: any): string {
  const parts: string[] = [];
  const labelRows = normalizeKVRows(values.podLabels);
  const annotationRows = normalizeKVRows(values.podAnnotations);
  if (labelRows.length > 0) {
    parts.push('labels:');
    labelRows.forEach((item) => parts.push(`  ${item.key}: ${JSON.stringify(item.value)}`));
  }
  if (annotationRows.length > 0) {
    parts.push('annotations:');
    annotationRows.forEach((item) => parts.push(`  ${item.key}: ${JSON.stringify(item.value)}`));
  }
  if (values.dnsPolicy) {
    parts.push(`dnsPolicy: ${values.dnsPolicy}`);
  }
  if (values.restartPolicy) {
    parts.push(`restartPolicy: ${values.restartPolicy}`);
  }
  if (values.terminationGracePeriodSeconds !== undefined && values.terminationGracePeriodSeconds !== null) {
    parts.push(`terminationGracePeriodSeconds: ${values.terminationGracePeriodSeconds}`);
  }
  const affinityYaml = buildAffinityYAML(values.nodeAffinityRows, values.podAffinityRows, values.podAntiAffinityRows);
  if (affinityYaml) {
    parts.push('affinity:');
    parts.push(indentLines(affinityYaml, 2));
  }
  const tolerationsYaml = buildTolerationsYAML(values.tolerationRows);
  if (tolerationsYaml) {
    parts.push('tolerations:');
    parts.push(indentLines(tolerationsYaml, 2));
  }
  return parts.join('\n');
}

function formatRolloutAmount(value?: number, unit?: string) {
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue) || numberValue < 0) {
    return '';
  }
  return `${numberValue}${unit || ''}`;
}

function buildCanaryStepsYAML(rows?: Array<{ weight?: number; pauseType?: string; duration?: string }>) {
  const steps = (rows || []).filter((item) => item.weight !== undefined && item.weight !== null);
  if (steps.length === 0) {
    return '';
  }
  const lines: string[] = [];
  steps.forEach((item) => {
    lines.push(`- setWeight: ${Number(item.weight) || 0}`);
    if (item.pauseType === 'manual') {
      lines.push('- pause: {}');
    }
    if (item.pauseType === 'duration' && item.duration?.trim()) {
      lines.push('- pause:');
      lines.push(`    duration: ${item.duration.trim()}`);
    }
  });
  return lines.join('\n');
}

function normalizeKVRows(rows?: Array<{ key?: string; value?: string }>) {
  return (rows || [])
    .map((item) => ({ key: item.key?.trim() || '', value: item.value?.trim() || '' }))
    .filter((item) => item.key && item.value);
}

function normalizeSchedulingRows(rows?: Array<{ key?: string; operator?: string; values?: string; topologyKey?: string }>) {
  return (rows || [])
    .map((item) => ({
      key: item.key?.trim() || '',
      operator: item.operator || 'In',
      values: parseListText(item.values),
      topologyKey: item.topologyKey?.trim() || 'kubernetes.io/hostname',
    }))
    .filter((item) => item.key);
}

function buildAffinityYAML(
  nodeRows?: Array<{ key?: string; operator?: string; values?: string }>,
  podRows?: Array<{ key?: string; operator?: string; values?: string; topologyKey?: string }>,
  podAntiRows?: Array<{ key?: string; operator?: string; values?: string; topologyKey?: string }>
) {
  const lines: string[] = [];
  const nodeRules = normalizeSchedulingRows(nodeRows);
  const podRules = normalizeSchedulingRows(podRows);
  const podAntiRules = normalizeSchedulingRows(podAntiRows);
  if (nodeRules.length > 0) {
    lines.push('nodeAffinity:');
    lines.push('  requiredDuringSchedulingIgnoredDuringExecution:');
    lines.push('    nodeSelectorTerms:');
    lines.push('      - matchExpressions:');
    nodeRules.forEach((rule) => appendMatchExpression(lines, rule, 8));
  }
  appendPodAffinity(lines, 'podAffinity', podRules);
  appendPodAffinity(lines, 'podAntiAffinity', podAntiRules);
  return lines.join('\n');
}

function appendPodAffinity(lines: string[], key: string, rules: ReturnType<typeof normalizeSchedulingRows>) {
  if (rules.length === 0) return;
  lines.push(`${key}:`);
  lines.push('  requiredDuringSchedulingIgnoredDuringExecution:');
  rules.forEach((rule) => {
    lines.push('    - labelSelector:');
    lines.push('        matchExpressions:');
    appendMatchExpression(lines, rule, 10);
    lines.push(`      topologyKey: ${rule.topologyKey}`);
  });
}

function appendMatchExpression(
  lines: string[],
  rule: { key: string; operator: string; values: string[] },
  indent: number
) {
  const prefix = ' '.repeat(indent);
  lines.push(`${prefix}- key: ${rule.key}`);
  lines.push(`${prefix}  operator: ${rule.operator}`);
  if (!['Exists', 'DoesNotExist'].includes(rule.operator) && rule.values.length > 0) {
    lines.push(`${prefix}  values:`);
    rule.values.forEach((value) => lines.push(`${prefix}    - ${JSON.stringify(value)}`));
  }
}

function buildTolerationsYAML(rows?: Array<{ key?: string; operator?: string; value?: string; effect?: string; tolerationSeconds?: number }>) {
  return (rows || [])
    .filter((item) => item.key || item.operator === 'Exists')
    .map((item) => {
      const lines = ['- key: ' + (item.key || '')];
      lines.push(`  operator: ${item.operator || 'Equal'}`);
      if ((item.operator || 'Equal') !== 'Exists' && item.value) {
        lines.push(`  value: ${JSON.stringify(item.value)}`);
      }
      if (item.effect) {
        lines.push(`  effect: ${item.effect}`);
      }
      if (item.tolerationSeconds !== undefined && item.tolerationSeconds !== null) {
        lines.push(`  tolerationSeconds: ${item.tolerationSeconds}`);
      }
      return lines.join('\n');
    })
    .join('\n');
}

function indentLines(text: string, spaces: number) {
  const prefix = ' '.repeat(spaces);
  return text
    .split('\n')
    .map((line) => `${prefix}${line}`)
    .join('\n');
}

function rowsToRecord(rows?: Array<{ key?: string; value?: string }>): Record<string, string> {
  return normalizeKVRows(rows).reduce<Record<string, string>>((result, item) => {
    result[item.key] = item.value;
    return result;
  }, {});
}

function firstNumber(value: unknown, fallback: number) {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) && numberValue > 0 ? numberValue : fallback;
}

function buildContainerPortsYAML(rows?: Array<{ name?: string; containerPort?: number; protocol?: string }>) {
  const ports = (rows || []).filter((item) => item.name && item.containerPort);
  if (ports.length === 0) {
    return '';
  }
  return ports
    .map((item) => [
      `- name: ${item.name}`,
      `  containerPort: ${item.containerPort}`,
      `  protocol: ${item.protocol || 'TCP'}`,
    ].join('\n'))
    .join('\n');
}

function buildServicePortsYAML(rows?: Array<{ name?: string; port?: number; targetPort?: string | number; protocol?: string }>) {
  const ports = (rows || []).filter((item) => item.name && item.port);
  if (ports.length === 0) {
    return '';
  }
  return ports
    .map((item) => [
      `- name: ${item.name}`,
      `  port: ${item.port}`,
      `  targetPort: ${item.targetPort || item.name}`,
      `  protocol: ${item.protocol || 'TCP'}`,
    ].join('\n'))
    .join('\n');
}

function buildEnvVarsYAML(rows?: Array<{ type?: string; name?: string; value?: string }>) {
  const envs = (rows || []).filter((item) => item.name && item.value);
  if (envs.length === 0) {
    return '';
  }
  return envs
    .map((item) => {
      const type = item.type || 'literal';
      if (type === 'fieldRef') {
        return [
          `- name: ${item.name}`,
          '  valueFrom:',
          '    fieldRef:',
          `      fieldPath: ${item.value}`,
        ].join('\n');
      }
      if (type === 'secretKeyRef' || type === 'configMapKeyRef') {
        const [refName, key] = String(item.value).split(':');
        return [
          `- name: ${item.name}`,
          '  valueFrom:',
          `    ${type}:`,
          `      name: ${refName || ''}`,
          `      key: ${key || ''}`,
        ].join('\n');
      }
      return [`- name: ${item.name}`, `  value: ${JSON.stringify(item.value)}`].join('\n');
    })
    .join('\n');
}

function buildVolumeYAML(
  localVolumes?: Array<{ name?: string; hostPath?: string; mountPath?: string; subPath?: string }>,
  emptyDirVolumes?: Array<{ name?: string; mountPath?: string; subPath?: string; medium?: string; sizeLimit?: string }>,
  pvcMounts?: Array<{ name?: string; claimName?: string; mountPath?: string; subPath?: string }>
) {
  const volumeMounts: string[] = [];
  const volumes: string[] = [];
  (localVolumes || []).forEach((item) => {
    if (!item.name || !item.hostPath || !item.mountPath) return;
    volumeMounts.push(formatVolumeMount(item.name, item.mountPath, item.subPath));
    volumes.push([`- name: ${item.name}`, '  hostPath:', `    path: ${item.hostPath}`, '    type: DirectoryOrCreate'].join('\n'));
  });
  (emptyDirVolumes || []).forEach((item) => {
    if (!item.name || !item.mountPath) return;
    const medium = item.medium === 'Memory' ? 'Memory' : '';
    const sizeLimit = item.sizeLimit?.trim();
    volumeMounts.push(formatVolumeMount(item.name, item.mountPath, item.subPath));
    if (!medium && !sizeLimit) {
      volumes.push([`- name: ${item.name}`, '  emptyDir: {}'].join('\n'));
      return;
    }
    const lines = [`- name: ${item.name}`, '  emptyDir:'];
    if (medium) {
      lines.push(`    medium: ${medium}`);
    }
    if (sizeLimit) {
      lines.push(`    sizeLimit: ${sizeLimit}`);
    }
    volumes.push(lines.join('\n'));
  });
  (pvcMounts || []).forEach((item) => {
    if (!item.name || !item.claimName || !item.mountPath) return;
    volumeMounts.push(formatVolumeMount(item.name, item.mountPath, item.subPath));
    volumes.push([`- name: ${item.name}`, '  persistentVolumeClaim:', `    claimName: ${item.claimName}`].join('\n'));
  });
  return {
    volumeMountsYaml: volumeMounts.join('\n'),
    volumesYaml: volumes.join('\n'),
  };
}

function formatVolumeMount(name: string, mountPath?: string, subPath?: string) {
  const lines = [`- name: ${name}`, `  mountPath: ${mountPath}`];
  if (subPath) {
    lines.push(`  subPath: ${subPath}`);
  }
  return lines.join('\n');
}

function projectAssociationCount(
  projectId: number,
  environments: DeliveryEnvironment[],
  clusters: DeliveryCluster[],
  apps: DeliveryApp[]
) {
  return (
    environments.filter((item) => item.projectId === projectId).length +
    clusters.filter((item) => item.projectId === projectId).length +
    apps.filter((item) => item.projectId === projectId).length
  );
}

function environmentAssociationCount(
  environmentId: number,
  apps: DeliveryApp[],
  releases: DeliveryRelease[]
) {
  return (
    apps.filter((item) => item.environmentId === environmentId).length +
    releases.filter((item) => item.environmentId === environmentId).length
  );
}

function releaseStatusText(status: string) {
  const labels: Record<string, string> = {
    draft: '草稿',
    pending_approval: '待审批',
    rejected: '已驳回',
    approved: '已审批',
    mr_created: 'MR 已创建',
    conflict: '冲突',
    merged: 'MR 已合并',
    sync_pending: '待 Sync',
    syncing: 'Sync 中',
    rollout_running: '发布中',
    waiting_promote: '待 Promote',
    succeeded: '成功',
    failed: '失败',
    aborted: '已中止',
    rolled_back: '已回滚',
  };
  return labels[status] || status;
}

function bootstrapStatusText(status: string) {
  const labels: Record<string, string> = {
    pending: '未初始化',
    mr_created: 'MR 已创建',
    merged: 'MR 已合并',
    synced: '已同步',
    failed: '失败',
  };
  return labels[status] || status;
}

function lifecycleStatusText(status: string) {
  const labels: Record<string, string> = {
    active: '运行中',
    decommissioning: '下线中',
    decommission_mr_merged: '下线 MR 已合并',
    archived: '已归档',
  };
  return labels[status] || status;
}

function DeliveryPreviewDrawer({
  open,
  preview,
  onClose,
}: {
  open: boolean;
  preview: DeliveryPreview | null;
  onClose: () => void;
}) {
  const fileTabs = (preview?.files || []).map((file, index) => ({
    key: `${file.path}-${index}`,
    label: `${file.action} ${file.path}`,
    children: (
      <Space direction="vertical" className="w-full" size="middle">
        {file.diff && <Alert type="info" showIcon message={file.diff} />}
        {file.before && (
          <div>
            <Text strong>变更前</Text>
            <pre style={previewCodeStyle}>{file.before}</pre>
          </div>
        )}
        <div>
          <Text strong>变更后</Text>
          <pre style={previewCodeStyle}>{file.after || '(无内容)'}</pre>
        </div>
      </Space>
    ),
  }));

  return (
    <Drawer
      title={preview?.title || '变更预览'}
      open={open}
      onClose={onClose}
      width={960}
      destroyOnClose
    >
      {preview && (
        <Space direction="vertical" className="w-full" size="large">
          <Alert type="success" showIcon message={preview.summary || '已生成预览'} />
          {preview.warnings?.map((warning) => (
            <Alert key={warning} type="warning" showIcon message={warning} />
          ))}
          <PreviewList title="影响范围" items={preview.impacts || []} />
          <PreviewList title="引用关系" items={preview.references || []} />
          {preview.metadata && Object.keys(preview.metadata).length > 0 && (
            <div>
              <Text strong>元数据</Text>
              <pre style={previewCodeStyle}>{JSON.stringify(preview.metadata, null, 2)}</pre>
            </div>
          )}
          {fileTabs.length > 0 ? (
            <Tabs items={fileTabs} />
          ) : (
            <Alert type="info" showIcon message="该预览没有文件变更，主要展示影响范围。" />
          )}
        </Space>
      )}
    </Drawer>
  );
}

function PreviewList({ title, items }: { title: string; items: Array<{ type: string; name: string; description: string }> }) {
  if (!items.length) {
    return null;
  }
  return (
    <div>
      <Text strong>{title}</Text>
      <List
        size="small"
        dataSource={items}
        renderItem={(item) => (
          <List.Item>
            <Space direction="vertical" size={0}>
              <Space>
                <Tag>{item.type}</Tag>
                <Text strong>{item.name}</Text>
              </Space>
              <Text type="secondary">{item.description}</Text>
            </Space>
          </List.Item>
        )}
      />
    </div>
  );
}

const previewCodeStyle: CSSProperties = {
  background: '#0f172a',
  color: '#e2e8f0',
  borderRadius: 6,
  padding: 12,
  maxHeight: 460,
  overflow: 'auto',
  whiteSpace: 'pre-wrap',
  fontSize: 12,
  lineHeight: '18px',
};

function ClusterModalFields({
  projectOptions,
  argoCDInstanceOptions,
}: {
  projectOptions: Array<{ label: string; value: number }>;
  argoCDInstanceOptions: Array<{ label: string; value: number }>;
}) {
  const form = Form.useFormInstance();
  const accessMode = Form.useWatch('accessMode', form) || 'register';
  const argocdInstanceId = Form.useWatch('argocdInstanceId', form);
  const selectedArgoClusterName = Form.useWatch('argocdClusterName', form);
  const argoClustersQuery = useQuery({
    queryKey: ['delivery', 'argocdClusters', argocdInstanceId],
    queryFn: () => deliveryApi.listArgoCDClusters(argocdInstanceId),
    enabled: accessMode === 'existing',
  });

  useEffect(() => {
    if (accessMode === 'in_cluster') {
      form.setFieldsValue({
        argocdClusterName: 'in-cluster',
        apiServer: 'https://kubernetes.default.svc',
        name: form.getFieldValue('name') || 'in-cluster',
      });
    }
    if (accessMode === 'register' || accessMode === 'existing') {
      form.setFieldsValue({
        existingClusterServer: undefined,
        argocdClusterName: undefined,
        apiServer: undefined,
      });
    }
  }, [accessMode, form]);

  useEffect(() => {
    if (accessMode === 'existing') {
      form.setFieldsValue({
        existingClusterServer: undefined,
        argocdClusterName: undefined,
        apiServer: undefined,
      });
    }
  }, [argocdInstanceId, accessMode, form]);

  const existingClusterOptions = (argoClustersQuery.data || []).map((item) => ({
    label: `${item.name || 'in-cluster'} (${item.server})${item.connectionState?.status ? ` - ${item.connectionState.status}` : ''}`,
    value: item.server,
    cluster: item,
  }));

  return (
    <>
      <Form.Item name="projectId" label="项目" rules={[{ required: true }]}>
        <Select options={projectOptions} placeholder="选择项目" />
      </Form.Item>
      <Form.Item name="accessMode" label="接入模式" rules={[{ required: true }]}>
        <Radio.Group
          options={[
            { label: '注册新集群', value: 'register' },
            { label: '绑定已有集群', value: 'existing' },
            { label: '使用默认集群', value: 'in_cluster' },
          ]}
        />
      </Form.Item>
      <Form.Item name="argocdInstanceId" label="Argo CD 实例">
        <Select allowClear options={argoCDInstanceOptions} placeholder="不选则使用平台默认 Argo CD" />
      </Form.Item>
      {accessMode === 'existing' && (
        <Form.Item
          name="existingClusterServer"
          label="选择已有集群"
          rules={[{ required: true, message: '请选择 Argo CD 已注册集群' }]}
          extra="从所选 Argo CD 实例读取已注册集群。选择后会自动回填集群名和 API Server，不需要重复手写。"
        >
          <Select
            showSearch
            loading={argoClustersQuery.isLoading}
            options={existingClusterOptions}
            placeholder="从 Argo CD 已注册集群中选择"
            optionFilterProp="label"
            onChange={(server, option) => {
              const selected = Array.isArray(option) ? option[0]?.cluster : option?.cluster;
              const clusterName = selected?.name || 'in-cluster';
              const namespaces = selected?.namespaces || [];
              form.setFieldsValue({
                apiServer: server,
                argocdClusterName: clusterName,
                name: form.getFieldValue('name') || clusterName,
                namespace: form.getFieldValue('namespace') || namespaces[0] || 'default',
              });
            }}
          />
        </Form.Item>
      )}
      <Form.Item name="name" label="平台显示名" rules={[{ required: true }]}>
        <Input placeholder={accessMode === 'existing' ? '默认使用已选 Argo CD 集群名，可改成业务展示名' : 'online-pay-uat'} />
      </Form.Item>
      <Form.Item name="argocdClusterName" label="Argo CD 集群名" rules={[{ required: accessMode !== 'register' }]}>
        <Input disabled={accessMode !== 'register'} placeholder={accessMode === 'register' ? 'online-pay-uat' : '选择已有集群后自动回填'} />
      </Form.Item>
      <Form.Item name="apiServer" label="API Server" rules={[{ required: accessMode === 'existing' }]}>
        <Input disabled={accessMode !== 'register'} placeholder={accessMode === 'register' ? 'https://x.x.x.x:6443' : '选择已有集群后自动回填'} />
      </Form.Item>
      {accessMode === 'existing' && selectedArgoClusterName && (
        <Alert
          type="info"
          showIcon
          className="mb-4"
          message={`将绑定 Argo CD 已有集群 ${selectedArgoClusterName}，不会重复注册集群。`}
        />
      )}
      <Form.Item name="namespace" label="默认命名空间">
        <Input placeholder="default" />
      </Form.Item>
    </>
  );
}

function renderModalFields(
  type: ModalType,
  projectOptions: Array<{ label: string; value: number }>,
  environmentOptions: Array<{ label: string; value: number }>,
  appOptions: Array<{ label: string; value: number }>,
  argoCDInstanceOptions: Array<{ label: string; value: number }>,
  clusterOptions: Array<{ label: string; value: string }>
) {
  if (type === 'projects') {
    return (
      <>
        <Form.Item name="name" label="项目名称" rules={[{ required: true }]}>
          <Input placeholder="online-pay" />
        </Form.Item>
        <Form.Item name="code" label="项目编码" rules={[{ required: true }]}>
          <Input placeholder="online-pay" />
        </Form.Item>
        <Form.Item name="gitRepoUrl" label="GitOps 仓库" rules={[{ required: true }]}>
          <Input placeholder="http://gitlab.example.com/platform/gitops-online-pay.git" />
        </Form.Item>
        <Form.Item name="defaultBranch" label="默认分支">
          <Input placeholder="main" />
        </Form.Item>
        <Form.Item name="ownerTeam" label="负责团队">
          <Input placeholder="支付团队" />
        </Form.Item>
        <Form.Item name="status" label="状态">
          <Select options={[{ label: '启用', value: 'active' }, { label: '禁用', value: 'disabled' }]} />
        </Form.Item>
        <Form.Item name="description" label="说明">
          <Input.TextArea rows={3} />
        </Form.Item>
      </>
    );
  }

  if (type === 'environments') {
    return (
      <>
        <Form.Item name="projectId" label="项目" rules={[{ required: true }]}>
          <Select options={projectOptions} placeholder="选择项目" />
        </Form.Item>
        <Form.Item name="name" label="环境名称" rules={[{ required: true }]}>
          <Input placeholder="uat" />
        </Form.Item>
        <Form.Item name="type" label="环境类型" rules={[{ required: true }]}>
          <Select options={[{ label: 'UAT', value: 'uat' }, { label: 'PROD', value: 'prod' }]} />
        </Form.Item>
        <Form.Item name="gitBranch" label="目标分支" rules={[{ required: true }]}>
          <Input placeholder="uat" />
        </Form.Item>
        <Form.Item name="argocdInstanceId" label="Argo CD 实例">
          <Select allowClear options={argoCDInstanceOptions} placeholder="不选则使用默认 Argo CD" />
        </Form.Item>
        <Form.Item name="argocdProject" label="Argo CD Project" rules={[{ required: true }]}>
          <Input placeholder="online-pay-uat" />
        </Form.Item>
        <Form.Item name="argocdClusterName" label="目标集群" rules={[{ required: true }]}>
          <Select showSearch allowClear options={clusterOptions} placeholder="选择已接入/已绑定集群" />
        </Form.Item>
        <Form.Item name="namespace" label="命名空间">
          <Input placeholder="default" />
        </Form.Item>
      </>
    );
  }

  if (type === 'gitProvider') {
    return (
      <>
        <Form.Item name="name" label="名称" rules={[{ required: true }]}>
          <Input placeholder="公司 GitLab" />
        </Form.Item>
        <Form.Item name="baseUrl" label="GitLab 地址" rules={[{ required: true }]}>
          <Input placeholder="http://gitlab.example.com" />
        </Form.Item>
        <Form.Item name="token" label="访问 Token" tooltip="编辑时留空表示不修改已有 Token。">
          <Input.Password placeholder="glpat-..." />
        </Form.Item>
        <Form.Item name="defaultBranch" label="默认分支">
          <Input placeholder="main" />
        </Form.Item>
        <Form.Item name="isDefault" label="设为默认" valuePropName="checked">
          <Switch />
        </Form.Item>
        <Form.Item name="enabled" label="启用" valuePropName="checked">
          <Switch />
        </Form.Item>
        <Form.Item name="description" label="说明">
          <Input.TextArea rows={3} />
        </Form.Item>
      </>
    );
  }

  if (type === 'argocdInstance') {
    return (
      <>
        <Form.Item name="name" label="名称" rules={[{ required: true }]}>
          <Input placeholder="argocd-uat" />
        </Form.Item>
        <Form.Item name="baseUrl" label="Argo CD 地址" rules={[{ required: true }]}>
          <Input placeholder="http://argocd.example.com 或 https://argocd.example.com" />
        </Form.Item>
        <Form.Item name="token" label="访问 Token" tooltip="编辑时留空表示不修改已有 Token。">
          <Input.Password placeholder="Argo CD API Token" />
        </Form.Item>
        <Form.Item name="namespace" label="Argo CD 命名空间">
          <Input placeholder="argocd" />
        </Form.Item>
        <Form.Item
          name="insecureSkipTlsVerify"
          label="跳过 TLS 证书校验"
          valuePropName="checked"
          tooltip="当 Argo CD 使用自签证书，或 HTTP 地址跳转到 HTTPS 但证书不受信时开启。"
        >
          <Switch />
        </Form.Item>
        <Form.Item name="isDefault" label="设为默认" valuePropName="checked">
          <Switch />
        </Form.Item>
        <Form.Item name="enabled" label="启用" valuePropName="checked">
          <Switch />
        </Form.Item>
        <Form.Item name="description" label="说明">
          <Input.TextArea rows={3} />
        </Form.Item>
      </>
    );
  }

  if (type === 'clusters') {
    return <ClusterModalFields projectOptions={projectOptions} argoCDInstanceOptions={argoCDInstanceOptions} />;
  }

  if (type === 'templates') {
    return (
      <>
        <Form.Item name="name" label="模板名称" rules={[{ required: true }]}>
          <Input placeholder="Rollout Service" />
        </Form.Item>
        <Form.Item name="code" label="模板编码" rules={[{ required: true }]}>
          <Input placeholder="rollout-service" />
        </Form.Item>
        <Form.Item name="chartRepoUrl" label="Chart 仓库" rules={[{ required: true }]}>
          <Input placeholder="http://gitlab.example.com/platform/gitops-template.git" />
        </Form.Item>
        <Form.Item name="chartPath" label="Chart 路径" rules={[{ required: true }]}>
          <Input placeholder="charts/rollout-service" />
        </Form.Item>
        <Form.Item
          name="chartVersion"
          label="默认 Chart 版本"
          tooltip="模板的初始默认版本。后续在模板版本列表中设为默认时，会同步更新该值。"
          rules={[{ required: true }]}
        >
          <Input placeholder="rollout-service-v0.1.0" />
        </Form.Item>
        <Form.Item name="valuesSchema" label="Values Schema">
          <Input.TextArea rows={5} placeholder="预留：填写模板参数 JSON Schema，后续用于动态表单" />
        </Form.Item>
        <Form.Item name="description" label="说明">
          <Input.TextArea rows={3} />
        </Form.Item>
        <Form.Item name="enabled" label="启用" valuePropName="checked">
          <Switch />
        </Form.Item>
      </>
    );
  }

  if (type === 'releases') {
    return (
      <>
        <Form.Item name="appId" label="服务实例" rules={[{ required: true }]}>
          <Select options={appOptions} placeholder="选择服务实例" />
        </Form.Item>
        <Form.Item name="environmentId" label="环境" rules={[{ required: true }]}>
          <Select options={environmentOptions} placeholder="选择环境" />
        </Form.Item>
        <Form.Item name="title" label="发布标题" rules={[{ required: true }]}>
          <Input placeholder="online-cashier 更新镜像" />
        </Form.Item>
        <Form.Item name="imageTag" label="镜像 Tag">
          <Input placeholder="uat-20260624.1" />
        </Form.Item>
        <Form.Item name="targetBranch" label="目标分支" rules={[{ required: true }]}>
          <Input placeholder="uat" />
        </Form.Item>
        <Form.Item name="baseCommit" label="基础 Commit">
          <Input placeholder="可选" />
        </Form.Item>
        <Form.Item name="filePath" label="变更文件">
          <Input placeholder="apps/online-cashier/values-uat.yaml" />
        </Form.Item>
        <Form.Item name="diff" label="Diff">
          <Input.TextArea rows={5} placeholder="后续接 GitLab 后由平台自动生成" />
        </Form.Item>
      </>
    );
  }

  return null;
}

function formatDateTime(value?: string): string {
  if (!value) {
    return '';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}

function parseListText(value?: string): string[] {
  if (!value) {
    return [];
  }
  return value
    .split(/[,\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeHeaders(rows?: Array<{ name?: string; value?: string }>) {
  return (rows || [])
    .map((item) => ({ name: item.name?.trim(), value: item.value?.trim() }))
    .filter((item) => item.name && item.value);
}

function ProbeConfigSection({ title, prefix }: { title: string; prefix: 'readiness' | 'liveness' | 'startup' }) {
  const enabledField = `${prefix}Enabled`;
  const typeField = `${prefix}Type`;
  const schemeField = `${prefix}Scheme`;
  const pathField = `${prefix}Path`;
  const portField = `${prefix}Port`;
  const headersField = `${prefix}HttpHeaders`;
  const commandField = `${prefix}CommandText`;
  const initialDelayField = `${prefix}InitialDelaySeconds`;
  const periodField = `${prefix}PeriodSeconds`;
  const timeoutField = `${prefix}TimeoutSeconds`;
  const successField = `${prefix}SuccessThreshold`;
  const failureField = `${prefix}FailureThreshold`;

  return (
    <div className="border-b border-gray-100 last:border-b-0 py-5 first:pt-0 last:pb-0">
      <div className="grid grid-cols-[140px_minmax(0,760px)] gap-x-8 items-start">
        <div className="flex items-center gap-3 pt-1">
          <Text strong>{title}</Text>
          <Form.Item name={enabledField} valuePropName="checked" noStyle>
            <Switch size="small" />
          </Form.Item>
          <span className="text-gray-600">开启</span>
        </div>
        <Form.Item noStyle shouldUpdate={(prev, current) => prev[enabledField] !== current[enabledField] || prev[typeField] !== current[typeField]}>
          {({ getFieldValue }) => {
            if (!getFieldValue(enabledField)) {
              return null;
            }
            const probeType = getFieldValue(typeField) || 'http';
            return (
              <div className="max-w-[760px]">
                <Form.Item name={typeField} className="mb-5">
                  <Radio.Group
                    optionType="button"
                    buttonStyle="solid"
                    className="w-full"
                    options={[
                      { label: 'Http请求', value: 'http' },
                      { label: 'TCP连接', value: 'tcp' },
                      { label: '命令行', value: 'exec' },
                    ]}
                  />
                </Form.Item>
                {probeType === 'exec' ? (
                  <Form.Item name={commandField} label="命令">
                    <Input placeholder='多个用逗号分隔，例如 /bin/sh,-c,curl -f http://localhost:8080/health' />
                  </Form.Item>
                ) : (
                  <>
                    {probeType === 'http' && (
                      <>
                        <Form.Item name={schemeField} label="协议">
                          <Select options={[{ label: 'HTTP', value: 'HTTP' }, { label: 'HTTPS', value: 'HTTPS' }]} />
                        </Form.Item>
                        <Form.Item name={pathField} label="路径">
                          <Input placeholder="/health" />
                        </Form.Item>
                      </>
                    )}
                    <Form.Item name={portField} label="端口">
                      <Input placeholder="http 或 8080" />
                    </Form.Item>
                    {probeType === 'http' && (
                      <Form.List name={headersField}>
                        {(fields, { add, remove }) => (
                          <div className="mb-4">
                            <div className="grid grid-cols-[92px_1fr] gap-x-4 mb-2">
                              <Text className="leading-8">Http头</Text>
                              <Button type="link" size="small" className="w-fit px-0" onClick={() => add()}>
                                新增
                              </Button>
                            </div>
                            {fields.map((field) => (
                              <div key={field.key} className="grid grid-cols-[92px_1fr_1fr_72px] gap-2 mb-2">
                                <span />
                                <Form.Item name={[field.name, 'name']} noStyle>
                                  <Input placeholder="name" />
                                </Form.Item>
                                <Form.Item name={[field.name, 'value']} noStyle>
                                  <Input placeholder="value" />
                                </Form.Item>
                                <Button danger onClick={() => remove(field.name)}>
                                  删除
                                </Button>
                              </div>
                            ))}
                          </div>
                        )}
                      </Form.List>
                    )}
                  </>
                )}
                <Form.Item name={initialDelayField} label="延迟探测时间（秒）">
                  <InputNumber min={0} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name={periodField} label="执行探测频率（秒）">
                  <InputNumber min={1} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name={timeoutField} label="超时时间（秒）">
                  <InputNumber min={1} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name={successField} label="健康阈值">
                  <InputNumber min={1} style={{ width: '100%' }} disabled={prefix === 'liveness' || prefix === 'startup'} />
                </Form.Item>
                <Form.Item name={failureField} label="不健康阈值">
                  <InputNumber min={1} style={{ width: '100%' }} />
                </Form.Item>
              </div>
            );
          }}
        </Form.Item>
      </div>
    </div>
  );
}

function CanaryStepsEditor() {
  return (
    <Form.List name="canarySteps">
      {(fields, { add, remove }) => (
        <div className="mt-2">
          <div className="flex items-center gap-3 mb-2">
            <Text strong>灰度步骤</Text>
            <Button type="link" size="small" onClick={() => add({ weight: 10, pauseType: 'duration', duration: '300s' })}>
              添加步骤
            </Button>
          </div>
          {fields.map((field) => (
            <div key={field.key} className="grid grid-cols-[120px_160px_180px_72px] gap-2 mb-2 max-w-[620px]">
              <Form.Item name={[field.name, 'weight']} noStyle>
                <InputNumber min={0} max={100} style={{ width: '100%' }} addonAfter="%" placeholder="权重" />
              </Form.Item>
              <Form.Item name={[field.name, 'pauseType']} noStyle>
                <Select
                  options={[
                    { label: '不暂停', value: 'none' },
                    { label: '固定时间', value: 'duration' },
                    { label: '人工确认', value: 'manual' },
                  ]}
                />
              </Form.Item>
              <Form.Item noStyle shouldUpdate>
                {({ getFieldValue }) => {
                  const pauseType = getFieldValue(['canarySteps', field.name, 'pauseType']);
                  if (pauseType === 'duration') {
                    return (
                      <Form.Item name={[field.name, 'duration']} noStyle rules={[{ required: true, message: '请填写暂停时间' }]}>
                        <Input placeholder="暂停时间，例如 300s" />
                      </Form.Item>
                    );
                  }
                  return <Input disabled placeholder={pauseType === 'manual' ? '人工确认，不填写时间' : '不暂停'} />;
                }}
              </Form.Item>
              <Button danger onClick={() => remove(field.name)}>
                删除
              </Button>
            </div>
          ))}
        </div>
      )}
    </Form.List>
  );
}

function SchedulingRuleList({
  name,
  title,
  valuePlaceholder = '标签值，多个用逗号分隔',
  showTopology = false,
}: {
  name: string;
  title: string;
  valuePlaceholder?: string;
  showTopology?: boolean;
}) {
  return (
    <Form.List name={name}>
      {(fields, { add, remove }) => (
        <div className="grid grid-cols-[120px_1fr] gap-x-5 items-start mb-5">
          <Text strong className="leading-8">{title}</Text>
          <div>
            <Button type="link" size="small" className="px-0 mb-2" onClick={() => add({ operator: 'In', topologyKey: 'kubernetes.io/hostname' })}>
              添加
            </Button>
            {fields.map((field) => (
              <div
                key={field.key}
                className={`grid ${showTopology ? 'grid-cols-[1fr_120px_1.2fr_180px_72px]' : 'grid-cols-[1fr_120px_1.5fr_72px]'} gap-2 mb-2`}
              >
                <Form.Item name={[field.name, 'key']} noStyle>
                  <Input placeholder="标签键，例如 app" />
                </Form.Item>
                <Form.Item name={[field.name, 'operator']} noStyle>
                  <Select
                    options={[
                      { label: 'In', value: 'In' },
                      { label: 'NotIn', value: 'NotIn' },
                      { label: 'Exists', value: 'Exists' },
                      { label: 'DoesNotExist', value: 'DoesNotExist' },
                    ]}
                  />
                </Form.Item>
                <Form.Item name={[field.name, 'values']} noStyle>
                  <Input placeholder={valuePlaceholder} />
                </Form.Item>
                {showTopology && (
                  <Form.Item name={[field.name, 'topologyKey']} noStyle>
                    <Input placeholder="拓扑键，例如 kubernetes.io/hostname" />
                  </Form.Item>
                )}
                <Button danger onClick={() => remove(field.name)}>
                  删除
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </Form.List>
  );
}

function TolerationRuleList() {
  return (
    <Form.List name="tolerationRows">
      {(fields, { add, remove }) => (
        <div className="grid grid-cols-[120px_1fr] gap-x-5 items-start">
          <Text strong className="leading-8">调度容忍</Text>
          <div>
            <Button type="link" size="small" className="px-0 mb-2" onClick={() => add({ operator: 'Equal', effect: 'NoSchedule' })}>
              添加
            </Button>
            {fields.map((field) => (
              <div key={field.key} className="grid grid-cols-[1fr_120px_1fr_150px_150px_72px] gap-2 mb-2">
                <Form.Item name={[field.name, 'key']} noStyle>
                  <Input placeholder="污点键" />
                </Form.Item>
                <Form.Item name={[field.name, 'operator']} noStyle>
                  <Select options={[{ label: 'Equal', value: 'Equal' }, { label: 'Exists', value: 'Exists' }]} />
                </Form.Item>
                <Form.Item name={[field.name, 'value']} noStyle>
                  <Input placeholder="污点值" />
                </Form.Item>
                <Form.Item name={[field.name, 'effect']} noStyle>
                  <Select
                    placeholder="Effect"
                    options={[
                      { label: 'NoSchedule', value: 'NoSchedule' },
                      { label: 'PreferNoSchedule', value: 'PreferNoSchedule' },
                      { label: 'NoExecute', value: 'NoExecute' },
                    ]}
                  />
                </Form.Item>
                <Form.Item name={[field.name, 'tolerationSeconds']} noStyle>
                  <InputNumber min={0} style={{ width: '100%' }} placeholder="容忍秒数" />
                </Form.Item>
                <Button danger onClick={() => remove(field.name)}>
                  删除
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </Form.List>
  );
}

function deliveryErrorMessage(error: any, fallback: string) {
  if (error?.code === 'ECONNABORTED') {
    return '请求超时，Argo CD 仍可能在处理中，请稍后刷新状态或检查 Argo CD 控制台';
  }
  return error?.response?.data?.message || fallback;
}
