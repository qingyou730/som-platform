import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from './components/ErrorBoundary';
import ProtectedRoute from './components/ProtectedRoute';
import MainLayout from './layouts/MainLayout';
import K8sLayout from './layouts/K8sLayout';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import DashboardPage from './pages/DashboardPage';
import MonitoringDashboard from './pages/Monitoring';
import AlertListPage from './pages/Monitoring/alerts';
import AssetOverview from './pages/Assets';
import CredentialsPage from './pages/Operations/CredentialsPage';
import HostsPage from './pages/Operations/HostsPage';
import ScriptsPage from './pages/Operations/ScriptsPage';
import ExecutionsPage from './pages/Operations/ExecutionsPage';
import ExecutionDetailPage from './pages/Operations/ExecutionDetailPage';
import KubernetesPage from './pages/Kubernetes';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

export default function App() {
  return (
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
              <Route path="assets" element={<AssetOverview />} />
              <Route path="assets/servers" element={<AssetOverview />} />
              <Route path="assets/services" element={<AssetOverview />} />
              {/* Operations routes - Phase 6 */}
              <Route path="operations/credentials" element={<CredentialsPage />} />
              <Route path="operations/hosts" element={<HostsPage />} />
              <Route path="operations/scripts" element={<ScriptsPage />} />
              <Route path="operations/executions" element={<ExecutionsPage />} />
              <Route path="operations/executions/:executionId" element={<ExecutionDetailPage />} />
              {/* Kubernetes routes - Phase 7 */}
              <Route path="kubernetes" element={<K8sLayout />}>
                <Route index element={<KubernetesPage />} />
                <Route path="overview" element={<div className="text-gray-500">集群总览 - 待实现</div>} />
                <Route path="namespaces/:namespace/pods" element={<div className="text-gray-500">Pod 列表 - 待实现</div>} />
                <Route path="namespaces/:namespace/pods/:pod" element={<div className="text-gray-500">Pod 详情 - 待实现</div>} />
                <Route path="namespaces/:namespace/deployments" element={<div className="text-gray-500">Deployment 列表 - 待实现</div>} />
                <Route path="namespaces/:namespace/deployments/:deployment" element={<div className="text-gray-500">Deployment 详情 - 待实现</div>} />
                <Route path="namespaces/:namespace/services" element={<div className="text-gray-500">Service 列表 - 待实现</div>} />
                <Route path="namespaces/:namespace/configmaps" element={<div className="text-gray-500">ConfigMap 列表 - 待实现</div>} />
                <Route path="namespaces/:namespace/secrets" element={<div className="text-gray-500">Secret 列表 - 待实现</div>} />
                <Route path="hpa" element={<div className="text-gray-500">HPA 列表 - 待实现</div>} />
                <Route path="namespaces/:namespace/hpa/:name" element={<div className="text-gray-500">HPA 详情 - 待实现</div>} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ErrorBoundary>
    </QueryClientProvider>
  );
}
