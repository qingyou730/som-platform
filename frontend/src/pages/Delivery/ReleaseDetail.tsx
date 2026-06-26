import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Descriptions,
  Empty,
  Popconfirm,
  Space,
  Table,
  Tag,
  Timeline,
  Typography,
  message,
} from 'antd';
import type { TableColumnsType } from 'antd';
import { ArrowLeftOutlined, ReloadOutlined } from '@ant-design/icons';
import { deliveryApi } from '../../api/delivery';
import type {
  DeliveryApproval,
  DeliveryOperation,
  DeliveryOperationAction,
  DeliveryReleaseChange,
  DeliveryRuntimeApproval,
} from '../../types/delivery';

const { Paragraph, Text } = Typography;

const statusColor: Record<string, string> = {
  draft: 'blue',
  pending_approval: 'gold',
  rejected: 'red',
  approved: 'green',
  mr_created: 'cyan',
  conflict: 'orange',
  merged: 'purple',
  sync_pending: 'gold',
  syncing: 'processing',
  rollout_running: 'processing',
  waiting_promote: 'gold',
  succeeded: 'green',
  failed: 'red',
  aborted: 'volcano',
  rolled_back: 'default',
  pending: 'gold',
  running: 'processing',
};

export default function DeliveryReleaseDetailPage() {
  const params = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const releaseId = Number(params.id);

  const releaseQuery = useQuery({
    queryKey: ['delivery', 'release', releaseId],
    queryFn: () => deliveryApi.getRelease(releaseId),
    enabled: Number.isFinite(releaseId) && releaseId > 0,
  });

  const release = releaseQuery.data?.release;
  const appId = release?.appId;
  const canQueryArgoStatus =
    !!release &&
    !!appId &&
    ['syncing', 'rollout_running', 'waiting_promote', 'succeeded', 'failed', 'aborted', 'rolled_back'].includes(release.status);

  const approvalsQuery = useQuery({
    queryKey: ['delivery', 'approvals', releaseId],
    queryFn: () => deliveryApi.listApprovals(releaseId),
    enabled: !!release,
  });

  const runtimeApprovalsQuery = useQuery({
    queryKey: ['delivery', 'runtime-approvals', releaseId],
    queryFn: () => deliveryApi.listRuntimeApprovals(releaseId),
    enabled: !!release,
  });

  const operationsQuery = useQuery({
    queryKey: ['delivery', 'operations', 'release', releaseId],
    queryFn: () => deliveryApi.listOperations({ releaseId }),
    enabled: !!release,
  });

  const argoStatusQuery = useQuery({
    queryKey: ['delivery', 'apps', appId, 'argocd-status'],
    queryFn: () => deliveryApi.getAppArgoCDStatus(appId as number),
    enabled: canQueryArgoStatus,
    retry: false,
  });

  const invalidateRelease = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['delivery', 'release', releaseId] }),
      queryClient.invalidateQueries({ queryKey: ['delivery', 'approvals', releaseId] }),
      queryClient.invalidateQueries({ queryKey: ['delivery', 'runtime-approvals', releaseId] }),
      queryClient.invalidateQueries({ queryKey: ['delivery', 'operations', 'release', releaseId] }),
      queryClient.invalidateQueries({ queryKey: ['delivery', 'apps', appId, 'argocd-status'] }),
      queryClient.invalidateQueries({ queryKey: ['delivery', 'releases'] }),
    ]);
  };

  const submitMutation = useMutation({
    mutationFn: () => deliveryApi.submitRelease(releaseId),
    onSuccess: invalidateRelease,
  });
  const approveMutation = useMutation({
    mutationFn: () => deliveryApi.approveRelease(releaseId),
    onSuccess: invalidateRelease,
  });
  const rejectMutation = useMutation({
    mutationFn: () => deliveryApi.rejectRelease(releaseId),
    onSuccess: invalidateRelease,
  });
  const deleteMutation = useMutation({
    mutationFn: () => deliveryApi.deleteRelease(releaseId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['delivery'] });
      navigate('/delivery/releases');
    },
  });
  const mrMutation = useMutation({
    mutationFn: () =>
      deliveryApi.createReleaseMergeRequest(releaseId, {
        targetBranch: release?.targetBranch,
        title: release?.title,
      }),
    onSuccess: invalidateRelease,
  });
  const refreshMRMutation = useMutation({
    mutationFn: () => deliveryApi.refreshReleaseMergeRequestStatus(releaseId),
    onSuccess: invalidateRelease,
  });
  const refreshRuntimeMutation = useMutation({
    mutationFn: () => deliveryApi.refreshReleaseRuntimeStatus(releaseId),
    onSuccess: invalidateRelease,
  });
  const syncMutation = useMutation({
    mutationFn: () => deliveryApi.syncApp(appId as number, { releaseId }),
    onSuccess: invalidateRelease,
  });
  const rolloutMutation = useMutation({
    mutationFn: (action: DeliveryOperationAction) =>
      deliveryApi.runRolloutAction(appId as number, action as 'promote' | 'promote_full' | 'abort' | 'retry' | 'restart'),
    onSuccess: invalidateRelease,
  });
  const approveRuntimeActionMutation = useMutation({
    mutationFn: (action: 'promote' | 'promote_full' | 'abort') => deliveryApi.approveRuntimeAction(releaseId, action),
    onSuccess: invalidateRelease,
  });
  const rejectRuntimeActionMutation = useMutation({
    mutationFn: (stage: 'promote' | 'promote_full' | 'abort') => deliveryApi.rejectRuntimeAction(releaseId, stage),
    onSuccess: invalidateRelease,
  });

  const changesColumns: TableColumnsType<DeliveryReleaseChange> = useMemo(
    () => [
      { title: '文件', dataIndex: 'filePath', key: 'filePath', width: 280, ellipsis: true },
      {
        title: 'Diff',
        dataIndex: 'diff',
        key: 'diff',
        render: (value: string, record) => (
          <pre className="m-0 whitespace-pre-wrap break-words text-xs leading-5">
            {value || record.afterYaml || '暂无变更内容'}
          </pre>
        ),
      },
    ],
    []
  );

  const approvalColumns: TableColumnsType<DeliveryApproval> = [
    { title: '审批人', dataIndex: 'approverId', key: 'approverId', width: 120 },
    {
      title: '结果',
      dataIndex: 'decision',
      key: 'decision',
      width: 120,
      render: (value: string) => <Tag color={statusColor[value] || 'default'}>{value}</Tag>,
    },
    { title: '意见', dataIndex: 'comment', key: 'comment', render: (value: string) => value || '-' },
    { title: '时间', dataIndex: 'decidedAt', key: 'decidedAt', width: 190, render: formatTime },
  ];

  const runtimeApprovalColumns: TableColumnsType<DeliveryRuntimeApproval> = [
    { title: '阶段', dataIndex: 'stage', key: 'stage', width: 140, render: runtimeStageText },
    { title: '审批人', dataIndex: 'approverId', key: 'approverId', width: 120 },
    {
      title: '结果',
      dataIndex: 'decision',
      key: 'decision',
      width: 120,
      render: (value: string) => <Tag color={statusColor[value] || 'default'}>{approvalDecisionText(value)}</Tag>,
    },
    { title: '意见', dataIndex: 'comment', key: 'comment', render: (value: string) => value || '-' },
    { title: '时间', dataIndex: 'decidedAt', key: 'decidedAt', width: 190, render: formatTime },
  ];

  const operationColumns: TableColumnsType<DeliveryOperation> = [
    { title: '动作', dataIndex: 'action', key: 'action', width: 130 },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 110,
      render: (value: string) => <Tag color={statusColor[value] || 'default'}>{value}</Tag>,
    },
    { title: '操作人', dataIndex: 'operatorId', key: 'operatorId', width: 110 },
    { title: 'Revision', dataIndex: 'argocdRevision', key: 'argocdRevision', ellipsis: true, render: (value: string) => value || '-' },
    { title: '消息', dataIndex: 'message', key: 'message', render: (value: string) => value || '-' },
    { title: '时间', dataIndex: 'createdAt', key: 'createdAt', width: 190, render: formatTime },
  ];

  const runAction = async (label: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
      message.success(`${label} 已触发`);
    } catch {
      message.error(`${label} 失败，请检查配置或当前状态`);
    }
  };

  if (!Number.isFinite(releaseId) || releaseId <= 0) {
    return <Empty description="发布单 ID 不正确" />;
  }

  const progress = release ? releaseProgress(release.status) : 0;
  const waitingPromote = release?.status === 'waiting_promote';
  const deleteDisabled = !release || ((release.status !== 'draft' && release.status !== 'rejected') || !!release.mrUrl);
  const canSync = !!release && release.status === 'sync_pending' && !!appId;
  const canRefreshRuntime = !!release && ['syncing', 'rollout_running', 'waiting_promote', 'succeeded', 'failed', 'aborted'].includes(release.status) && !!appId;
  const canRetry = !!release && ['failed', 'aborted'].includes(release.status) && !!appId;
  const canRestart = !!release && release.status === 'succeeded' && !!appId;

  return (
    <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
      <div className="flex items-start justify-between mb-6 gap-4">
        <div>
          <Space className="mb-3">
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/delivery/releases')}>
              返回
            </Button>
            <Button icon={<ReloadOutlined />} onClick={invalidateRelease}>
              刷新
            </Button>
          </Space>
          <h1 className="text-2xl font-semibold m-0">{release?.title || '发布详情'}</h1>
          <Text type="secondary">审批、MR、同步和 Rollout 操作都在这里处理。</Text>
        </div>
        {release && <Tag color={statusColor[release.status] || 'default'}>{releaseStatusText(release.status)}</Tag>}
      </div>

      {releaseQuery.isError && <Alert type="error" showIcon message="发布单加载失败" className="mb-4" />}

      {release && (
        <>
          <div className="bg-white border border-gray-200 rounded p-4 mb-4">
            <div className="flex items-center justify-between gap-4 mb-4">
              <Space wrap>
                <Button
                  disabled={release.status !== 'draft' && release.status !== 'rejected'}
                  loading={submitMutation.isPending}
                  onClick={() => runAction('提交审批', () => submitMutation.mutateAsync())}
                >
                  提交审批
                </Button>
                <Button
                  disabled={release.status !== 'pending_approval'}
                  loading={approveMutation.isPending}
                  onClick={() => runAction('审批通过', () => approveMutation.mutateAsync())}
                >
                  审批通过
                </Button>
                <Button
                  danger
                  disabled={release.status !== 'pending_approval'}
                  loading={rejectMutation.isPending}
                  onClick={() => runAction('驳回', () => rejectMutation.mutateAsync())}
                >
                  驳回
                </Button>
                <Popconfirm
                  title="废弃发布单草稿"
                  description="如果这是首次接入生成的草稿服务实例，也会一并删除，之后可以重新接入同名服务。"
                  okText="废弃"
                  cancelText="取消"
                  okButtonProps={{ danger: true }}
                  disabled={deleteDisabled}
                  onConfirm={() => runAction('废弃草稿', () => deleteMutation.mutateAsync())}
                >
                  <Button danger disabled={deleteDisabled} loading={deleteMutation.isPending}>
                    废弃草稿
                  </Button>
                </Popconfirm>
                <Button
                  disabled={deleteDisabled}
                  onClick={() => navigate('/delivery/releases', { state: { reopenReleaseId: release.id } })}
                >
                  重新编辑
                </Button>
                <Button
                  disabled={release.status !== 'approved' || !!release.mrUrl}
                  loading={mrMutation.isPending}
                  onClick={() => runAction('创建 MR', () => mrMutation.mutateAsync())}
                >
                  创建 MR
                </Button>
                <Button
                  disabled={!release.mrUrl}
                  loading={refreshMRMutation.isPending}
                  onClick={() => runAction('刷新 MR 状态', () => refreshMRMutation.mutateAsync())}
                >
                  刷新 MR
                </Button>
                <Button
                  type="primary"
                  disabled={!canSync}
                  loading={syncMutation.isPending}
                  onClick={() => runAction('同步', () => syncMutation.mutateAsync())}
                >
                  Sync
                </Button>
                <Button
                  disabled={!canRefreshRuntime}
                  loading={refreshRuntimeMutation.isPending}
                  onClick={() => runAction('刷新运行状态', () => refreshRuntimeMutation.mutateAsync())}
                >
                  刷新运行状态
                </Button>
                <Button
                  disabled={!waitingPromote}
                  loading={approveRuntimeActionMutation.isPending}
                  onClick={() => runAction('审批 Promote', () => approveRuntimeActionMutation.mutateAsync('promote'))}
                >
                  审批 Promote
                </Button>
                <Button
                  disabled={!waitingPromote}
                  loading={approveRuntimeActionMutation.isPending}
                  onClick={() => runAction('审批 Full Promote', () => approveRuntimeActionMutation.mutateAsync('promote_full'))}
                >
                  审批 Full Promote
                </Button>
                <Button
                  danger
                  disabled={!waitingPromote}
                  loading={approveRuntimeActionMutation.isPending}
                  onClick={() => runAction('审批 Abort', () => approveRuntimeActionMutation.mutateAsync('abort'))}
                >
                  审批 Abort
                </Button>
                <Button
                  danger
                  disabled={!waitingPromote}
                  loading={rejectRuntimeActionMutation.isPending}
                  onClick={() => runAction('拒绝 Promote', () => rejectRuntimeActionMutation.mutateAsync('promote'))}
                >
                  拒绝 Promote
                </Button>
                <Button disabled={!canRetry} loading={rolloutMutation.isPending} onClick={() => runAction('Retry', () => rolloutMutation.mutateAsync('retry'))}>
                  Retry
                </Button>
                <Button danger disabled={!canRestart} loading={rolloutMutation.isPending} onClick={() => runAction('Restart', () => rolloutMutation.mutateAsync('restart'))}>
                  Restart
                </Button>
              </Space>
            </div>

            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <Text strong>发布进度</Text>
                <Text type="secondary">{progress}%</Text>
              </div>
              <div className="h-2 bg-slate-100 rounded overflow-hidden">
                <div className="h-full bg-blue-600 transition-all" style={{ width: `${progress}%` }} />
              </div>
            </div>

            <Timeline
              className="mt-2 mb-4"
              items={buildReleaseTimeline(release).map((item) => ({
                color: item.done ? 'green' : item.current ? 'blue' : 'gray',
                children: (
                  <div>
                    <Text strong={item.current}>{item.title}</Text>
                    <div>
                      <Text type="secondary">{item.description}</Text>
                    </div>
                  </div>
                ),
              }))}
            />

            <Descriptions column={2} size="small" bordered>
              <Descriptions.Item label="服务">{release.app?.serviceName || release.appId}</Descriptions.Item>
              <Descriptions.Item label="环境">{release.environment?.name || release.environmentId}</Descriptions.Item>
              <Descriptions.Item label="镜像 Tag">{release.imageTag || '-'}</Descriptions.Item>
              <Descriptions.Item label="目标分支">{release.targetBranch}</Descriptions.Item>
              <Descriptions.Item label="源分支">{release.sourceBranch || '-'}</Descriptions.Item>
              <Descriptions.Item label="Chart 版本">{release.app?.chartVersion || '-'}</Descriptions.Item>
              <Descriptions.Item label="目标 Chart 版本">{release.targetChartVersion || '-'}</Descriptions.Item>
              <Descriptions.Item label="目标服务状态">{release.targetAppStatus || '-'}</Descriptions.Item>
              <Descriptions.Item label="Argo 应用">{release.app?.argocdAppName || '-'}</Descriptions.Item>
              <Descriptions.Item label="Argo Revision">{release.argocdRevision || '-'}</Descriptions.Item>
              <Descriptions.Item label="MR">
                {release.mrUrl ? (
                  <a href={release.mrUrl} target="_blank" rel="noreferrer">
                    {release.mrUrl}
                  </a>
                ) : (
                  '-'
                )}
              </Descriptions.Item>
              <Descriptions.Item label="创建时间">{formatTime(release.createdAt)}</Descriptions.Item>
            </Descriptions>

            <div className="mt-4">
              <div className="flex items-center justify-between gap-3">
                <Text strong>Argo CD 状态</Text>
                <Space>
                  <Button size="small" disabled={!canQueryArgoStatus || !argoStatusQuery.data?.consoleUrl} href={argoStatusQuery.data?.consoleUrl} target="_blank">
                    打开 Argo CD
                  </Button>
                  <Button size="small" disabled={!canQueryArgoStatus || !argoStatusQuery.data?.rolloutUrl} href={argoStatusQuery.data?.rolloutUrl} target="_blank">
                    查看 Rollout
                  </Button>
                </Space>
              </div>
              {!canQueryArgoStatus ? (
                <Alert className="mt-2" type="info" showIcon message="发布单尚未进入 Sync 或 Rollout 运行阶段，暂不读取 Argo CD 状态。" />
              ) : argoStatusQuery.isError ? (
                <Alert className="mt-2" type="warning" showIcon message="暂时无法读取 Argo CD 状态，请检查平台 Argo CD 地址和 Token。" />
              ) : (
                <>
                  <Space className="mt-2" wrap>
                    <Tag color={statusColor[argoStatusQuery.data?.status?.sync?.status || ''] || 'default'}>
                      Sync: {argoStatusQuery.data?.status?.sync?.status || '-'}
                    </Tag>
                    <Tag color={healthColor(argoStatusQuery.data?.status?.health?.status)}>
                      Health: {argoStatusQuery.data?.status?.health?.status || '-'}
                    </Tag>
                    <Text type="secondary">{argoStatusQuery.data?.status?.sync?.revision || ''}</Text>
                  </Space>
                  {argoStatusQuery.data && !argoStatusQuery.data.consoleUrl && (
                    <Alert className="mt-2" type="info" showIcon message="未配置 Argo CD 访问地址，无法生成控制台跳转链接。" />
                  )}
                </>
              )}
            </div>

            {release.description && (
              <Paragraph className="mt-4 mb-0" type="secondary">
                {release.description}
              </Paragraph>
            )}
          </div>

          <div className="bg-white border border-gray-200 rounded p-4 mb-4">
            <h2 className="text-lg font-semibold mt-0">变更内容</h2>
            <Table
              rowKey="id"
              columns={changesColumns}
              dataSource={releaseQuery.data?.changes || []}
              pagination={false}
              loading={releaseQuery.isLoading}
            />
          </div>

          <div className="bg-white border border-gray-200 rounded p-4 mb-4">
            <h2 className="text-lg font-semibold mt-0">审批记录</h2>
            <Table
              rowKey="id"
              columns={approvalColumns}
              dataSource={approvalsQuery.data || []}
              pagination={false}
              loading={approvalsQuery.isLoading}
            />
          </div>

          <div className="bg-white border border-gray-200 rounded p-4 mb-4">
            <h2 className="text-lg font-semibold mt-0">运行期审批</h2>
            <Alert
              className="mb-3"
              type="info"
              showIcon
              message="Rollout 进入灰度暂停或蓝绿切流等待时，会在这里记录 Promote / Full Promote / Abort 的人工确认。"
            />
            <Table
              rowKey="id"
              columns={runtimeApprovalColumns}
              dataSource={runtimeApprovalsQuery.data || []}
              pagination={false}
              loading={runtimeApprovalsQuery.isLoading}
            />
          </div>

          <div className="bg-white border border-gray-200 rounded p-4">
            <h2 className="text-lg font-semibold mt-0">操作记录</h2>
            <Table
              rowKey="id"
              columns={operationColumns}
              dataSource={operationsQuery.data || []}
              pagination={{ pageSize: 8 }}
              loading={operationsQuery.isLoading}
            />
          </div>
        </>
      )}

      {!release && !releaseQuery.isLoading && !releaseQuery.isError && (
        <Empty description="发布单不存在">
          <Link to="/delivery/releases">返回GitOps发布</Link>
        </Empty>
      )}
    </div>
  );
}

