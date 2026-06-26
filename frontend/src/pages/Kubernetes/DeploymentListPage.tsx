import { useState } from 'react';
import { Table, Tag } from '../../components/ui/shadcn-compat';
import type { TableColumnsType } from '../../components/ui/shadcn-compat';
import { Link, useOutletContext } from 'react-router-dom';
import { useKubernetesStore } from '../../stores/kubernetesStore';
import { k8sApi, type DeploymentResponse } from '../../api/kubernetes';
import { useK8sPaginatedList } from '../../hooks/useK8sPaginatedList';
import { Input } from '../../components/ui/shadcn-compat';

const PAGE_SIZE = 20;

const DEPLOYMENT_STATUS_COLORS: Record<string, string> = {
  Available: 'green',
  Progressing: 'blue',
  ReplicaFailure: 'red',
  Unknown: 'default',
};

const DEPLOYMENT_STATUS_TEXT: Record<string, string> = {
  Available: '可用',
  Progressing: '更新中',
  ReplicaFailure: '副本失败',
  Unknown: '未知',
};

export default function DeploymentListPage() {
  const { selectedNamespace } = useOutletContext<{ selectedNamespace: string }>();
  const selectedClusterId = useKubernetesStore((s) => s.selectedClusterId);
  const [labelSelector, setLabelSelector] = useState('');
  const [pageSize, setPageSize] = useState(PAGE_SIZE);

  const {
    items,
    isLoading,
    isFetching,
    loadMore,
    reset,
    remaining,
    total,
  } = useK8sPaginatedList<DeploymentResponse>({
    queryKey: ['deployments', selectedClusterId, selectedNamespace, labelSelector],
    queryFn: ({ continueToken, pageSize }) =>
      k8sApi.listDeployments(selectedClusterId!, selectedNamespace, {
        limit: pageSize,
        continueToken,
        labelSelector: labelSelector || undefined,
      }),
    enabled: !!selectedClusterId,
    pageSize,
  });

  const columns: TableColumnsType<DeploymentResponse> = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      width: 200,
      render: (name: string) => (
        <Link to={`/kubernetes/workloads/namespaces/${selectedNamespace || 'default'}/deployments/${name}`} className="text-zinc-700 hover:text-zinc-950">
          {name}
        </Link>
      ),
    },
    {
      title: 'Namespace',
      dataIndex: 'namespace',
      key: 'namespace',
      width: 120,
    },
    {
      title: '副本数',
      dataIndex: 'replicas',
      key: 'replicas',
      width: 80,
    },
    {
      title: '可用副本',
      dataIndex: 'availableReplicas',
      key: 'availableReplicas',
      width: 100,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: string) => (
        <Tag color={DEPLOYMENT_STATUS_COLORS[status] || 'default'}>
          {DEPLOYMENT_STATUS_TEXT[status] || status}
        </Tag>
      ),
    },
    {
      title: '年龄',
      dataIndex: 'age',
      key: 'age',
      width: 120,
    },
  ];

  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold mb-6">Deployments</h1>

      {/* Search/Filter Bar */}
      <div className="mb-4 flex gap-4">
        <Input.Search
          placeholder="标签筛选 (e.g., app=nginx)"
          value={labelSelector}
          onChange={(e) => setLabelSelector(e.target.value)}
          onSearch={(val) => setLabelSelector(val)}
          allowClear
          style={{ width: 300 }}
        />
      </div>

      {/* Table */}
      <Table
        columns={columns}
        dataSource={items}
        rowKey="name"
        loading={isLoading || isFetching}
        pagination={{
          total,
          pageSize,
          showTotal: (_total, range) => `当前显示 ${range[0]}-${range[1]} 条，还有 ${remaining} 条可加载`,
          onChange: (_page, newPageSize) => {
            if (newPageSize !== pageSize) {
              setPageSize(newPageSize);
              reset();
            } else {
              loadMore();
            }
          },
          pageSizeOptions: ['10', '20', '50', '100'],
        }}
      />

      {/* Empty state */}
      {items.length === 0 && !isLoading && (
        <div className="text-center text-gray-500 mt-8">
          <p className="text-lg font-medium">暂无 Deployments</p>
          <p className="text-sm">当前 Namespace 下暂无 Deployments</p>
        </div>
      )}
    </div>
  );
}
