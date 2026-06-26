import { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button, Progress, Badge, Typography, Space, List, Tag, Spin, Empty } from '../components/ui/shadcn-compat';
import { ArrowLeftOutlined, CheckCircleOutlined, CloseCircleOutlined, LoadingOutlined, ClockCircleOutlined, HistoryOutlined, FileTextOutlined, InfoCircleOutlined, WarningOutlined } from '../components/ui/icons';
import { useQuery } from '@tanstack/react-query';
import { useWorkflowExecution } from '../hooks/useWorkflowExecution';
import { workflowApi } from '../api/workflow';
import type { WorkflowNodeExecution, WorkflowExecutionLog, WorkflowExecutionStatus } from '../types/workflow';
import { useWorkflow } from '../hooks/useWorkflows';
import { Card, Tabs } from '../components/ui/shadcn-compat';

const { Title, Text } = Typography;

// ====== Helper functions ======

function statusIcon(status?: string, size = 16) {
  switch (status) {
    case 'success': return <CheckCircleOutlined style={{ color: '#16a34a', fontSize: size }} />;
    case 'failed': return <CloseCircleOutlined style={{ color: '#ef4444', fontSize: size }} />;
    case 'running': return <LoadingOutlined style={{ color: '#18181b', fontSize: size }} />;
    case 'pending': return <ClockCircleOutlined style={{ color: '#e4e4e7', fontSize: size }} />;
    default: return <ClockCircleOutlined style={{ color: '#e4e4e7', fontSize: size }} />;
  }
}

function statusText(status?: string) {
  switch (status) {
    case 'success': return '成功';
    case 'failed': return '失败';
    case 'running': return '执行中';
    case 'pending': return '等待中';
    default: return status || '未知';
  }
}

function statusBadge(status?: string): 'success' | 'error' | 'processing' | 'default' {
  switch (status) {
    case 'success': return 'success';
    case 'failed': return 'error';
    case 'running': return 'processing';
    default: return 'default';
  }
}

function tagColor(status?: string): string {
  switch (status) {
    case 'success': return 'success';
    case 'failed': return 'error';
    case 'running': return 'processing';
    default: return 'default';
  }
}

function progressStatus(status?: string): 'success' | 'exception' | 'active' | 'normal' {
  switch (status) {
    case 'success': return 'success';
    case 'failed': return 'exception';
    case 'running': return 'active';
    default: return 'normal';
  }
}

function isExecutionTerminal(status?: WorkflowExecutionStatus) {
  return status === 'completed' || status === 'failed';
}

function formatDuration(startedAt?: string, completedAt?: string) {
  if (!startedAt) return '-';
  const start = new Date(startedAt).getTime();
  const end = completedAt ? new Date(completedAt).getTime() : Date.now();
  const ms = end - start;
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
}

// ====== Log type config ======

const logTypeConfig: Record<string, { color: string; icon: React.ReactNode }> = {
  info: { color: '#18181b', icon: <InfoCircleOutlined /> },
  stdout: { color: '#16a34a', icon: <CheckCircleOutlined /> },
  stderr: { color: '#ef4444', icon: <WarningOutlined /> },
  error: { color: '#ef4444', icon: <WarningOutlined /> },
};

function logTypeLabel(logType: string) {
  const labels: Record<string, string> = { info: '信息', stdout: '输出', stderr: '错误', error: '错误' };
  return labels[logType] || logType;
}

