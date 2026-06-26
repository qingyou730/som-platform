import { useState } from 'react';
import { Table, Tag } from '../../components/ui/shadcn-compat';
import type { TableColumnsType } from '../../components/ui/shadcn-compat';
import { useOutletContext, useNavigate } from 'react-router-dom';
import { useKubernetesStore } from '../../stores/kubernetesStore';
import { k8sApi, type ServiceResponse } from '../../api/kubernetes';
import { useK8sPaginatedList } from '../../hooks/useK8sPaginatedList';
import { Input } from '../../components/ui/shadcn-compat';

const PAGE_SIZE = 20;

const SERVICE_TYPE_COLORS: Record<string, string> = {
  ClusterIP: 'blue',
  NodePort: 'green',
  LoadBalancer: 'purple',
};

export default function ServiceListPage() {
  const { selectedNamespace } = useOutletContext<{ selectedNamespace: string }>();
  const selectedClusterId = useKubernetesStore((s) => s.selectedClusterId);
  const navigate = useNavigate();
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
  } = useK8sPaginatedList<ServiceResponse>({
    queryKey: ['services', selectedClusterId, selectedNamespace, labelSelector],
    queryFn: ({ continueToken, pageSize }) =>
      k8sApi.listServices(selectedClusterId!, selectedNamespace, {
        limit: pageSize,
        continueToken,
      }),
    enabled: !!selectedClusterId,
    pageSize,
  });

  const columns: TableColumnsType<ServiceResponse> = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      width: 200,
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      width: 120,
      render: (type: string) => (
        <Tag color={SERVICE_TYPE_COLORS[type] || 'default'}>{type}</Tag>
      ),
    },
    {
      title: 'ClusterIP',
      dataIndex: 'clusterIP',
      key: 'clusterIP',
      width: 140,
    },
    {
      title: '端口',
      dataIndex: 'ports',
      key: 'ports',
      width: 200,
      ellipsis: true,
      render: (ports: ServiceResponse['ports']) => {
        if (!ports || ports.length === 0) return '-';
        return ports.map((p) => `${p.port}:${p.targetPort}/${p.protocol}`).join(', ');
      },
    },
  ];

  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold mb-6">Services</h1>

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
        onRow={(record) => ({
          onClick: () => {
            navigate(`/kubernetes/workloads/namespaces/${record.namespace}/services/${record.name}`);
          },
          style: { cursor: 'pointer' },
        })}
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
          <p className="text-lg font-medium">暂无 Services</p>
          <p className="text-sm">当前 Namespace 下暂无 Services</p>
        </div>
      )}
    </div>
  );
}
