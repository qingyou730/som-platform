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
    if (error.response?.status === 404 && url.includes('/k8s/')) {
      console.warn(`[K8s API] 404 for ${url} - likely no cluster configured`);
      // Return empty data for list endpoints
      return { data: { code: 0, message: 'success', data: [] }, status: 200, statusText: 'OK', headers: {}, config: originalRequest };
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
