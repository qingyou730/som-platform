import { useState } from 'react';
import { Table, Tag, Button, Skeleton, Collapse, Popover, Alert } from '../../components/ui/shadcn-compat';
import type { TableColumnsType } from '../../components/ui/shadcn-compat';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, useNavigate, useOutletContext } from 'react-router-dom';
import { useKubernetesStore } from '../../stores/kubernetesStore';
import { k8sApi } from '../../api/kubernetes';
import { ArrowLeftOutlined, FileTextOutlined } from '../../components/ui/icons';
import DeleteConfirmModal from '../../components/kubernetes/DeleteConfirmModal';
import { notify as message } from '../../lib/notify';
import { Card, Descriptions, InputNumber, Tabs } from '../../components/ui/shadcn-compat';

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

export default function DeploymentDetailPage() {
  const { namespace: urlNamespace = '', deployment = '' } = useParams<{ namespace: string; deployment: string }>();
  const { selectedNamespace } = useOutletContext<{ selectedNamespace: string }>() || {};
  const namespace = selectedNamespace || urlNamespace;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const selectedClusterId = useKubernetesStore((s) => s.selectedClusterId);

  const [scalePopoverOpen, setScalePopoverOpen] = useState(false);
  const [restartPopoverOpen, setRestartPopoverOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [scaleReplicas, setScaleReplicas] = useState<number>(0);

  const {
    data: deploymentDetail,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['deployment', selectedClusterId, namespace, deployment],
    queryFn: () => k8sApi.getDeployment(selectedClusterId!, namespace, deployment),
    enabled: !!selectedClusterId && !!namespace && !!deployment,
  });

  const scaleMutation = useMutation({
    mutationFn: async (replicas: number) => {
      // Get latest resourceVersion from fresh query
      const fresh = await queryClient.fetchQuery({
        queryKey: ['deployment', selectedClusterId, namespace, deployment],
        queryFn: () => k8sApi.getDeployment(selectedClusterId!, namespace, deployment!),
      });
      const newResourceVersion = fresh?.deployment?.metadata?.resourceVersion;
      return k8sApi.updateDeployment(selectedClusterId!, namespace, deployment!, {
        replicas,
        mode: 'scale',
        resourceVersion: newResourceVersion,
      });
    },
    onSuccess: () => {
      message.success('扩缩容成功');
      setScalePopoverOpen(false);
      queryClient.invalidateQueries({ queryKey: ['deployment', selectedClusterId, namespace, deployment] });
    },
    onError: (err: any) => {
      if (err?.response?.status === 409) {
        message.error('资源已被其他操作修改，请点击刷新获取最新数据后再试');
      } else {
        message.error(err?.response?.data?.message || '操作失败，请重试');
      }
    },
    retry: false,
  });

  const restartMutation = useMutation({
    mutationFn: async (mode: 'restart-fast' | 'restart-rolling') => {
      // Get latest resourceVersion from fresh query
      const fresh = await queryClient.fetchQuery({
        queryKey: ['deployment', selectedClusterId, namespace, deployment],
        queryFn: () => k8sApi.getDeployment(selectedClusterId!, namespace, deployment!),
      });
      const newResourceVersion = fresh?.deployment?.metadata?.resourceVersion;
      return k8sApi.updateDeployment(selectedClusterId!, namespace, deployment!, {
        mode,
        resourceVersion: newResourceVersion,
      });
    },
    onSuccess: () => {
      message.success('重启命令已发送');
      setRestartPopoverOpen(false);
      queryClient.invalidateQueries({ queryKey: ['deployment', selectedClusterId, namespace, deployment] });
    },
    onError: (err: any) => {
      if (err?.response?.status === 409) {
        message.error('资源已被其他操作修改，请点击刷新获取最新数据后再试');
      } else {
        message.error(err?.response?.data?.message || '操作失败，请重试');
      }
    },
    retry: false,
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      // Get latest resourceVersion to ensure we're working with fresh state
      await queryClient.fetchQuery({
        queryKey: ['deployment', selectedClusterId, namespace, deployment],
        queryFn: () => k8sApi.getDeployment(selectedClusterId!, namespace, deployment!),
      });
      return k8sApi.deleteDeployment(selectedClusterId!, namespace, deployment!);
    },
    onSuccess: () => {
      message.success('删除成功');
      setDeleteModalOpen(false);
      navigate(-1);
    },
    onError: (err: any) => {
      if (err?.response?.status === 409) {
        message.error('资源已被其他操作修改，请点击刷新获取最新数据后再试');
      } else {
        message.error(err?.response?.data?.message || '删除失败，请重试');
      }
    },
    retry: false,
  });

  // Query to count affected pods for delete confirmation
  const { data: affectedPodCount = 0 } = useQuery({
    queryKey: ['deployment-pods-count', selectedClusterId, namespace, deployment],
    queryFn: () => k8sApi.countDeploymentPods(selectedClusterId!, namespace, deployment!),
    enabled: !!selectedClusterId && !!namespace && !!deployment && deleteModalOpen,
  });

  const handleCopyYaml = async () => {
    if (!deploymentDetail?.deployment) return;
    try {
      const yaml = JSON.stringify(deploymentDetail.deployment, null, 2);
      await navigator.clipboard.writeText(yaml);
      message.success('YAML 已复制');
    } catch {
      message.error('复制失败');
    }
  };

  const handleScale = () => {
    if (scaleReplicas < 0 || scaleReplicas > 1000) {
      message.error('副本数需在 0-1000 范围内');
      return;
    }
    scaleMutation.mutate(scaleReplicas);
  };

  const handleRestart = (mode: 'restart-fast' | 'restart-rolling') => {
    restartMutation.mutate(mode);
  };

  const handleDelete = () => {
    deleteMutation.mutate();
  };

  const dep = deploymentDetail?.deployment;
  const spec = dep?.spec || {};
  const status = dep?.status || {};

  // Replica counts
  const replicaInfo = {
    desired: spec.replicas || 0,
    available: status.availableReplicas || 0,
    updated: status.updatedReplicas || 0,
    unavailable: status.unavailableReplicas || 0,
  };

  // Initialize scale replicas when deployment detail loads
  if (scaleReplicas === 0 && spec.replicas !== undefined && spec.replicas > 0) {
    setScaleReplicas(spec.replicas);
  }

  // Pod template containers
  const podTemplateContainers = spec.template?.spec?.containers || [];

  // Labels
  const labels = dep?.metadata?.labels || {};
  const templateLabels = spec.template?.metadata?.labels || {};

  // Annotations
  const annotations = dep?.metadata?.annotations || {};

  // Strategy
  const strategy = spec.strategy?.type || 'RollingUpdate';
  const rollingUpdate = spec.strategy?.rollingUpdate || {};

  // Events from deployment (if available)
  const events = dep?.events || [];

  // Events table columns
  const eventColumns: TableColumnsType<any> = [
    {
      title: '时间',
      dataIndex: 'lastTimestamp',
      key: 'lastTimestamp',
      width: 180,
      render: (ts: string) => ts || '-',
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      width: 100,
      render: (type: string) => (
        <Tag color={type === 'Warning' ? 'gold' : 'default'}>{type}</Tag>
      ),
    },
    {
      title: '原因',
      dataIndex: 'reason',
      key: 'reason',
      width: 120,
    },
    {
      title: '消息',
      dataIndex: 'message',
      key: 'message',
      ellipsis: true,
    },
  ];

  // Pod template table columns
  const podTemplateColumns: TableColumnsType<any> = [
    {
      title: '容器名称',
      dataIndex: 'name',
      key: 'name',
      width: 150,
    },
    {
      title: '镜像',
      dataIndex: 'image',
      key: 'image',
      width: 250,
      ellipsis: true,
    },
    {
      title: '资源请求',
      key: 'resources',
      width: 200,
      render: (_: any, record: any) => {
        const requests = record.resources?.requests || {};
        return (
          <div className="text-sm">
            {requests.cpu && <div>CPU: {requests.cpu}</div>}
            {requests.memory && <div>Memory: {requests.memory}</div>}
          </div>
        );
      },
    },
    {
      title: '端口',
      key: 'ports',
      width: 150,
      render: (_: any, record: any) => {
        const ports = record.ports || [];
        return ports.length > 0
          ? ports.map((p: any) => `${p.containerPort}/${p.protocol}`).join(', ')
          : '-';
      },
    },
  ];

  // Scale popover content
  const scalePopoverContent = (
    <div className="space-y-4 w-48">
      <div>
        <label className="text-sm text-gray-600 mb-2 block">目标副本数</label>
        <InputNumber
          min={0}
          max={1000}
          value={scaleReplicas}
          onChange={(v) => setScaleReplicas(v || 0)}
          className="w-full"
        />
      </div>
      <Button
        type="primary"
        size="small"
        block
        onClick={handleScale}
        loading={scaleMutation.isPending}
      >
        确认扩缩容
      </Button>
    </div>
  );

  // Restart popover content
  const restartPopoverContent = (
    <div className="space-y-2 w-64">
      <Button
        type="primary"
        size="small"
        block
        onClick={() => handleRestart('restart-fast')}
        loading={restartMutation.isPending}
      >
        快速重启
      </Button>
      <div className="text-xs text-gray-500">删除全部 Pod，K8s 自动重建</div>
      <Button
        size="small"
        block
        onClick={() => handleRestart('restart-rolling')}
        loading={restartMutation.isPending}
        className="mt-2"
      >
        滚动重启
      </Button>
      <div className="text-xs text-gray-500">K8s 原生滚动式重启，更安全</div>
    </div>
  );

  const tabItems = [
    {
      key: 'overview',
      label: '概览',
      children: (
        <div className="space-y-6">
          {/* Replica Summary Cards */}
          <div className="grid grid-cols-4 gap-4">
            <Card size="small">
              <Skeleton loading={isLoading} active>
                <Descriptions.Item label="期望副本">
                  {replicaInfo.desired}
                </Descriptions.Item>
              </Skeleton>
            </Card>
            <Card size="small">
              <Skeleton loading={isLoading} active>
                <Descriptions.Item label="可用副本">
                  <Tag color="green">{replicaInfo.available}</Tag>
                </Descriptions.Item>
              </Skeleton>
            </Card>
            <Card size="small">
              <Skeleton loading={isLoading} active>
                <Descriptions.Item label="已更新副本">
                  <Tag color="blue">{replicaInfo.updated}</Tag>
                </Descriptions.Item>
              </Skeleton>
            </Card>
            <Card size="small">
              <Skeleton loading={isLoading} active>
                <Descriptions.Item label="不可用副本">
                  <Tag color={replicaInfo.unavailable > 0 ? 'red' : 'default'}>
                    {replicaInfo.unavailable}
                  </Tag>
                </Descriptions.Item>
              </Skeleton>
            </Card>
          </div>

          {/* Strategy */}
          <Card title="副本数策略" size="small">
            <Skeleton loading={isLoading} active>
              <Descriptions column={2}>
                <Descriptions.Item label="更新策略">{strategy}</Descriptions.Item>
                {strategy === 'RollingUpdate' && (
                  <>
                    <Descriptions.Item label="最大新增">
                      {rollingUpdate.maxSurge || '25%'}
                    </Descriptions.Item>
                    <Descriptions.Item label="最大不可用">
                      {rollingUpdate.maxUnavailable || '25%'}
                    </Descriptions.Item>
                  </>
                )}
              </Descriptions>
            </Skeleton>
          </Card>

          {/* Labels */}
          <Card title="标签" size="small">
            <Skeleton loading={isLoading} active>
              <div className="flex flex-wrap gap-2">
                {Object.entries(labels).map(([key, value]) => (
                  <Tag key={key} color="blue">{`${key}: ${value}`}</Tag>
                ))}
                {Object.keys(labels).length === 0 && (
                  <span className="text-gray-400">暂无标签</span>
                )}
              </div>
            </Skeleton>
          </Card>

          {/* Annotations */}
          <Card title="注解" size="small">
            <Skeleton loading={isLoading} active>
              <Collapse
                items={[{
                  key: 'annotations',
                  label: '查看注解',
                  children: (
                    <div className="space-y-1">
                      {Object.entries(annotations).map(([key, value]) => (
                        <div key={key} className="text-sm">
                          <span className="text-gray-500">{key}: </span>
                          <span className="text-gray-700">{value as string}</span>
                        </div>
                      ))}
                      {Object.keys(annotations).length === 0 && (
                        <span className="text-gray-400">暂无注解</span>
                      )}
                    </div>
                  ),
                }]}
              />
            </Skeleton>
          </Card>

          {/* Pod Template */}
          <Card title="Pod 模板" size="small">
            <Skeleton loading={isLoading} active>
              <Descriptions column={2} size="small" className="mb-4">
                <Descriptions.Item label="命名空间">{namespace}</Descriptions.Item>
                <Descriptions.Item label="Pod 标签">
                  <div className="flex flex-wrap gap-1">
                    {Object.entries(templateLabels).map(([key, value]) => (
                      <Tag key={key} color="geekblue">{`${key}: ${value}`}</Tag>
                    ))}
                  </div>
                </Descriptions.Item>
              </Descriptions>
              <Table
                columns={podTemplateColumns}
                dataSource={podTemplateContainers}
                rowKey="name"
                pagination={false}
                size="small"
              />
            </Skeleton>
          </Card>
        </div>
      ),
    },
    {
      key: 'events',
      label: '事件',
      children: (
        <Card size="small">
          <Skeleton loading={isLoading} active>
            {events.length > 0 ? (
              <Table
                columns={eventColumns}
                dataSource={events}
                rowKey={(_, i) => i?.toString() || ''}
                pagination={false}
                size="small"
              />
            ) : (
              <div className="text-center text-gray-400 py-8">暂无事件</div>
            )}
          </Skeleton>
        </Card>
      ),
    },
    {
      key: 'yaml',
      label: 'YAML',
      children: (
        <Card
          size="small"
          title={
            <div className="flex justify-between items-center">
              <span>YAML</span>
              <Button
                icon={<FileTextOutlined />}
                onClick={handleCopyYaml}
                size="small"
              >
                复制
              </Button>
            </div>
          }
        >
          <Skeleton loading={isLoading} active>
            <pre className="font-mono text-sm bg-gray-50 p-4 rounded overflow-auto max-h-96">
              {dep ? JSON.stringify(dep, null, 2) : ''}
            </pre>
          </Skeleton>
        </Card>
      ),
    },
  ];

  return (
    <div className="p-6">
      {/* Page Header */}
      <div className="flex items-center gap-4 mb-6">
        <Button
          icon={<ArrowLeftOutlined />}
          onClick={() => navigate(-1)}
        >
          返回
        </Button>
        <h1 className="text-2xl font-semibold">Deployment 详情</h1>
        {dep && (
          <Tag color={DEPLOYMENT_STATUS_COLORS[status?.conditions?.[0]?.type || 'Unknown'] || 'default'}>
            {DEPLOYMENT_STATUS_TEXT[status?.conditions?.[0]?.type || 'Unknown'] || '未知'}
          </Tag>
        )}

        {/* Action Buttons */}
        <div className="flex items-center gap-2 ml-auto">
          <Popover
            content={scalePopoverContent}
            title="扩缩容"
            open={scalePopoverOpen}
            onOpenChange={setScalePopoverOpen}
            trigger="click"
          >
            <Button>扩缩容</Button>
          </Popover>
          <Popover
            content={restartPopoverContent}
            title="重启 Deployment"
            open={restartPopoverOpen}
            onOpenChange={setRestartPopoverOpen}
            trigger="click"
          >
            <Button>重启</Button>
          </Popover>
          <Button danger onClick={() => setDeleteModalOpen(true)}>
            删除
          </Button>
        </div>
      </div>

      {/* 409 Conflict Banner */}
      {(scaleMutation.isError || restartMutation.isError || deleteMutation.isError) && (
        <Alert
          type="warning"
          className="mb-4"
          message="资源已被其他操作修改，请刷新后重试"
          showIcon
          action={
            <Button size="small" onClick={() => refetch()}>
              刷新
            </Button>
          }
        />
      )}

      {/* Tabs */}
      <Tabs items={tabItems} />

      {/* Delete Confirmation Modal */}
      <DeleteConfirmModal
        open={deleteModalOpen}
        onCancel={() => setDeleteModalOpen(false)}
        onConfirm={handleDelete}
        resourceType="Deployment"
        resourceName={deployment || ''}
        affectedCount={affectedPodCount}
        isDeleting={deleteMutation.isPending}
      />
    </div>
  );
}
