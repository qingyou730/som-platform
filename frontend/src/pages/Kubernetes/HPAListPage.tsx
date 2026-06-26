import { useState } from 'react';
import { Table, Tag, Skeleton } from '../../components/ui/shadcn-compat';
import type { TableColumnsType } from '../../components/ui/shadcn-compat';
import { Link, useOutletContext } from 'react-router-dom';
import { useKubernetesStore } from '../../stores/kubernetesStore';
import { k8sApi, type HPAResponse } from '../../api/kubernetes';
import { useK8sPaginatedList } from '../../hooks/useK8sPaginatedList';

const PAGE_SIZE = 20;

export default function HPAListPage() {
  const { selectedNamespace } = useOutletContext<{ selectedNamespace: string }>();
  const selectedClusterId = useKubernetesStore((s) => s.selectedClusterId);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);

  const {
    items,
    isLoading,
    isFetching,
    loadMore,
    reset,
    remaining,
    total,
  } = useK8sPaginatedList<HPAResponse>({
    queryKey: ['hpas', selectedClusterId, selectedNamespace],
    queryFn: ({ continueToken, pageSize }) =>
      k8sApi.listHPAs(selectedClusterId!, {
        limit: pageSize,
        continueToken,
        namespace: selectedNamespace || undefined,
      }),
    enabled: !!selectedClusterId,
    pageSize,
  });

  const getStatusColor = (hpa: HPAResponse) => {
    // If current equals desired and within bounds, it's healthy
    if (hpa.currentReplicas === hpa.desiredReplicas) {
      return 'green';
    }
    // If scaling up/down, it's processing
    if (hpa.currentReplicas < hpa.desiredReplicas) {
      return 'blue';
    }
    return 'gold';
  };

  const getStatusText = (hpa: HPAResponse) => {
    if (hpa.currentReplicas === hpa.desiredReplicas) {
      return '稳定';
    }
    if (hpa.currentReplicas < hpa.desiredReplicas) {
      return '扩容中';
    }
    return '缩容中';
  };

  const columns: TableColumnsType<HPAResponse> = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      width: 200,
      render: (name: string, record: HPAResponse) => (
        <Link
          to={`/kubernetes/workloads/namespaces/${record.namespace}/hpa/${name}`}
          className="text-zinc-700 hover:text-zinc-950"
        >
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
      title: '最小副本',
      dataIndex: 'minReplicas',
      key: 'minReplicas',
      width: 100,
      render: (min: number | null) => min ?? '-',
    },
    {
      title: '最大副本',
      dataIndex: 'maxReplicas',
      key: 'maxReplicas',
      width: 100,
    },
    {
      title: '当前副本',
      dataIndex: 'currentReplicas',
      key: 'currentReplicas',
      width: 100,
    },
    {
      title: '目标副本',
      dataIndex: 'desiredReplicas',
      key: 'desiredReplicas',
      width: 100,
    },
    {
      title: '目标 CPU',
      dataIndex: 'targetCPUPercent',
      key: 'targetCPUPercent',
      width: 100,
      render: (cpu?: number) => cpu ? `${cpu}%` : '-',
    },
    {
      title: '目标内存',
      dataIndex: 'targetMemoryPercent',
      key: 'targetMemoryPercent',
      width: 100,
      render: (mem?: number) => mem ? `${mem}%` : '-',
    },
    {
      title: '状态',
      key: 'status',
      width: 100,
      render: (_: any, record: HPAResponse) => (
        <Tag color={getStatusColor(record)}>
          {getStatusText(record)}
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
      <h1 className="text-2xl font-semibold mb-6">弹性伸缩</h1>

      <Skeleton loading={isLoading} active>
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
      </Skeleton>

      {/* Empty state */}
      {items.length === 0 && !isLoading && (
        <div className="text-center text-gray-500 mt-8">
          <p className="text-lg font-medium">暂无 HPA</p>
          <p className="text-sm">当前集群暂无 HPA 资源</p>
        </div>
      )}
    </div>
  );
}
