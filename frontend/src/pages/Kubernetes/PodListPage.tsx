import { useState } from 'react';
import { Table, Tag } from '../../components/ui/shadcn-compat';
import type { TableColumnsType } from '../../components/ui/shadcn-compat';
import { Link, useOutletContext } from 'react-router-dom';
import { useKubernetesStore } from '../../stores/kubernetesStore';
import { k8sApi, type PodResponse } from '../../api/kubernetes';
import { useK8sPaginatedList } from '../../hooks/useK8sPaginatedList';
import { Input } from '../../components/ui/shadcn-compat';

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
  } = useK8sPaginatedList<PodResponse>({
    queryKey: ['pods', selectedClusterId, selectedNamespace, labelSelector],
    queryFn: ({ continueToken, pageSize }) =>
      k8sApi.listPods(selectedClusterId!, selectedNamespace, {
        limit: pageSize,
        continueToken,
        labelSelector: labelSelector || undefined,
      }),
    enabled: !!selectedClusterId,
    pageSize,
  });

  const columns: TableColumnsType<PodResponse> = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      width: 240,
      render: (name: string) => (
        <Link to={`/kubernetes/workloads/namespaces/${selectedNamespace || 'default'}/pods/${name}`} className="text-zinc-700 hover:text-zinc-950">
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
          <p className="text-lg font-medium">暂无 Pods</p>
          <p className="text-sm">当前 Namespace 下暂无 Pods</p>
        </div>
      )}
    </div>
  );
}
