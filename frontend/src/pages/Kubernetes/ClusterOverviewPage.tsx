import { Card, Statistic, Table, Tag, Skeleton } from '../../components/ui/shadcn-compat';
import type { TableColumnsType } from '../../components/ui/shadcn-compat';
import { useQuery } from '@tanstack/react-query';
import { useKubernetesStore } from '../../stores/kubernetesStore';
import { k8sApi, clusterApi, type NodeResponse, type Cluster } from '../../api/kubernetes';
import { ClusterSelector } from '../../components/kubernetes/ClusterSelector';

export default function ClusterOverviewPage() {
  const { selectedClusterId, setSelectedCluster } = useKubernetesStore();

  const { data: clusters = [] } = useQuery<Cluster[]>({
    queryKey: ['clusters'],
    queryFn: async () => {
      const result = await clusterApi.list(1, 100);
      return result.items;
    },
  });

  const {
    data: overview,
    isLoading: overviewLoading,
  } = useQuery({
    queryKey: ['clusterOverview', selectedClusterId],
    queryFn: () => k8sApi.getClusterOverview(selectedClusterId!),
    enabled: !!selectedClusterId,
  });

  const {
    data: nodes = [],
    isLoading: nodesLoading,
  } = useQuery({
    queryKey: ['nodes', selectedClusterId],
    queryFn: () => k8sApi.listNodes(selectedClusterId!),
    enabled: !!selectedClusterId,
  });

  const nodeColumns: TableColumnsType<NodeResponse> = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      width: 200,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: string) => {
        if (status === 'Ready') return <Tag color="green">Ready</Tag>;
        if (status === 'NotReady') return <Tag color="red">NotReady</Tag>;
        return <Tag color="default">Unknown</Tag>;
      },
    },
    {
      title: '角色',
      dataIndex: 'roles',
      key: 'roles',
      width: 120,
      render: (roles: string[]) => (
        <div className="flex gap-1 flex-wrap">
          {roles.map((role) => (
            <Tag key={role} color="blue">{role}</Tag>
          ))}
        </div>
      ),
    },
    {
      title: 'CPU',
      dataIndex: 'cpu',
      key: 'cpu',
      width: 100,
    },
    {
      title: '内存',
      dataIndex: 'memory',
      key: 'memory',
      width: 100,
    },
    {
      title: '时间',
      dataIndex: 'age',
      key: 'age',
      width: 120,
    },
  ];

  return (
    <div className="p-6">
      <div className="flex items-center gap-4 mb-6">
        <h1 className="text-2xl font-semibold">集群总览</h1>
        <ClusterSelector
          clusters={clusters}
          selected={selectedClusterId}
          onChange={setSelectedCluster}
        />
      </div>

      {!selectedClusterId && (
        <div className="text-center text-gray-500 mt-8">
          <p className="text-lg font-medium">请选择集群</p>
          <p className="text-sm">从上方选择或添加一个 Kubernetes 集群</p>
        </div>
      )}

      {selectedClusterId && (
        <>
          <div className="grid grid-cols-4 gap-4 mb-6">
            <Card>
              <Skeleton loading={overviewLoading} active>
                <Statistic title="节点数" value={overview?.nodeCount ?? 0} />
              </Skeleton>
            </Card>
            <Card>
              <Skeleton loading={overviewLoading} active>
                <Statistic title="Pods 总数" value={overview?.totalPods ?? 0} />
              </Skeleton>
            </Card>
            <Card>
              <Skeleton loading={overviewLoading} active>
                <Statistic title="Namespaces" value={overview?.namespaceCount ?? 0} />
              </Skeleton>
            </Card>
            <Card>
              <Skeleton loading={overviewLoading} active>
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <Tag color="green">运行中</Tag>
                    <span className="text-sm">{overview?.runningPods ?? 0}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Tag color="gold">等待中</Tag>
                    <span className="text-sm">{overview?.pendingPods ?? 0}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Tag color="red">已失败</Tag>
                    <span className="text-sm">{overview?.failedPods ?? 0}</span>
                  </div>
                </div>
              </Skeleton>
            </Card>
          </div>

          <div>
            <h2 className="text-lg font-medium mb-4">节点概览</h2>
            <Table
              columns={nodeColumns}
              dataSource={nodes}
              rowKey="name"
              loading={nodesLoading}
              pagination={false}
            />
          </div>

          {nodes.length === 0 && !nodesLoading && (
            <div className="text-center text-gray-500 mt-8">
              <p className="text-lg font-medium">暂无节点数据</p>
              <p className="text-sm">当前集群暂无节点或无法获取节点信息</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
