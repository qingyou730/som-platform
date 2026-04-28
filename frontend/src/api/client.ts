import axios from 'axios';
import { useAuthStore } from '../stores/authStore';
import * as mockData from './mockData';

const MOCK_MODE = import.meta.env.VITE_MOCK_API === 'true';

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

// Mock API interceptor - returns fake data without hitting the server
if (MOCK_MODE) {
  api.interceptors.request.use((config) => {
    const url = config.url || '';

    const mockResponse = (data: any) => {
      config.adapter = () => Promise.resolve({
        data: { code: 0, message: 'success', data },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      });
      return config;
    };

    // Cluster list - /api/v1/clusters
    if (url === '/clusters' || url.match(/^\/clusters\?/)) {
      return mockResponse({ items: mockData.MOCK_CLUSTERS, total: mockData.MOCK_CLUSTERS.length, page: 1, pageSize: 20 });
    }

    // Cluster overview - /api/v1/k8s/clusters/:id/overview
    if (url.match(/\/k8s\/clusters\/\d+\/overview$/)) {
      return mockResponse(mockData.MOCK_OVERVIEW);
    }

    // Nodes - /api/v1/k8s/clusters/:id/nodes
    if (url.match(/\/k8s\/clusters\/\d+\/nodes$/)) {
      return mockResponse(mockData.MOCK_NODES);
    }

    // Namespaces - /api/v1/k8s/clusters/:id/namespaces
    if (url.match(/\/k8s\/clusters\/\d+\/namespaces$/)) {
      return mockResponse(mockData.MOCK_NAMESPACES);
    }

    // Pods list - /api/v1/k8s/clusters/:id/namespaces/:ns/pods
    if (url.match(/\/k8s\/clusters\/\d+\/namespaces\/[^/]+\/pods$/)) {
      return mockResponse({ items: mockData.MOCK_PODS, continue: undefined });
    }

    // Pod detail
    if (url.match(/\/k8s\/clusters\/\d+\/namespaces\/[^/]+\/pods\/[^/]+$/)) {
      return mockResponse(mockData.MOCK_POD_DETAIL);
    }

    // Deployments list
    if (url.match(/\/k8s\/clusters\/\d+\/namespaces\/[^/]+\/deployments$/)) {
      return mockResponse(mockData.MOCK_DEPLOYMENTS);
    }

    // Deployment detail
    if (url.match(/\/k8s\/clusters\/\d+\/namespaces\/[^/]+\/deployments\/[^/]+$/)) {
      return mockResponse({ deployment: mockData.MOCK_DEPLOYMENTS[0] });
    }

    // Services
    if (url.match(/\/k8s\/clusters\/\d+\/namespaces\/[^/]+\/services$/)) {
      return mockResponse(mockData.MOCK_SERVICES);
    }

    // ConfigMaps
    if (url.match(/\/k8s\/clusters\/\d+\/namespaces\/[^/]+\/configmaps$/)) {
      return mockResponse(mockData.MOCK_CONFIGMAPS);
    }

    // Secrets
    if (url.match(/\/k8s\/clusters\/\d+\/namespaces\/[^/]+\/secrets$/)) {
      return mockResponse(mockData.MOCK_SECRETS);
    }

    // HPA list - /api/v1/k8s/clusters/:id/hpas
    if (url.match(/\/k8s\/clusters\/\d+\/hpas$/)) {
      return mockResponse(mockData.MOCK_HPAS);
    }

    // HPA detail
    if (url.match(/\/k8s\/clusters\/\d+\/namespaces\/[^/]+\/hpas\/[^/]+$/)) {
      return mockResponse(mockData.MOCK_HPA_DETAIL);
    }

    return config;
  });
}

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
    return Promise.reject(error);
  }
);

export default api;