function formatTime(value?: string) {
  if (!value) {
    return '-';
  }
  return new Date(value).toLocaleString();
}

function releaseStatusText(status: string) {
  const labels: Record<string, string> = {
    draft: '草稿',
    pending_approval: '待发布前审批',
    rejected: '已驳回',
    approved: '已审批',
    mr_created: 'MR 已创建',
    conflict: '冲突',
    merged: 'MR 已合并',
    sync_pending: '待 Sync',
    syncing: 'Sync 中',
    rollout_running: 'Rollout 运行中',
    waiting_promote: '待运行期审批',
    succeeded: '发布成功',
    failed: '发布失败',
    aborted: '已中止',
    rolled_back: '已回滚',
  };
  return labels[status] || status;
}

function approvalDecisionText(value: string) {
  const labels: Record<string, string> = {
    pending: '待处理',
    approved: '已通过',
    rejected: '已拒绝',
  };
  return labels[value] || value;
}

function runtimeStageText(value: string) {
  const labels: Record<string, string> = {
    promote: 'Promote',
    promote_full: 'Full Promote',
    abort: 'Abort',
  };
  return labels[value] || value;
}

function releaseProgress(status: string) {
  const values: Record<string, number> = {
    draft: 5,
    pending_approval: 15,
    rejected: 10,
    approved: 28,
    mr_created: 42,
    conflict: 42,
    merged: 52,
    sync_pending: 60,
    syncing: 70,
    rollout_running: 82,
    waiting_promote: 88,
    succeeded: 100,
    failed: 100,
    aborted: 100,
    rolled_back: 100,
  };
  return values[status] ?? 0;
}

