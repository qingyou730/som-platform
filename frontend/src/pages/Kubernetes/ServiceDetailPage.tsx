import { useState } from 'react';
import { Table, Tag, Button, Skeleton, Collapse, Alert } from '../../components/ui/shadcn-compat';
import type { TableColumnsType } from '../../components/ui/shadcn-compat';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, useNavigate, useOutletContext } from 'react-router-dom';
import { useKubernetesStore } from '../../stores/kubernetesStore';
import { k8sApi, type PodResponse } from '../../api/kubernetes';
import DeleteConfirmModal from '../../components/kubernetes/DeleteConfirmModal';
import { ArrowLeftOutlined, FileTextOutlined } from '../../components/ui/icons';
import { notify as message } from '../../lib/notify';
import { Card, Descriptions, Tabs } from '../../components/ui/shadcn-compat';

const SERVICE_TYPE_COLORS: Record<string, string> = {
  ClusterIP: 'blue',
  NodePort: 'green',
  LoadBalancer: 'purple',
};

const SERVICE_TYPE_TEXT: Record<string, string> = {
  ClusterIP: 'ClusterIP',
  NodePort: 'NodePort',
  LoadBalancer: 'LoadBalancer',
};

export default function ServiceDetailPage() {
  const { namespace: urlNamespace = '', service = '' } = useParams<{ namespace: string; service: string }>();
  const { selectedNamespace } = useOutletContext<{ selectedNamespace: string }>() || {};
  const namespace = selectedNamespace || urlNamespace;
  const navigate = useNavigate();
  const selectedClusterId = useKubernetesStore((s) => s.selectedClusterId);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [showConflictBanner, setShowConflictBanner] = useState(false);
  const queryClient = useQueryClient();

  // Fetch service detail
  const {
    data: serviceDetail,
    isLoading,
  } = useQuery({
    queryKey: ['service', selectedClusterId, namespace, service],
    queryFn: () => k8sApi.getService(selectedClusterId!, namespace, service),
    enabled: !!selectedClusterId && !!namespace && !!service,
  });

  const deleteMutation = useMutation({
    mutationFn: () => k8sApi.deleteService(selectedClusterId!, namespace, service!),
    onSuccess: () => {
      message.success('删除成功');
      navigate(-1);
    },
    onError: (err: any) => {
      const errorCode = err?.response?.data?.code;
      if (errorCode === 'ERR_K8S_CONFLICT' || err?.message?.includes('409')) {
        setShowConflictBanner(true);
      } else {
        message.error(err?.response?.data?.message || '操作失败');
      }
    },
  });

  // Fetch related pods using label selector
  const svc = serviceDetail?.service;
  const labelSelector = svc?.spec?.selector
    ? Object.entries(svc.spec.selector).map(([k, v]) => `${k}=${v}`).join(',')
    : undefined;

  const {
    data: podsData,
    isLoading: podsLoading,
  } = useQuery({
    queryKey: ['service-pods', selectedClusterId, namespace, labelSelector],
    queryFn: () => k8sApi.listPods(selectedClusterId!, namespace, { labelSelector }),
    enabled: !!selectedClusterId && !!namespace && !!labelSelector,
  });

  const handleCopyYaml = async () => {
    if (!svc) return;
    try {
      const yaml = JSON.stringify(svc, null, 2);
      await navigator.clipboard.writeText(yaml);
      message.success('YAML 已复制');
    } catch {
      message.error('复制失败');
    }
  };

  const handlePodRowClick = (podName: string) => {
    navigate(`/kubernetes/workloads/namespaces/${namespace}/pods/${podName}`);
  };

  // Ports table columns
  const portColumns: TableColumnsType<any> = [
    {
      title: '端口名称',
      dataIndex: 'name',
      key: 'name',
      width: 150,
      render: (name: string) => name || '-',
    },
    {
      title: '端口',
      dataIndex: 'port',
      key: 'port',
      width: 100,
    },
    {
      title: '目标端口',
      dataIndex: 'targetPort',
      key: 'targetPort',
      width: 120,
      render: (tp: string) => tp || '-',
    },
    {
      title: '协议',
      dataIndex: 'protocol',
      key: 'protocol',
      width: 100,
      render: (protocol: string) => protocol || 'TCP',
    },
  ];

  // Related pods table columns
  const podColumns: TableColumnsType<PodResponse> = [
    {
      title: 'Pod 名称',
      dataIndex: 'name',
      key: 'name',
      render: (name: string) => (
        <a onClick={() => handlePodRowClick(name)}>{name}</a>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (status: string) => (
        <Tag color={
          status === 'Running' ? 'green' :
          status === 'Pending' ? 'gold' :
          status === 'Failed' ? 'red' :
          status === 'Succeeded' ? 'blue' : 'default'
        }>
          {status}
        </Tag>
      ),
    },
    {
      title: '重启次数',
      dataIndex: 'restartCount',
      key: 'restartCount',
      width: 100,
      render: (count: number) => count,
    },
    {
      title: 'Age',
      dataIndex: 'age',
      key: 'age',
      width: 120,
    },
  ];

  // Labels
  const labels = svc?.metadata?.labels || {};
  // Selector
  const selector = svc?.spec?.selector || {};
  // Ports
  const ports = svc?.spec?.ports || [];
  // Annotations
  const annotations = svc?.metadata?.annotations || {};
  // Events
  const events = svc?.events || [];
  // ClusterIP
  const clusterIP = svc?.spec?.clusterIP || '-';
  // Type
  const serviceType = svc?.spec?.type || 'ClusterIP';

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

  const tabItems = [
    {
      key: 'overview',
      label: '概览',
      children: (
        <div className="space-y-6">
          {/* Service Basic Info */}
          <Card title="Service 基本信息" size="small">
            <Skeleton loading={isLoading} active>
              <Descriptions column={2}>
                <Descriptions.Item label="名称">{svc?.metadata?.name || service}</Descriptions.Item>
                <Descriptions.Item label="命名空间">{namespace}</Descriptions.Item>
                <Descriptions.Item label="类型">
                  <Tag color={SERVICE_TYPE_COLORS[serviceType] || 'default'}>
                    {SERVICE_TYPE_TEXT[serviceType] || serviceType}
                  </Tag>
                </Descriptions.Item>
                <Descriptions.Item label="ClusterIP">{clusterIP}</Descriptions.Item>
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

          {/* Selector */}
          <Card title="选择器" size="small">
            <Skeleton loading={isLoading} active>
              {Object.keys(selector).length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {Object.entries(selector).map(([key, value]) => (
                    <Tag key={key} color="geekblue">{`${key}: ${value}`}</Tag>
                  ))}
                </div>
              ) : (
                <span className="text-gray-400">无选择器</span>
              )}
            </Skeleton>
          </Card>

          {/* Port Mappings */}
          <Card title="端口映射" size="small">
            <Skeleton loading={isLoading} active>
              <Table
                columns={portColumns}
                dataSource={ports}
                rowKey={(_, i) => i?.toString() || ''}
                pagination={false}
                size="small"
              />
              {ports.length === 0 && (
                <div className="text-center text-gray-400 py-4">暂无端口映射</div>
              )}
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

          {/* Related Pods */}
          <Card title="关联 Pod 列表" size="small">
            <Skeleton loading={isLoading || podsLoading} active>
              <Table
                columns={podColumns}
                dataSource={podsData?.items || []}
                rowKey="name"
                pagination={false}
                size="small"
                onRow={(record) => ({
                  onClick: () => handlePodRowClick(record?.name),
                  style: { cursor: 'pointer' },
                })}
              />
              {(!podsData?.items || podsData.items.length === 0) && (
                <div className="text-center text-gray-400 py-4">
                  {labelSelector ? '未找到匹配的 Pod' : '无选择器，无法显示关联 Pod'}
                </div>
              )}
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
              {svc ? JSON.stringify(svc, null, 2) : ''}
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
        <h1 className="text-2xl font-semibold">Service 详情</h1>
        {svc && (
          <Tag color={SERVICE_TYPE_COLORS[serviceType] || 'default'}>
            {SERVICE_TYPE_TEXT[serviceType] || serviceType}
          </Tag>
        )}
        {/* Delete button */}
        <div className="ml-auto">
          <Button danger onClick={() => setDeleteModalOpen(true)}>删除</Button>
        </div>
      </div>

      {/* 409 Conflict Banner */}
      {showConflictBanner && (
        <Alert
          type="warning"
          message="资源已被其他操作修改"
          description="请刷新页面后重试操作"
          showIcon
          className="mb-4"
          action={
            <Button size="small" onClick={() => {
              setShowConflictBanner(false);
              queryClient.invalidateQueries({ queryKey: ['service', selectedClusterId, namespace, service] });
            }}>
              刷新
            </Button>
          }
        />
      )}

      {/* Tabs */}
      <Tabs items={tabItems} />

      {/* Delete Confirm Modal */}
      <DeleteConfirmModal
        open={deleteModalOpen}
        onCancel={() => setDeleteModalOpen(false)}
        onConfirm={() => deleteMutation.mutate()}
        resourceType="Service"
        resourceName={service || ''}
        affectedCount={0}
        isDeleting={deleteMutation.isPending}
      />
    </div>
  );
}
