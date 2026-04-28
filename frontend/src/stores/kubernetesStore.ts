import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface KubernetesState {
  selectedClusterId: number | null;
  lastNamespace: string | null;
  setSelectedCluster: (id: number | null) => void;
  setLastNamespace: (ns: string | null) => void;
  getSelectedClusterId: () => number | null;
}

const STORAGE_KEY = 'k8s_selected_cluster';

export const useKubernetesStore = create<KubernetesState>()(
  persist(
    (set, get) => ({
      selectedClusterId: null,
      lastNamespace: null,

      setSelectedCluster: (id: number | null) => {
        set({ selectedClusterId: id, lastNamespace: null });
      },

      setLastNamespace: (ns: string | null) => {
        set({ lastNamespace: ns });
      },

      getSelectedClusterId: () => {
        return get().selectedClusterId;
      },
    }),
    {
      name: STORAGE_KEY,
      partialize: (state) => ({ selectedClusterId: state.selectedClusterId, lastNamespace: state.lastNamespace }),
    }
  )
);
