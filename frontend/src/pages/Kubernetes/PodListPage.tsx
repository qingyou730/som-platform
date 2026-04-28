import { useState } from 'react';
import { Table, Button, Input, Tag, Skeleton, message } from 'antd';
import type { TableColumnsType } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { useKubernetesStore } from '../../stores/kubernetesStore';
import { k8sApi, type PodResponse } from '../../api/kubernetes';

const POD_STATUS_COLORS: Record<string, string> = {
  Running: 'green',
  Pending: 'gold',
  Failed: 'red',
  Succeeded: 'blue',
  Unknown: 'default',
};

const POD_STATUS_TEXT: Record<string, string> = {
  Running: '运行中',
  Pending: '等待中',
  Failed: '已失败',
  Succeeded: '已完成',
  Unknown: '未知',
};

const PAGE_SIZE = 20;

export default function PodListPage() {
  const { namespace = '' } = useParams<{ namespace: string }>();
  const selectedClusterId = useKubernetesStore((s) => s.selectedClusterId);
  const [labelSelector, setLabelSelector] = useState('');
  const [continueToken, setContinueToken] = useState<string | undefined>();

  const {
    data,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['pods', selectedClusterId, namespace, continueToken, labelSelector],
    queryFn: () =>
      k8sApi.listPods(selectedClusterId!, namespace || '', {
        limit: PAGE_SIZE,
        continueToken,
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

  const columns: TableColumnsType<PodResponse> = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      width: 240,
      render: (name: string) => (
        <Link to={`/kubernetes/namespaces/${namespace}/pods/${name}`} className="text-blue-500 hover:text-blue-600">
          {name}
        </Link>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: string) => (
        <Tag color={POD_STATUS_COLORS[status] || 'default'}>
          {POD_STATUS_TEXT[status] || status}
        </Tag>
      ),
    },
    {
      title: '重启次数',
      dataIndex: 'restartCount',
      key: 'restartCount',
      width: 100,
    },
    {
      title: '年龄',
      dataIndex: 'age',
      key: 'age',
      width: 120,
    },
  ];

  const pods = data?.items || [];

  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold mb-6">Pods</h1>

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
        dataSource={pods}
        rowKey="name"
        loading={isLoading}
        pagination={false}
      />

      {/* Load More */}
      {data?.continue && (
        <div className="mt-4 text-center">
          <Button onClick={() => setContinueToken(data.continue)} loading={isLoading}>
            加载更多
          </Button>
        </div>
      )}

      {/* Empty state */}
      {pods.length === 0 && !isLoading && (
        <div className="text-center text-gray-500 mt-8">
          <p className="text-lg font-medium">暂无 Pods</p>
          <p className="text-sm">当前 Namespace 下暂无 Pods</p>
        </div>
      )}
    </div>
  );
}
