import { Table, Tag } from 'antd';
import type { TableColumnsType } from 'antd';
import { useOutletContext } from 'react-router-dom';
import { useKubernetesStore } from '../../stores/kubernetesStore';
import { k8sApi, type SecretResponse } from '../../api/kubernetes';
import { useK8sPaginatedList } from '../../hooks/useK8sPaginatedList';

const PAGE_SIZE = 20;

const SECRET_TYPE_COLORS: Record<string, string> = {
  Opaque: 'default',
  'kubernetes.io/tls': 'orange',
  'kubernetes.io/dockerconfigjson': 'blue',
  'kubernetes.io/service-account-token': 'green',
};

export default function SecretListPage() {
  const { selectedNamespace } = useOutletContext<{ selectedNamespace: string }>();
  const selectedClusterId = useKubernetesStore((s) => s.selectedClusterId);

  const {
    items,
    isLoading,
    isFetching,
    loadMore,
    hasMore,
    remaining,
    total,
  } = useK8sPaginatedList<SecretResponse>({
    queryKey: ['secrets', selectedClusterId, selectedNamespace],
    queryFn: (continueToken) =>
      k8sApi.listSecrets(selectedClusterId!, selectedNamespace, {
        limit: PAGE_SIZE,
        continueToken,
      }),
    enabled: !!selectedClusterId,
  });



  const columns: TableColumnsType<SecretResponse> = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      width: 200,
    },
    {
      title: 'Namespace',
      dataIndex: 'namespace',
      key: 'namespace',
      width: 120,
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      width: 200,
      render: (type: string) => (
        <Tag color={SECRET_TYPE_COLORS[type] || 'default'}>{type}</Tag>
      ),
    },
    {
      title: 'Keys 数量',
      dataIndex: 'keysCount',
      key: 'keysCount',
      width: 100,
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
      <h1 className="text-2xl font-semibold mb-6">Secrets</h1>

      {/* Table */}
      <Table
        columns={columns}
        dataSource={items}
        rowKey="name"
        loading={isLoading || isFetching}
        pagination={{
          total,
          pageSize: PAGE_SIZE,
          showTotal: (total, range) => `当前显示 ${range[0]}-${range[1]} 条，还有 ${remaining} 条可加载`,
          onChange: loadMore,
        }}
      />

      {/* Empty state */}
      {items.length === 0 && !isLoading && (
        <div className="text-center text-gray-500 mt-8">
          <p className="text-lg font-medium">暂无 Secrets</p>
          <p className="text-sm">当前 Namespace 下暂无 Secrets</p>
        </div>
      )}
    </div>
  );
}
