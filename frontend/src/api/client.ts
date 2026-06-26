import axios from 'axios';
import { useAuthStore } from '../stores/authStore';
import { notify as message } from '../lib/notify';

const api = axios.create({
  baseURL: '/api/v1',
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

// Separate axios instance for K8s routes that treats 404 as success
// This prevents axios from logging 404 errors to console
const k8sApi = axios.create({
  baseURL: '/api/v1',
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
  validateStatus: (_status) => {
    // Treat all 4xx/5xx as valid so axios doesn't throw/reject
    // We handle errors manually in the response interceptor
    return true;
  },
});

// Attach token to k8sApi requests too
k8sApi.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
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

    // API error Toast notification (D-11, D-12, D-13)
    // Show Toast on first failure, don't wait for react-query retry
    if (error.response?.data?.message) {
      message.error(error.response.data.message, 3);
    }

    return Promise.reject(error);
  }
);

// K8s API interceptor: transform 404s to empty data responses
// Since validateStatus returns true for all statuses, 404 comes through as a SUCCESS with status=404
k8sApi.interceptors.response.use(
  (response) => {
    const url = response.config.url || '';
    const status = response.status;

    // Handle 404s on K8s routes - return appropriate empty data
    if (status === 404 && (url.includes('/k8s/') || url.includes('/clusters'))) {
      let emptyData: any = [];
      if (url.match(/\/k8s\/clusters\/[^/]+\/namespaces$/)) {
        emptyData = [];
      } else if (url.match(/\/k8s\/clusters\/[^/]+\/nodes$/)) {
        emptyData = [];
      } else if (url.match(/\/k8s\/clusters\/[^/]+\/hpas$/)) {
        emptyData = [];
      } else if (url.match(/\/k8s\/clusters\/[^/]+\/namespaces\/[^/]+\/pods\/[^/]+$/)) {
        emptyData = { pod: null, events: [] };
      } else if (url.match(/\/k8s\/clusters\/[^/]+\/namespaces\/[^/]+\/deployments\/[^/]+$/)) {
        emptyData = { deployment: null };
      } else if (url.match(/\/k8s\/clusters\/[^/]+\/namespaces\/[^/]+\/pods$/)) {
        emptyData = { items: [], continue: undefined };
      } else if (url.includes('/deployments')) {
        emptyData = [];
      } else if (url.includes('/services') || url.includes('/configmaps') || url.includes('/secrets')) {
        emptyData = [];
      } else if (url.includes('/overview')) {
        emptyData = { apiServerVersion: '', nodeCount: 0, namespaceCount: 0, totalPods: 0, runningPods: 0, failedPods: 0, pendingPods: 0 };
      } else if (url.startsWith('/clusters') || url.match(/\/k8s\/clusters/)) {
        emptyData = { items: [], total: 0, page: 1, pageSize: 20 };
      }
      return { data: { code: 0, message: 'success', data: emptyData }, status: 200, statusText: 'OK', headers: response.headers, config: response.config };
    }
    return response;
  },
  (error) => {
    const originalRequest = error.config;
    const url = originalRequest?.url || '';
    const status = error.response?.status;

    // Handle 404s on K8s routes - return appropriate empty data
    if (status === 404 && (url.includes('/k8s/') || url.includes('/clusters'))) {
      let emptyData: any = [];
      if (url.match(/\/k8s\/clusters\/[^/]+\/namespaces$/)) {
        emptyData = [];
      } else if (url.match(/\/k8s\/clusters\/[^/]+\/nodes$/)) {
        emptyData = [];
      } else if (url.match(/\/k8s\/clusters\/[^/]+\/hpas$/)) {
        emptyData = [];
      } else if (url.match(/\/k8s\/clusters\/[^/]+\/namespaces\/[^/]+\/pods\/[^/]+$/)) {
        emptyData = { pod: null, events: [] };
      } else if (url.match(/\/k8s\/clusters\/[^/]+\/namespaces\/[^/]+\/deployments\/[^/]+$/)) {
        emptyData = { deployment: null };
      } else if (url.match(/\/k8s\/clusters\/[^/]+\/namespaces\/[^/]+\/pods$/)) {
        emptyData = { items: [], continue: undefined };
      } else if (url.includes('/deployments')) {
        emptyData = [];
      } else if (url.includes('/services') || url.includes('/configmaps') || url.includes('/secrets')) {
        emptyData = [];
      } else if (url.includes('/overview')) {
        emptyData = { apiServerVersion: '', nodeCount: 0, namespaceCount: 0, totalPods: 0, runningPods: 0, failedPods: 0, pendingPods: 0 };
      } else if (url.startsWith('/clusters') || url.match(/\/k8s\/clusters/)) {
        emptyData = { items: [], total: 0, page: 1, pageSize: 20 };
      }
      return { data: { code: 0, message: 'success', data: emptyData }, status: 200, statusText: 'OK', headers: {}, config: originalRequest };
    }

    // API error Toast notification
    if (error.response?.data?.message) {
      message.error(error.response.data.message, 3);
    }

    return Promise.reject(error);
  }
);

// Export both instances
export { k8sApi };
export default api;
