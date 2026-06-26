import { useState, useEffect } from 'react';
import { ClusterSelector } from '../components/kubernetes/ClusterSelector';
import { useKubernetesStore } from '../stores/kubernetesStore';
import { k8sApi, clusterApi } from '../api/kubernetes';
import { useQuery } from '@tanstack/react-query';
import { Outlet } from 'react-router-dom';
import type { Cluster } from '../api/kubernetes';
import { Select } from '../components/ui/shadcn-compat';

export default function K8sLayout() {
  const { selectedClusterId, setSelectedCluster, lastNamespace, setLastNamespace } = useKubernetesStore();
  const [selectedNamespace, setSelectedNamespace] = useState<string>('');

  // Fetch clusters for ClusterSelector
  const { data: clusters = [] } = useQuery<Cluster[]>({
    queryKey: ['clusters'],
    queryFn: async () => {
      const result = await clusterApi.list(1, 100);
      return result.items;
    },
  });

  // Fetch namespaces when cluster changes
  const { data: namespaces = [] } = useQuery<string[]>({
    queryKey: ['k8s', 'namespaces', selectedClusterId],
    queryFn: () => k8sApi.listNamespaces(selectedClusterId!),
    enabled: !!selectedClusterId,
  });

  // Initialize namespace from store on mount
  useEffect(() => {
    if (lastNamespace) {
      setSelectedNamespace(lastNamespace);
    } else {
      setSelectedNamespace('default');
    }
  }, [lastNamespace]);

  const handleClusterChange = (clusterId: number) => {
    setSelectedCluster(clusterId);
    setSelectedNamespace('default');
    setLastNamespace('default');
  };

  const handleNamespaceChange = (ns: string) => {
    setSelectedNamespace(ns);
    setLastNamespace(ns || null);
  };

  return (
    <div className="space-y-4">
      {/* K8s Page Header */}
      <div className="flow-surface flex items-center gap-4 p-4">
        <ClusterSelector
          clusters={clusters}
          selected={selectedClusterId}
          onChange={handleClusterChange}
        />
        <Select
          value={selectedNamespace || undefined}
          onChange={handleNamespaceChange}
          placeholder="选择命名空间"
          allowClear
          style={{ minWidth: 180 }}
          options={[
            { value: '', label: '全部命名空间' },
            ...namespaces.map(ns => ({ value: ns, label: ns })),
          ]}
        />
      </div>
      <Outlet context={{ selectedNamespace, selectedClusterId }} />
    </div>
  );
}