function formatTS(timestamp?: string) {
  if (!timestamp) return '';
  return new Date(timestamp).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

// ====== Main Component ======

export default function WorkflowExecutionStatus() {
  const navigate = useNavigate();
  const params = useParams();
  const executionId = params.executionId ? parseInt(params.executionId, 10) : null;
  const workflowId = params.id ? parseInt(params.id, 10) : null;

  // Execution SSE + polling
  const { logs, status, currentNodeId, connected } = useWorkflowExecution({ executionId });

  // Workflow data (for node display names)
  const { data: workflow } = useWorkflow(workflowId);

  // Node executions list (polled every 2s to catch async goroutine updates)
  const { data: nodeExecutionsData, isLoading: nodeExecsLoading } = useQuery({
    queryKey: ['workflow-executions', executionId, 'nodes'],
    queryFn: async () => {
      const result = await workflowApi.getNodeExecutions(executionId!);
      return result || { list: [] };
    },
    enabled: !!executionId,
    refetchInterval: (query) => {
      if (!executionId || isExecutionTerminal(status)) return false;
      // Stop polling once all nodes are terminal
      const data = query.state.data;
      if (data?.list?.length) {
        const allDone = data.list.every(
          (n: any) => n.status === 'success' || n.status === 'failed'
        );
        if (allDone) return false; // stop polling
      }
      return 2000; // poll every 2s
    },
  });

  const nodeExecutions: WorkflowNodeExecution[] = nodeExecutionsData?.list || [];

  // Load ALL logs for this execution via REST (baseline; SSE provides real-time updates)
  const { data: executionLogsData } = useQuery({
    queryKey: ['workflow-execution-all-logs', executionId],
    queryFn: async () => {
      const result = await workflowApi.getExecutionLogs(executionId!);
      return result?.logs || [];
    },
    enabled: !!executionId,
  });

  // Historical logs for selected node
  const [historicalLogs, setHistoricalLogs] = useState<WorkflowExecutionLog[]>([]);
  const [historicalLoading, setHistoricalLoading] = useState(false);

  // Selected node state
  const [selectedNodeId, setSelectedNodeId] = useState<number | null>(
    currentNodeId || (nodeExecutions.length > 0 ? nodeExecutions[0].nodeId : null)
  );
  const [activeLogTab, setActiveLogTab] = useState('current');

  // Update selected node when currentNodeId changes during execution
  useEffect(() => {
    if (currentNodeId && !selectedNodeId) {
      setSelectedNodeId(currentNodeId);
    }
  }, [currentNodeId, selectedNodeId]);

  // Auto-select first node when node executions list loads
  useEffect(() => {
    if (!selectedNodeId && nodeExecutions.length > 0) {
      setSelectedNodeId(nodeExecutions[0].nodeId);
    }
  }, [nodeExecutions, selectedNodeId]);

  // Load historical logs when a node is selected
  useEffect(() => {
    if (selectedNodeId) {
      loadHistoricalLogs(selectedNodeId);
    }
  }, [selectedNodeId]);

  const loadHistoricalLogs = async (nodeId: number) => {
    setHistoricalLoading(true);
    try {
      const result = await workflowApi.getNodeHistoricalLogs(nodeId);
      setHistoricalLogs(result?.list || []);
    } catch {
      setHistoricalLogs([]);
    } finally {
      setHistoricalLoading(false);
    }
  };

  // Merge REST logs (baseline) with SSE logs (real-time, dedup by id)
  const allLogs = useMemo(() => {
    const seen = new Set<number | undefined>();
    const merged = [...(executionLogsData || [])];
    merged.forEach(l => seen.add(l.id));
    for (const l of logs) {
      if (!seen.has(l.id)) {
        merged.push(l);
        seen.add(l.id);
      }
    }
    return merged;
  }, [executionLogsData, logs]);

  // Filter logs by selected node
  const filteredLogs = selectedNodeId
    ? allLogs.filter(l => l.nodeId === selectedNodeId)
    : allLogs;

  const logContainerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll
  useEffect(() => {
    logContainerRef.current?.scrollTo({ top: logContainerRef.current.scrollHeight, behavior: 'smooth' });
  }, [filteredLogs]);

  // Progress calculation (based on node execution statuses, not log entries)
  const completedCount = nodeExecutions.filter(n => n.status === 'success' || n.status === 'failed').length;
  const progressPercent = nodeExecutions.length > 0
    ? Math.round((completedCount / nodeExecutions.length) * 100)
    : (status === 'completed' ? 100 : 0);

  // Build node display map: nodeId → { scriptName, hostName }
  const nodeInfoMap = new Map<number, { name: string }>();
  workflow?.nodes?.forEach((n: any) => {
    const nodeId = parseInt(String(n.id), 10);
    const data = typeof n.data === 'string' ? JSON.parse(n.data) : n.data;
    nodeInfoMap.set(nodeId, {
      name: data?.scriptName || data?.label || `Node ${nodeId}`,
    });
  });

  // ====== Renderers ======

  const renderNodeList = () => {
    if (nodeExecsLoading) {
      return (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 200 }}>
          <Spin />
        </div>
      );
    }
    if (nodeExecutions.length === 0) {
      return <Empty description="暂无节点执行记录" style={{ marginTop: 40 }} />;
    }
    return (
      <List
        dataSource={nodeExecutions}
        renderItem={(nodeExec) => {
          const info = nodeInfoMap.get(nodeExec.nodeId);
          const isSelected = selectedNodeId === nodeExec.nodeId;
          const isCurrent = currentNodeId === nodeExec.nodeId;
          return (
            <List.Item
              onClick={() => setSelectedNodeId(nodeExec.nodeId)}
              style={{
                cursor: 'pointer',
                padding: '10px 12px',
                borderRadius: 6,
                marginBottom: 4,
                backgroundColor: isSelected ? '#f4f4f5' : isCurrent && !isSelected ? '#f4f4f5' : '#fff',
                border: isSelected ? '1px solid #18181b' : '1px solid transparent',
                transition: 'all 0.15s',
              }}
              onMouseEnter={(e) => { if (!isSelected) e.currentTarget.style.backgroundColor = '#fafafa'; }}
              onMouseLeave={(e) => { if (!isSelected) e.currentTarget.style.backgroundColor = '#fff'; }}
            >
              <div style={{ width: '100%' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  {statusIcon(nodeExec.status)}
                  <Text strong style={{ fontSize: 13, flex: 1 }}>
                    {info?.name || nodeExec.nodeName || `节点 #${nodeExec.nodeId}`}
                  </Text>
                  <Tag
                    color={tagColor(nodeExec.status)}
                    style={{ margin: 0, fontSize: 11, lineHeight: '18px' }}
                  >
                    {statusText(nodeExec.status)}
                  </Tag>
                  {isCurrent && (
                    <Tag color="processing" style={{ margin: 0, fontSize: 10, lineHeight: '16px' }}>
                      当前
                    </Tag>
                  )}
                </div>
                <div style={{ fontSize: 11, color: '#9ca3af', display: 'flex', gap: 16 }}>
                  <span>耗时: {formatDuration(nodeExec.startedAt, nodeExec.completedAt)}</span>
                  {nodeExec.exitCode !== undefined && nodeExec.exitCode !== null && (
                    <span>退出码: {nodeExec.exitCode}</span>
                  )}
                  {nodeExec.error && (
                    <span style={{ color: '#ef4444' }}>错误: {nodeExec.error}</span>
                  )}
                </div>
              </div>
            </List.Item>
          );
        }}
      />
    );
  };

  const renderLogs = () => {
    if (filteredLogs.length === 0) {
      return <Empty description={selectedNodeId ? `${selectedNodeId} 节点暂无日志` : '暂无日志'} style={{ marginTop: 60 }} />;
    }
    return (
      <div>
        {filteredLogs.map((log, index) => {
          const config = logTypeConfig[log.logType] || logTypeConfig.info;
          return (
            <div
              key={log.id || index}
              style={{
                marginBottom: 8,
                padding: '6px 10px',
                backgroundColor: '#f8fafc',
                borderRadius: 4,
                borderLeft: `3px solid ${config.color}`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                <Tag color={config.color} icon={config.icon} style={{ margin: 0, fontSize: 10, lineHeight: '16px' }}>
                  {logTypeLabel(log.logType)}
                </Tag>
                <Text type="secondary" style={{ fontSize: 10 }}>{formatTS(log.timestamp)}</Text>
                {log.exitCode !== undefined && log.exitCode !== null && (
                  <Tag color={log.exitCode === 0 ? 'success' : 'error'} style={{ margin: 0, fontSize: 10, lineHeight: '16px' }}>
                    退出码: {log.exitCode}
                  </Tag>
                )}
              </div>
              <pre style={{
                margin: 0,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-all',
                fontSize: 12,
                fontFamily: 'Monaco, Menlo, monospace',
                color: log.logType === 'stderr' || log.logType === 'error' ? '#ef4444' : '#232323',
              }}>
                {log.logContent}
              </pre>
            </div>
          );
        })}
      </div>
    );
  };

  const renderHistoricalLogs = () => {
    if (historicalLoading) {
      return (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 200 }}>
          <Spin tip="加载历史日志..." />
        </div>
      );
    }
    // Exclude current execution's logs from history (they're shown in the "current" tab)
    const filtered = (selectedNodeId
      ? historicalLogs.filter(l => l.nodeId === selectedNodeId)
      : historicalLogs
    ).filter(l => l.executionId !== executionId);
    if (filtered.length === 0) {
      return <Empty description="暂无历史日志（来自其他执行）" style={{ marginTop: 60 }} />;
    }
    return (
      <div>
        {filtered.map((log, index) => {
          const config = logTypeConfig[log.logType] || logTypeConfig.info;
          return (
            <div
              key={log.id || index}
              style={{
                marginBottom: 8,
                padding: '6px 10px',
                backgroundColor: '#fafafa',
                borderRadius: 4,
                borderLeft: `3px solid ${config.color}`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                <Tag color={config.color} icon={config.icon} style={{ margin: 0, fontSize: 10, lineHeight: '16px' }}>
                  {logTypeLabel(log.logType)}
                </Tag>
                <Text type="secondary" style={{ fontSize: 10 }}>{formatTS(log.timestamp)}</Text>
                <Tag color="default" style={{ margin: 0, fontSize: 10, lineHeight: '16px' }}>
                  执行 #{log.executionId}
                </Tag>
              </div>
              <pre style={{
                margin: 0,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-all',
                fontSize: 12,
                fontFamily: 'Monaco, Menlo, monospace',
                color: '#6b7280',
              }}>
                {log.logContent}
              </pre>
            </div>
          );
        })}
      </div>
    );
  };

  const tabItems = [
    {
      key: 'current',
      label: (
        <span><FileTextOutlined /> 当前执行日志</span>
      ),
      children: renderLogs(),
    },
    {
      key: 'history',
      label: (
        <span><HistoryOutlined /> 历史日志 ({selectedNodeId ? '' : '全部'})</span>
      ),
      children: renderHistoricalLogs(),
    },
  ];

  // ====== Main Render ======

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      {/* Header */}
      <div style={{
        padding: '12px 24px',
        borderBottom: '1px solid #e4e4e7',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        background: '#fff',
      }}>
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(`/workflows/${workflowId}`)}>
            返回
          </Button>
          <Title level={4} style={{ margin: 0 }}>
            工作流执行详情
          </Title>
          {workflow?.name && (
            <Text type="secondary" style={{ fontSize: 13 }}>— {workflow.name}</Text>
          )}
        </Space>
        <Space>
          <Badge
            status={status === 'completed' || status === 'failed' ? 'success' : connected ? 'success' : 'default'}
            text={status === 'completed' || status === 'failed' ? '执行完毕' : connected ? '已连接' : '未连接'}
          />
          <Badge status={statusBadge(status)} text={statusText(status)} />
        </Space>
      </div>

      {/* Progress */}
      <Card style={{ margin: '12px 16px 0 16px' }} size="small">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ flex: 1 }}>
            <Progress
              percent={progressPercent}
              status={progressStatus(status)}
              format={(pct) => `${pct}% (${completedCount}/${nodeExecutions.length} 节点)`}
            />
          </div>
          {currentNodeId && (
            <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
              当前节点: #{currentNodeId}
            </Text>
          )}
        </div>
      </Card>

      {/* Main Content: Node List + Log Viewer */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden', padding: '0 16px 16px 16px' }}>
        {/* Left: Node Execution List */}
        <Card
          title={<span style={{ fontSize: 14 }}>节点执行状态</span>}
          size="small"
          style={{ width: 320, marginRight: 12, overflow: 'auto', flexShrink: 0 }}
          styles={{ body: { padding: '8px 12px', overflow: 'auto', height: 'calc(100% - 38px)' } }}
        >
          {renderNodeList()}
        </Card>

        {/* Right: Log Viewer */}
        <Card
          size="small"
          style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}
          styles={{ body: { padding: 0, overflow: 'auto', flex: 1 } }}
        >
          <Tabs
            activeKey={activeLogTab}
            onChange={setActiveLogTab}
            items={tabItems}
            style={{ padding: '0 16px' }}
            size="small"
          />
        </Card>
      </div>
    </div>
  );
}
