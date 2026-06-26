import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button, Tag, Space, Spin } from '../../components/ui/shadcn-compat';
import { ArrowLeftOutlined, StopOutlined } from '../../components/ui/icons';
import { OutputViewer } from '../../components/operations/OutputViewer';
import { useExecutionDetail, useCancelExecution } from '../../hooks/useExecutions';
import { useWebSocket, type OutputMessage } from '../../hooks/useWebSocket';
import type { HostExecution } from '../../api/operations';
import { notify as message } from '../../lib/notify';
import { Card, Descriptions, Modal } from '../../components/ui/shadcn-compat';

const STATUS_CONFIG: Record<string, { color: string; label: string }> = {
  pending: { color: 'default', label: '等待中' },
  running: { color: 'processing', label: '执行中' },
  success: { color: 'success', label: '成功' },
  failed: { color: 'error', label: '失败' },
  partial: { color: 'warning', label: '部分成功' },
  cancelled: { color: 'default', label: '已取消' },
};

export default function ExecutionDetailPage() {
  const { executionId } = useParams<{ executionId: string }>();
  const navigate = useNavigate();
  const { detail, isLoading, refetch } = useExecutionDetail(executionId || null);
  const cancelMutation = useCancelExecution();

  // Local state for real-time output accumulation
  const [hostExecutions, setHostExecutions] = useState<HostExecution[]>([]);
  const [isWebSocketConnected, setIsWebSocketConnected] = useState(false);

  // Initialize hostExecutions from detail data
  useEffect(() => {
    if (detail?.hostExecutions) {
      setHostExecutions(detail.hostExecutions);
    }
  }, [detail]);

  // WebSocket message handler
  const handleWebSocketMessage = useCallback((msg: OutputMessage) => {
    if (msg.type === 'status' && msg.hostId) {
      // Update host execution status
      setHostExecutions(prev =>
        prev.map(he =>
          he.hostId === msg.hostId
            ? { ...he, status: msg.data as HostExecution['status'], hostName: msg.hostName }
            : he
        )
      );
    } else if (msg.type === 'output' && msg.hostId) {
      // Append output to host execution
      setHostExecutions(prev =>
        prev.map(he =>
          he.hostId === msg.hostId
            ? { ...he, output: (he.output || '') + msg.data }
            : he
        )
      );
    } else if (msg.type === 'error' && msg.hostId) {
      setHostExecutions(prev =>
        prev.map(he =>
          he.hostId === msg.hostId
            ? { ...he, errorMsg: msg.data }
            : he
        )
      );
    } else if (msg.type === 'complete' && msg.hostId) {
      // Execution complete for this host
      setHostExecutions(prev =>
        prev.map(he =>
          he.hostId === msg.hostId
            ? { ...he, status: 'success', finishedAt: new Date().toISOString() }
            : he
        )
      );
    }
  }, []);

  // WebSocket connection
  useWebSocket(
    executionId || null,
    {
      onMessage: handleWebSocketMessage,
      onConnect: () => setIsWebSocketConnected(true),
      onDisconnect: () => setIsWebSocketConnected(false),
    }
  );

  // Polling fallback for status updates when not running
  useEffect(() => {
    if (detail?.execution?.status === 'running') {
      const interval = setInterval(() => refetch(), 5000);
      return () => clearInterval(interval);
    }
  }, [detail?.execution?.status, refetch]);

  const handleCancel = () => {
    Modal.confirm({
      title: '确认取消',
      content: '确认取消当前执行？正在执行的任务将被中断。',
      okText: '取消执行',
      okType: 'danger',
      cancelText: '返回',
      onOk: async () => {
        try {
          await cancelMutation.mutateAsync(executionId!);
          message.success('执行已取消');
          refetch();
        } catch {
          message.error('取消失败，请重试');
        }
      },
    });
  };

  const execution = detail?.execution;
  if (isLoading) {
    return (
      <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)] flex items-center justify-center">
        <Spin size="large" />
      </div>
    );
  }

  if (!execution) {
    return (
      <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)] flex items-center justify-center">
        <p className="text-gray-500">执行记录不存在</p>
      </div>
    );
  }

  const statusConfig = STATUS_CONFIG[execution.status] || STATUS_CONFIG.pending;

  return (
    <div className="page-shell">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/operations/executions')}>
            返回
          </Button>
          <h1 className="text-2xl font-semibold">执行详情</h1>
        </Space>
        {execution.status === 'running' && (
          <Button danger icon={<StopOutlined />} onClick={handleCancel}>
            取消执行
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Panel - Execution Params */}
        <Card className="lg:col-span-1">
          <Descriptions column={1} bordered size="small">
            <Descriptions.Item label="脚本">
              {execution.scriptName || `脚本 #${execution.scriptId}`}
            </Descriptions.Item>
            <Descriptions.Item label="执行模式">
              <Tag color={execution.mode === 'parallel' ? 'purple' : 'cyan'}>
                {execution.mode === 'parallel' ? '并行执行' : '串行执行'}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="提交时间">
              {new Date(execution.createdAt).toLocaleString('zh-CN')}
            </Descriptions.Item>
            <Descriptions.Item label="状态">
              <Tag color={statusConfig.color}>{statusConfig.label}</Tag>
            </Descriptions.Item>
            {execution.startedAt && (
              <Descriptions.Item label="开始时间">
                {new Date(execution.startedAt).toLocaleString('zh-CN')}
              </Descriptions.Item>
            )}
            {execution.finishedAt && (
              <Descriptions.Item label="结束时间">
                {new Date(execution.finishedAt).toLocaleString('zh-CN')}
              </Descriptions.Item>
            )}
          </Descriptions>

          {isWebSocketConnected && execution.status === 'running' && (
            <div className="mt-4">
              <Tag color="blue">WebSocket 已连接 - 实时更新中</Tag>
            </div>
          )}
        </Card>

        {/* Right Panel - Per-Host Results */}
        <Card className="lg:col-span-2" title="执行结果">
          <OutputViewer hostExecutions={hostExecutions} isConnected={isWebSocketConnected} />
        </Card>
      </div>
    </div>
  );
}
