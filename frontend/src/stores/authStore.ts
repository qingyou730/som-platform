import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import api from '../api/client';
import type { User, ApiResponse } from '../types';

interface AuthState {
  user: User | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshAccessToken: () => Promise<void>;
  fetchCurrentUser: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,

      login: async (email, password) => {
        set({ isLoading: true, error: null });
        try {
          const res = await api.post<ApiResponse<{ token: string; user: User }>>(
            '/auth/login', { email, password }
          );
          const { token, user } = res.data.data;
          set({ user, accessToken: token, isAuthenticated: true, isLoading: false });
        } catch (err: any) {
          set({ error: err.response?.data?.message || 'Login failed', isLoading: false });
          throw err;
        }
      },

      register: async (email, username, password) => {
        set({ isLoading: true, error: null });
        try {
          await api.post<ApiResponse<{ user: User }>>(
            '/auth/register', { email, username, password }
          );
          set({ isLoading: false });
        } catch (err: any) {
          set({ error: err.response?.data?.message || 'Registration failed', isLoading: false });
          throw err;
        }
      },

      logout: async () => {
        try { await api.post('/auth/logout'); } catch {}
        set({ user: null, accessToken: null, isAuthenticated: false });
      },

      refreshAccessToken: async () => {
        const res = await api.post<ApiResponse<{ token: string }>>('/auth/refresh');
        set({ accessToken: res.data.data.token });
      },

      fetchCurrentUser: async () => {
        try {
          const res = await api.get<ApiResponse<User>>('/auth/me');
          set({ user: res.data.data, isAuthenticated: true });
        } catch {
          set({ user: null, isAuthenticated: false, accessToken: null });
        }
      },

      clearError: () => set({ error: null }),
    }),
    {
      name: 'som-auth-storage',
      partialize: (state) => ({ accessToken: state.accessToken, isAuthenticated: state.isAuthenticated, user: state.user }),
    }
  )
);
