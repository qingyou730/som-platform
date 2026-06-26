import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConfigProvider } from 'antd';
import { ErrorBoundary } from './components/ErrorBoundary';
import ProtectedRoute from './components/ProtectedRoute';
import MainLayout from './layouts/MainLayout';
import K8sLayout from './layouts/K8sLayout';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import DashboardPage from './pages/DashboardPage';
import MonitoringDashboard from './pages/Monitoring';
import PrometheusConfigPage from './pages/Monitoring/components/PrometheusConfigPage';
import AlertListPage from './pages/Monitoring/alerts';
import AlertRulesPage from './pages/AlertRules';
import AlertRuleCreatePage from './pages/AlertRules/AlertRuleCreatePage';
import AlertRuleEditPage from './pages/AlertRules/AlertRuleEditPage';
import CMDBModelManage from './pages/CMDB/ModelManage';
import CMDBInstanceList from './pages/CMDB/InstanceList';
import CMDBInstanceDetail from './pages/CMDB/InstanceDetail';
import CMDBTopologyManage from './pages/CMDB/TopologyManage';
import CMDBSearchPage from './pages/CMDB/SearchPage';
import CMDBTopologyGraph from './pages/CMDB/TopologyGraph';
import CMDBDiscoveryManage from './pages/CMDB/DiscoveryManage';
import CMDBChangeRecordsPage from './pages/CMDB/ChangeRecordsPage';
import CMDBChangeRecordDetail from './pages/CMDB/ChangeRecordDetail';
import TestReactFlow from './pages/CMDB/TestReactFlow';
import CMDBReports from './pages/CMDB/CMDBReports';
import CredentialsPage from './pages/Operations/CredentialsPage';
import HostsPage from './pages/Operations/HostsPage';
import ScriptsPage from './pages/Operations/ScriptsPage';
import ExecutionsPage from './pages/Operations/ExecutionsPage';
import ExecutionDetailPage from './pages/Operations/ExecutionDetailPage';
import PendingUsersPage from './pages/Operations/PendingUsersPage';
import UsersPage from './pages/Operations/UsersPage';
import AnnouncementsPage from './pages/Announcements';
import WorkflowListPage from './pages/WorkflowList';
import WorkflowEditorPage from './pages/WorkflowEditor';
import WorkflowExecutionStatusPage from './pages/WorkflowExecutionStatus';
import TestReconnectPage from './pages/TestReconnect';
import ApprovalListPage from './pages/ApprovalList';
import SystemSettingsPage from './pages/SystemSettings';
import DeliveryPage from './pages/Delivery';
import DeliveryReleaseDetailPage from './pages/Delivery/ReleaseDetail';
import KubernetesPage from './pages/Kubernetes';
import ClusterOverviewPage from './pages/Kubernetes/ClusterOverviewPage';
import PodListPage from './pages/Kubernetes/PodListPage';
import DeploymentListPage from './pages/Kubernetes/DeploymentListPage';
import ServiceListPage from './pages/Kubernetes/ServiceListPage';
import ConfigMapListPage from './pages/Kubernetes/ConfigMapListPage';
import SecretListPage from './pages/Kubernetes/SecretListPage';
import PodDetailPage from './pages/Kubernetes/PodDetailPage';
import DeploymentDetailPage from './pages/Kubernetes/DeploymentDetailPage';
import HPAListPage from './pages/Kubernetes/HPAListPage';
import HPADetailPage from './pages/Kubernetes/HPADetailPage';
import ServiceDetailPage from './pages/Kubernetes/ServiceDetailPage';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

