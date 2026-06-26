import { useState } from 'react';
import { Table, Tag, Button, Skeleton, Collapse, Alert } from '../../components/ui/shadcn-compat';
import type { TableColumnsType } from '../../components/ui/shadcn-compat';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, useNavigate, useOutletContext } from 'react-router-dom';
import { useKubernetesStore } from '../../stores/kubernetesStore';
import { k8sApi } from '../../api/kubernetes';
import LogViewer from '../../components/kubernetes/LogViewer';
import DeleteConfirmModal from '../../components/kubernetes/DeleteConfirmModal';
import { ArrowLeftOutlined, FileTextOutlined } from '../../components/ui/icons';
import { notify as message } from '../../lib/notify';
import { Card, Descriptions, Tabs } from '../../components/ui/shadcn-compat';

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

export default function PodDetailPage() {
  const { namespace: urlNamespace = '', pod = '' } = useParams<{ namespace: string; pod: string }>();
  const { selectedNamespace } = useOutletContext<{ selectedNamespace: string }>() || {};
  const namespace = selectedNamespace || urlNamespace;
  const navigate = useNavigate();
  const selectedClusterId = useKubernetesStore((s) => s.selectedClusterId);
  const [logViewerOpen, setLogViewerOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [showConflictBanner, setShowConflictBanner] = useState(false);
  const queryClient = useQueryClient();

  const {
    data: podDetail,
    isLoading,
  } = useQuery({
    queryKey: ['pod', selectedClusterId, namespace, pod],
    queryFn: () => k8sApi.getPod(selectedClusterId!, namespace, pod),
    enabled: !!selectedClusterId && !!namespace && !!pod,
  });

  const deleteMutation = useMutation({
    mutationFn: () => k8sApi.deletePod(selectedClusterId!, namespace, pod!),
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

  const handleCopyYaml = async () => {
    if (!podDetail?.pod) return;
    try {
      const yaml = JSON.stringify(podDetail.pod, null, 2);
      await navigator.clipboard.writeText(yaml);
      message.success('YAML 已复制');
    } catch {
      message.error('复制失败');
    }
  };

  // Container table columns
  const containerColumns: TableColumnsType<any> = [
    {
      title: '名称',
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
      title: '状态',
      dataIndex: 'state',
      key: 'state',
      width: 100,
      render: (state: any) => {
        const stateKey = Object.keys(state || {})[0] || 'Unknown';
        return (
          <Tag color={POD_STATUS_COLORS[stateKey] || 'default'}>
            {POD_STATUS_TEXT[stateKey] || stateKey}
          </Tag>
        );
      },
    },
    {
      title: '资源限制',
      key: 'resources',
      width: 200,
      render: (_: any, record: any) => {
        const limits = record.resources?.limits || {};
        const requests = record.resources?.requests || {};
        return (
          <div className="text-sm">
            {limits.cpu && <div>CPU Limit: {limits.cpu}</div>}
            {limits.memory && <div>Memory Limit: {limits.memory}</div>}
            {requests.cpu && <div>CPU Request: {requests.cpu}</div>}
            {requests.memory && <div>Memory Request: {requests.memory}</div>}
          </div>
        );
      },
    },
  ];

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

  const containers = podDetail?.pod?.spec?.containers || [];
  const events = podDetail?.events || [];
  const podInfo = podDetail?.pod;

  const tabItems = [
    {
      key: 'overview',
      label: '概览',
      children: (
        <div className="space-y-6">
          {/* Summary Cards */}
          <div className="grid grid-cols-4 gap-4">
            <Card size="small">
              <Skeleton loading={isLoading} active>
                <Descriptions.Item label="状态">
                  <Tag color={POD_STATUS_COLORS[podInfo?.status?.phase || ''] || 'default'}>
                    {POD_STATUS_TEXT[podInfo?.status?.phase || ''] || podInfo?.status?.phase || '未知'}
                  </Tag>
                </Descriptions.Item>
              </Skeleton>
            </Card>
            <Card size="small">
              <Skeleton loading={isLoading} active>
                <Descriptions.Item label="Node">
                  {podInfo?.spec?.nodeName || '-'}
                </Descriptions.Item>
              </Skeleton>
            </Card>
            <Card size="small">
              <Skeleton loading={isLoading} active>
                <Descriptions.Item label="IP">
                  {podInfo?.status?.podIP || '-'}
                </Descriptions.Item>
              </Skeleton>
            </Card>
            <Card size="small">
              <Skeleton loading={isLoading} active>
                <Descriptions.Item label="Age">
                  {podInfo?.metadata?.creationTimestamp || '-'}
                </Descriptions.Item>
              </Skeleton>
            </Card>
          </div>

          {/* Containers Table */}
          <Card title="容器" size="small">
            <Skeleton loading={isLoading} active>
              <Table
                columns={containerColumns}
                dataSource={containers}
                rowKey="name"
                pagination={false}
                size="small"
              />
            </Skeleton>
          </Card>

          {/* Labels */}
          <Card title="标签" size="small">
            <Skeleton loading={isLoading} active>
              <div className="flex flex-wrap gap-2">
                {Object.entries(podInfo?.metadata?.labels || {}).map(([key, value]) => (
                  <Tag key={key} color="blue">{`${key}: ${value}`}</Tag>
                ))}
                {Object.keys(podInfo?.metadata?.labels || {}).length === 0 && (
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
                      {Object.entries(podInfo?.metadata?.annotations || {}).map(([key, value]) => (
                        <div key={key} className="text-sm">
                          <span className="text-gray-500">{key}: </span>
                          <span className="text-gray-700">{value as string}</span>
                        </div>
                      ))}
                      {Object.keys(podInfo?.metadata?.annotations || {}).length === 0 && (
                        <span className="text-gray-400">暂无注解</span>
                      )}
                    </div>
                  ),
                }]}
              />
            </Skeleton>
          </Card>

          {/* View Logs Button */}
          <div className="flex justify-end">
            <Button
              type="primary"
              onClick={() => setLogViewerOpen(true)}
            >
              查看日志
            </Button>
          </div>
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
              {podInfo ? JSON.stringify(podInfo, null, 2) : ''}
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
        <h1 className="text-2xl font-semibold">Pod 详情</h1>
        {podInfo && (
          <Tag color={POD_STATUS_COLORS[podInfo?.status?.phase || ''] || 'default'}>
            {POD_STATUS_TEXT[podInfo?.status?.phase || ''] || podInfo?.status?.phase}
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
              queryClient.invalidateQueries({ queryKey: ['pod', selectedClusterId, namespace, pod] });
            }}>
              刷新
            </Button>
          }
        />
      )}

      {/* Tabs */}
      <Tabs items={tabItems} />

      {/* Log Viewer Modal */}
      <LogViewer
        open={logViewerOpen}
        onClose={() => setLogViewerOpen(false)}
        clusterId={selectedClusterId!}
        namespace={namespace}
        pod={pod}
        containers={containers.map((c: any) => c.name)}
      />

      {/* Delete Confirm Modal */}
      <DeleteConfirmModal
        open={deleteModalOpen}
        onCancel={() => setDeleteModalOpen(false)}
        onConfirm={() => deleteMutation.mutate()}
        resourceType="Pod"
        resourceName={pod || ''}
        affectedCount={1}
        isDeleting={deleteMutation.isPending}
      />
    </div>
  );
}
