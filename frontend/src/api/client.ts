import axios from 'axios';
import { useAuthStore } from '../stores/authStore';

const api = axios.create({
  baseURL: '/api/v1',
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

// Request interceptor: attach access token
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor: handle 401 with token refresh (once only)
let isRefreshing = false;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const url = originalRequest?.url || '';

    // Silently handle 404 on K8s routes - return empty data instead of error
    // This happens when no cluster is configured or cluster doesn't exist
    const isK8sOrClusterRoute = url.includes('/k8s/') || url.includes('/clusters');
    if (error.response?.status === 404 && isK8sOrClusterRoute) {
      // Return appropriate empty structure based on endpoint
      let emptyData: any = [];
      if (url.startsWith('/clusters') || url.match(/\/k8s\/clusters/)) {
        emptyData = { items: [], total: 0, page: 1, pageSize: 20 };
      } else if (url.includes('/overview')) {
        emptyData = { apiServerVersion: '', nodeCount: 0, namespaceCount: 0, totalPods: 0, runningPods: 0, failedPods: 0, pendingPods: 0 };
      } else if (url.includes('/namespaces')) {
        emptyData = [];
      } else if (url.includes('/nodes')) {
        emptyData = [];
      } else if (url.includes('/hpas')) {
        emptyData = [];
      } else if (url.match(/\/pods\/[^/]+$/)) {
        emptyData = { pod: null, events: [] };
      } else if (url.match(/\/deployments\/[^/]+$/)) {
        emptyData = { deployment: null };
      } else if (url.includes('/pods')) {
        emptyData = { items: [], continue: undefined };
      } else if (url.includes('/deployments')) {
        emptyData = [];
      } else if (url.includes('/services') || url.includes('/configmaps') || url.includes('/secrets')) {
        emptyData = [];
      }
      return { data: { code: 0, message: 'success', data: emptyData }, status: 200, statusText: 'OK', headers: {}, config: originalRequest };
    }

    // Don't retry if: already retried, no token exists, or it's the refresh/login endpoint itself
    const skipRetry =
      originalRequest._retry ||
      !useAuthStore.getState().accessToken ||
      originalRequest.url?.includes('/auth/refresh') ||
      originalRequest.url?.includes('/auth/login');

    if (error.response?.status === 401 && !skipRetry && !isRefreshing) {
      originalRequest._retry = true;
      isRefreshing = true;
      try {
        await useAuthStore.getState().refreshAccessToken();
        const newToken = useAuthStore.getState().accessToken;
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api.request(originalRequest);
      } catch {
        useAuthStore.getState().logout();
        window.location.href = '/login';
      } finally {
        isRefreshing = false;
      }
    }
    return Promise.reject(error);
  }
);

export default api;