const somTheme = {
  token: {
    colorPrimary: '#0f6fff',
    colorInfo: '#0f6fff',
    colorSuccess: '#16a34a',
    colorWarning: '#f59e0b',
    colorError: '#ef4444',
    colorText: '#232323',
    colorTextSecondary: '#6b7280',
    colorTextTertiary: '#9ca3af',
    colorBgLayout: '#f1f3f6',
    colorBgContainer: '#ffffff',
	    colorBorder: '#e6eaf0',
	    colorBorderSecondary: '#f0f3f7',
	    colorFillAlter: '#f8fafc',
	    colorFillSecondary: '#eef5ff',
	    colorBgElevated: '#ffffff',
	    controlHeight: 34,
	    controlHeightLG: 38,
	    controlHeightSM: 28,
	    fontSize: 13,
	    fontSizeSM: 12,
    fontSizeLG: 14,
    fontSizeHeading1: 20,
    fontSizeHeading2: 18,
    fontSizeHeading3: 16,
    fontSizeHeading4: 15,
	    fontSizeHeading5: 14,
	    borderRadius: 6,
	    borderRadiusLG: 8,
	    borderRadiusSM: 4,
	    controlOutline: 'rgba(15, 111, 255, 0.12)',
	    controlOutlineWidth: 3,
	    controlItemBgHover: '#f8fafc',
	    controlItemBgActive: '#eef5ff',
	    boxShadow: '0 4px 16px rgba(17, 24, 39, 0.04)',
	    boxShadowSecondary: '0 4px 16px rgba(17, 24, 39, 0.04)',
    wireframe: false,
    fontFamily: "'Inter', 'Noto Sans SC', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  },
  components: {
    Layout: {
      bodyBg: '#f1f3f6',
      headerBg: '#ffffff',
      siderBg: '#ffffff',
      triggerBg: '#ffffff',
      triggerColor: '#6b7280',
    },
    Menu: {
      itemBg: 'transparent',
      itemSelectedBg: '#eef5ff',
      itemSelectedColor: '#0f6fff',
      itemHoverBg: '#f8fafc',
      itemHoverColor: '#0f6fff',
      itemBorderRadius: 0,
      itemMarginInline: 0,
      itemHeight: 34,
      iconSize: 14,
      subMenuItemBg: 'transparent',
    },
    Card: {
      borderRadiusLG: 8,
      headerBg: '#ffffff',
      colorBorderSecondary: '#e6eaf0',
      boxShadowTertiary: '0 4px 16px rgba(17, 24, 39, 0.04)',
    },
    Table: {
      headerBg: '#ffffff',
      headerColor: '#6b7280',
      rowHoverBg: '#fbfcff',
      borderColor: '#f0f3f7',
      cellPaddingBlock: 9,
      cellPaddingInline: 12,
      cellFontSize: 12,
      headerBorderRadius: 8,
    },
	    Button: {
	      borderRadius: 6,
	      controlHeight: 34,
	      controlHeightLG: 38,
	      controlHeightSM: 28,
	      primaryShadow: 'none',
	    },
	    Form: {
	      itemMarginBottom: 16,
	      labelColor: '#374151',
	      labelFontSize: 12,
	      labelHeight: 20,
	      labelRequiredMarkColor: '#ef4444',
	    },
	    Input: {
	      borderRadius: 6,
	      controlHeight: 34,
	      controlHeightLG: 38,
	      activeBorderColor: '#0f6fff',
	      hoverBorderColor: '#9cc3ff',
	      activeShadow: '0 0 0 3px rgba(15, 111, 255, 0.10)',
	      paddingBlock: 5,
	      paddingInline: 11,
	    },
	    InputNumber: {
	      borderRadius: 6,
	      controlHeight: 34,
	      activeBorderColor: '#0f6fff',
	      hoverBorderColor: '#9cc3ff',
	      activeShadow: '0 0 0 3px rgba(15, 111, 255, 0.10)',
	    },
	    Select: {
	      borderRadius: 6,
	      controlHeight: 34,
	      activeBorderColor: '#0f6fff',
	      hoverBorderColor: '#9cc3ff',
	      activeOutlineColor: 'rgba(15, 111, 255, 0.10)',
	      optionSelectedBg: '#eef5ff',
	      optionSelectedColor: '#0f6fff',
	      optionActiveBg: '#f8fafc',
	    },
	    DatePicker: {
	      borderRadius: 6,
	      controlHeight: 34,
	      activeBorderColor: '#0f6fff',
	      hoverBorderColor: '#9cc3ff',
	      activeShadow: '0 0 0 3px rgba(15, 111, 255, 0.10)',
	    },
    Tag: {
      borderRadiusSM: 6,
      fontSizeSM: 12,
    },
	    Modal: {
	      borderRadiusLG: 8,
	      contentBg: '#ffffff',
	      headerBg: '#ffffff',
	      titleColor: '#111827',
	    },
	    Drawer: {
	      borderRadiusLG: 8,
	      colorBgElevated: '#ffffff',
	    },
  },
};

export default function App() {
  return (
    <ConfigProvider theme={somTheme}>
      <QueryClientProvider client={queryClient}>
        <ErrorBoundary>
          <BrowserRouter>
            <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/" element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
              <Route index element={<DashboardPage />} />
              <Route path="monitoring" element={<MonitoringDashboard />} />
              <Route path="monitoring/alerts" element={<AlertListPage />} />
              <Route path="monitoring/alert-rules" element={<AlertRulesPage />} />
              <Route path="alerts/new" element={<AlertRuleCreatePage />} />
              <Route path="alerts/:id/edit" element={<AlertRuleEditPage />} />
              <Route path="monitoring/configs" element={<PrometheusConfigPage />} />
              {/* CMDB routes - Phase 1a */}
              <Route path="cmdb/models" element={<CMDBModelManage />} />
              <Route path="cmdb/instances" element={<CMDBInstanceList />} />
              <Route path="cmdb/instances/:id" element={<CMDBInstanceDetail />} />
              <Route path="cmdb/topology" element={<CMDBTopologyManage />} />
              <Route path="cmdb/test-rf" element={<TestReactFlow />} />
              <Route path="cmdb/graph" element={<CMDBTopologyGraph />} />
              <Route path="cmdb/graph/:id" element={<CMDBTopologyGraph />} />
              <Route path="cmdb/search" element={<CMDBSearchPage />} />
              <Route path="cmdb/discovery" element={<CMDBDiscoveryManage />} />
              <Route path="cmdb/reports" element={<CMDBReports />} />
              <Route path="cmdb/changes" element={<CMDBChangeRecordsPage />} />
              <Route path="cmdb/changes/:id" element={<CMDBChangeRecordDetail />} />
              {/* Operations routes - Phase 6 */}
              <Route path="operations/credentials" element={<CredentialsPage />} />
              <Route path="operations/hosts" element={<HostsPage />} />
              <Route path="operations/scripts" element={<ScriptsPage />} />
              <Route path="operations/executions" element={<ExecutionsPage />} />
              <Route path="operations/executions/:executionId" element={<ExecutionDetailPage />} />
              <Route path="operations/pending-users" element={<PendingUsersPage />} />
              <Route path="operations/users" element={<UsersPage />} />
              {/* Announcement routes - Phase 13 */}
              <Route path="announcements" element={<AnnouncementsPage />} />
              {/* Workflow routes - Phase 32 */}
              <Route path="workflows" element={<WorkflowListPage />} />
              <Route path="workflows/:id" element={<WorkflowEditorPage />} />
              <Route path="workflows/:id/executions/:executionId" element={<WorkflowExecutionStatusPage />} />
              {/* Approval routes - Phase 35 */}
              <Route path="approvals" element={<ApprovalListPage />} />
              {/* System settings */}
              <Route path="settings" element={<SystemSettingsPage />} />
              {/* GitOps delivery routes */}
              <Route path="delivery" element={<Navigate to="/delivery/projects" replace />} />
              <Route path="delivery/projects" element={<DeliveryPage />} />
              <Route path="delivery/environments" element={<DeliveryPage />} />
              <Route path="delivery/clusters" element={<DeliveryPage />} />
              <Route path="delivery/templates" element={<DeliveryPage />} />
              <Route path="delivery/apps" element={<DeliveryPage />} />
              <Route path="delivery/releases" element={<DeliveryPage />} />
              <Route path="delivery/settings" element={<DeliveryPage />} />
              <Route path="delivery/releases/:id" element={<DeliveryReleaseDetailPage />} />
              <Route path="test-reconnect" element={<TestReconnectPage />} />
              {/* Kubernetes routes - Phase 7 */}
              <Route path="kubernetes">
                <Route index element={<KubernetesPage />} />
                <Route path="overview" element={<ClusterOverviewPage />} />
              </Route>
              <Route path="kubernetes/workloads" element={<K8sLayout />}>
                <Route path="namespaces/:namespace/pods" element={<PodListPage />} />
                <Route path="namespaces/:namespace/pods/:pod" element={<PodDetailPage />} />
                <Route path="namespaces/:namespace/deployments" element={<DeploymentListPage />} />
                <Route path="namespaces/:namespace/deployments/:deployment" element={<DeploymentDetailPage />} />
                <Route path="namespaces/:namespace/services" element={<ServiceListPage />} />
                <Route path="namespaces/:namespace/services/:service" element={<ServiceDetailPage />} />
                <Route path="namespaces/:namespace/configmaps" element={<ConfigMapListPage />} />
                <Route path="namespaces/:namespace/secrets" element={<SecretListPage />} />
                <Route path="hpa" element={<HPAListPage />} />
                <Route path="namespaces/:namespace/hpa/:name" element={<HPADetailPage />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </ErrorBoundary>
      </QueryClientProvider>
    </ConfigProvider>
  );
}
