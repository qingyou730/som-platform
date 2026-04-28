import { useState } from 'react';
import { Table, Input, Tag, Skeleton, message } from 'antd';
import type { TableColumnsType } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { useKubernetesStore } from '../../stores/kubernetesStore';
import { k8sApi, type ServiceResponse } from '../../api/kubernetes';

const SERVICE_TYPE_COLORS: Record<string, string> = {
  ClusterIP: 'blue',
  NodePort: 'green',
  LoadBalancer: 'purple',
};

export default function ServiceListPage() {
  const { namespace = '' } = useParams<{ namespace: string }>();
  const selectedClusterId = useKubernetesStore((s) => s.selectedClusterId);
  const [labelSelector, setLabelSelector] = useState('');

  const {
    data,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['services', selectedClusterId, namespace],
    queryFn: () => k8sApi.listServices(selectedClusterId!, namespace || ''),
    enabled: !!selectedClusterId,
  });

  const handleApiError = (err: unknown) => {
    console.error(err);
    message.error('加载失败，请重试');
  };

  if (error) {
    handleApiError(error);
  }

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

  const services = data || [];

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
        dataSource={services}
        rowKey="name"
        loading={isLoading}
        pagination={false}
      />

      {/* Empty state */}
      {services.length === 0 && !isLoading && (
        <div className="text-center text-gray-500 mt-8">
          <p className="text-lg font-medium">暂无 Services</p>
          <p className="text-sm">当前 Namespace 下暂无 Services</p>
        </div>
      )}
    </div>
  );
}
