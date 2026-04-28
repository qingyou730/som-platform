import { useState } from 'react';
import { Table, Input, Tag, Skeleton, message } from 'antd';
import type { TableColumnsType } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { useKubernetesStore } from '../../stores/kubernetesStore';
import { k8sApi, type DeploymentResponse } from '../../api/kubernetes';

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
  const { namespace = '' } = useParams<{ namespace: string }>();
  const selectedClusterId = useKubernetesStore((s) => s.selectedClusterId);
  const [labelSelector, setLabelSelector] = useState('');

  const {
    data,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['deployments', selectedClusterId, namespace, labelSelector],
    queryFn: () =>
      k8sApi.listDeployments(selectedClusterId!, namespace || '', {
        labelSelector: labelSelector || undefined,
      }),
    enabled: !!selectedClusterId,
  });

  const handleApiError = (err: unknown) => {
    console.error(err);
    message.error('加载失败，请重试');
  };

  if (error) {
    handleApiError(error);
  }

  const columns: TableColumnsType<DeploymentResponse> = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      width: 200,
      render: (name: string) => (
        <Link to={`/kubernetes/namespaces/${namespace}/deployments/${name}`} className="text-blue-500 hover:text-blue-600">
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

  const deployments = data || [];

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
        dataSource={deployments}
        rowKey="name"
        loading={isLoading}
        pagination={false}
      />

      {/* Empty state */}
      {deployments.length === 0 && !isLoading && (
        <div className="text-center text-gray-500 mt-8">
          <p className="text-lg font-medium">暂无 Deployments</p>
          <p className="text-sm">当前 Namespace 下暂无 Deployments</p>
        </div>
      )}
    </div>
  );
}
