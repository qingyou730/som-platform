import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface KubernetesState {
  selectedClusterId: number | null;
  setSelectedCluster: (id: number | null) => void;
  getSelectedClusterId: () => number | null;
}

const STORAGE_KEY = 'k8s_selected_cluster';

export const useKubernetesStore = create<KubernetesState>()(
  persist(
    (set, get) => ({
      selectedClusterId: null,

      setSelectedCluster: (id: number | null) => {
        set({ selectedClusterId: id });
      },

      getSelectedClusterId: () => {
        return get().selectedClusterId;
      },
    }),
    {
      name: STORAGE_KEY,
      partialize: (state) => ({ selectedClusterId: state.selectedClusterId }),
    }
  )
);
