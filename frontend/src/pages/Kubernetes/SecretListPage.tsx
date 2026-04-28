import { Table, Tag, Skeleton, message } from 'antd';
import type { TableColumnsType } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { useKubernetesStore } from '../../stores/kubernetesStore';
import { k8sApi, type SecretResponse } from '../../api/kubernetes';

const SECRET_TYPE_COLORS: Record<string, string> = {
  Opaque: 'default',
  'kubernetes.io/tls': 'orange',
  'kubernetes.io/dockerconfigjson': 'blue',
  'kubernetes.io/service-account-token': 'green',
};

export default function SecretListPage() {
  const { namespace = '' } = useParams<{ namespace: string }>();
  const selectedClusterId = useKubernetesStore((s) => s.selectedClusterId);

  const {
    data,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['secrets', selectedClusterId, namespace],
    queryFn: () => k8sApi.listSecrets(selectedClusterId!, namespace || ''),
    enabled: !!selectedClusterId,
  });

  const handleApiError = (err: unknown) => {
    console.error(err);
    message.error('加载失败，请重试');
  };

  if (error) {
    handleApiError(error);
  }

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

  const secrets = data || [];

  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold mb-6">Secrets</h1>

      {/* Table */}
      <Table
        columns={columns}
        dataSource={secrets}
        rowKey="name"
        loading={isLoading}
        pagination={false}
      />

      {/* Empty state */}
      {secrets.length === 0 && !isLoading && (
        <div className="text-center text-gray-500 mt-8">
          <p className="text-lg font-medium">暂无 Secrets</p>
          <p className="text-sm">当前 Namespace 下暂无 Secrets</p>
        </div>
      )}
    </div>
  );
}
