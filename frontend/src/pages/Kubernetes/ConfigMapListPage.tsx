import { useState } from 'react';
import { Table, Input, Skeleton, message } from 'antd';
import type { TableColumnsType } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { useKubernetesStore } from '../../stores/kubernetesStore';
import { k8sApi, type ConfigMapResponse } from '../../api/kubernetes';

export default function ConfigMapListPage() {
  const { namespace = '' } = useParams<{ namespace: string }>();
  const selectedClusterId = useKubernetesStore((s) => s.selectedClusterId);

  const {
    data,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['configmaps', selectedClusterId, namespace],
    queryFn: () => k8sApi.listConfigMaps(selectedClusterId!, namespace || ''),
    enabled: !!selectedClusterId,
  });

  const handleApiError = (err: unknown) => {
    console.error(err);
    message.error('加载失败，请重试');
  };

  if (error) {
    handleApiError(error);
  }

  const columns: TableColumnsType<ConfigMapResponse> = [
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

  const configmaps = data || [];

  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold mb-6">ConfigMaps</h1>

      {/* Table */}
      <Table
        columns={columns}
        dataSource={configmaps}
        rowKey="name"
        loading={isLoading}
        pagination={false}
      />

      {/* Empty state */}
      {configmaps.length === 0 && !isLoading && (
        <div className="text-center text-gray-500 mt-8">
          <p className="text-lg font-medium">暂无 ConfigMaps</p>
          <p className="text-sm">当前 Namespace 下暂无 ConfigMaps</p>
        </div>
      )}
    </div>
  );
}