function buildReleaseTimeline(release: { status: string; mrUrl?: string; syncedAt?: string; finishedAt?: string }) {
  const order = ['draft', 'pending_approval', 'approved', 'mr_created', 'sync_pending', 'syncing', 'waiting_promote', 'succeeded'];
  const currentIndex = Math.max(order.indexOf(release.status), 0);
  const failed = release.status === 'failed' || release.status === 'aborted' || release.status === 'rejected';
  const items = [
    { key: 'draft', title: '创建发布单', description: '平台已生成 GitOps 文件变更。' },
    { key: 'pending_approval', title: '发布前审批', description: '确认是否允许变更进入 GitOps 仓库。' },
    { key: 'approved', title: '审批通过', description: '发布单允许创建 GitLab MR。' },
    { key: 'mr_created', title: 'MR 合并', description: release.mrUrl ? '等待或刷新 GitLab MR 合并状态。' : '等待创建 GitLab MR。' },
    { key: 'sync_pending', title: '等待 Sync', description: 'MR 合并后等待触发 Argo CD Sync。' },
    { key: 'syncing', title: 'Argo CD Sync', description: release.syncedAt ? `已触发：${formatTime(release.syncedAt)}` : '正在把 GitOps 变更同步到业务集群。' },
    { key: 'waiting_promote', title: 'Rollout 运行期审批', description: '灰度暂停或蓝绿切流点，等待人工 Promote / Abort。' },
    { key: 'succeeded', title: '发布完成', description: release.finishedAt ? `完成：${formatTime(release.finishedAt)}` : '运行态成功后回写服务实例版本和状态。' },
  ];
  return items.map((item, index) => ({
    ...item,
    done: !failed && index < currentIndex,
    current: item.key === release.status || (release.status === 'rollout_running' && item.key === 'waiting_promote'),
  }));
}

function healthColor(value?: string) {
  if (value === 'Healthy') {
    return 'green';
  }
  if (value === 'Progressing') {
    return 'processing';
  }
  if (value === 'Degraded' || value === 'Suspended') {
    return 'red';
  }
  return 'default';
}
