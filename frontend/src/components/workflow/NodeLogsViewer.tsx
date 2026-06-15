import { useState, useEffect } from 'react';
import { Drawer, Spin, Empty, Tag, Typography, Tabs, List } from 'antd';
import { FileTextOutlined, InfoCircleOutlined, WarningOutlined, CheckCircleOutlined, HistoryOutlined } from '@ant-design/icons';
import { workflowApi } from '../../api/workflow';
import type { WorkflowExecutionLog } from '../../types/workflow';

const { Text } = Typography;

interface NodeLogsViewerProps {
  open: boolean;
  onClose: () => void;
  nodeId: string;
  /** Optional execution ID — if provided, shows that execution's logs as "current" */
  executionId?: number;
}

const logTypeConfig: Record<string, { color: string; icon: React.ReactNode }> = {
  info: { color: '#0f6fff', icon: <InfoCircleOutlined /> },
  stdout: { color: '#16a34a', icon: <CheckCircleOutlined /> },
  stderr: { color: '#ef4444', icon: <WarningOutlined /> },
  error: { color: '#ef4444', icon: <WarningOutlined /> },
};

interface ExecutionGroup {
  executionId: number;
  startedAt: string;
  status: string;
  logs: WorkflowExecutionLog[];
}

export function NodeLogsViewer({ open, onClose, nodeId, executionId }: NodeLogsViewerProps) {
  const [allLogs, setAllLogs] = useState<WorkflowExecutionLog[]>([]);
  const [executionGroups, setExecutionGroups] = useState<ExecutionGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('current');

  useEffect(() => {
    if (open && nodeId) {
      loadLogs();
    }
  }, [open, nodeId]);

  const loadLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const nodeIdNum = parseInt(nodeId, 10);
      const result = await workflowApi.getNodeHistoricalLogs(nodeIdNum);
      const logs: WorkflowExecutionLog[] = result?.list || [];

      // Group by executionId
      const groupMap = new Map<number, ExecutionGroup>();
      for (const log of logs) {
        const execId = log.executionId ?? 0;
        if (!groupMap.has(execId)) {
          groupMap.set(execId, {
            executionId: execId,
            startedAt: log.timestamp || '',
            status: log.exitCode !== undefined && log.exitCode !== null ? (log.exitCode === 0 ? 'success' : 'failed') : 'running',
            logs: [],
          });
        }
        groupMap.get(execId)!.logs.push(log);
        if (log.timestamp && log.timestamp < groupMap.get(execId)!.startedAt) {
          groupMap.get(execId)!.startedAt = log.timestamp;
        }
      }

      // Sort by startedAt DESC
      const groups = Array.from(groupMap.values()).sort(
        (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
      );

      setAllLogs(logs);
      setExecutionGroups(groups);
    } catch (err: any) {
      setError(err.message || '加载日志失败');
      setAllLogs([]);
      setExecutionGroups([]);
    } finally {
      setLoading(false);
    }
  };

  const formatTimestamp = (timestamp?: string) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const getLogTypeLabel = (logType: string) => {
    const labels: Record<string, string> = {
      info: '信息', stdout: '输出', stderr: '错误', error: '错误',
    };
    return labels[logType] || logType;
  };

  const isCurrentExecution = (group: ExecutionGroup) => {
    // If executionId is provided by props, match by ID
    if (executionId) return group.executionId === executionId;
    // Otherwise, the first group (latest) is current
    return executionGroups.indexOf(group) === 0;
  };

  // Current execution = matching executionId or the latest one
  const currentGroup = executionGroups.find(g => isCurrentExecution(g)) || executionGroups[0];
  const historicalGroups = executionGroups.filter(g => !isCurrentExecution(g));

  const renderLogEntries = (logs: WorkflowExecutionLog[]) => {
    if (logs.length === 0) {
      return <Empty description="暂无日志" style={{ marginTop: 60 }} />;
    }
    return (
      <div style={{ overflow: 'auto', maxHeight: 'calc(100vh - 220px)', padding: 16 }}>
        {logs.map((log, index) => {
          const config = logTypeConfig[log.logType] || logTypeConfig.info;
          return (
            <div
              key={log.id || index}
              style={{
                marginBottom: 12,
                padding: '8px 12px',
                backgroundColor: '#f8fafc',
                borderRadius: 4,
                borderLeft: `3px solid ${config.color}`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <Tag color={config.color} icon={config.icon} style={{ margin: 0 }}>
                  {getLogTypeLabel(log.logType)}
                </Tag>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {formatTimestamp(log.timestamp)}
                </Text>
                {log.exitCode !== undefined && log.exitCode !== null && (
                  <Tag color={log.exitCode === 0 ? 'success' : 'error'}>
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

  const renderCurrentLogs = () => {
    if (loading) {
      return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 200 }}><Spin /></div>;
    }
    if (error) {
      return <div style={{ padding: 24, color: '#ef4444' }}><WarningOutlined /> {error}</div>;
    }
    if (currentGroup) {
      return (
        <div>
          <div style={{ padding: '8px 16px', backgroundColor: '#fbfcff', borderBottom: '1px solid #e6eaf0' }}>
            <Tag color="blue">执行 #{currentGroup.executionId}</Tag>
            <Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>
              {formatTimestamp(currentGroup.startedAt)}
            </Text>
          </div>
          {renderLogEntries(currentGroup.logs)}
        </div>
      );
    }
    return <Empty description="暂无执行记录" style={{ marginTop: 80 }} />;
  };

  const renderHistoricalLogs = () => {
    if (loading) {
      return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 200 }}><Spin /></div>;
    }
    if (historicalGroups.length === 0) {
      return <Empty description="暂无历史日志" style={{ marginTop: 80 }} />;
    }
    return (
      <List
        style={{ maxHeight: 'calc(100vh - 220px)', overflow: 'auto', padding: 16 }}
        dataSource={historicalGroups}
        renderItem={(group) => (
          <List.Item
            key={group.executionId}
            style={{ flexDirection: 'column', alignItems: 'stretch', padding: '12px 0' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <Tag icon={<HistoryOutlined />} color="blue">
                执行 #{group.executionId}
              </Tag>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {formatTimestamp(group.startedAt)}
              </Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                ({group.logs.length} 条日志)
              </Text>
              <Tag color={group.status === 'success' ? 'success' : group.status === 'failed' ? 'error' : 'processing'} style={{ fontSize: 10, lineHeight: '16px' }}>
                {group.status === 'success' ? '成功' : group.status === 'failed' ? '失败' : '运行中'}
              </Tag>
            </div>
            <div style={{ backgroundColor: '#f8fafc', borderRadius: 4, padding: 8, maxHeight: 200, overflow: 'auto' }}>
              {group.logs.slice(0, 50).map((log, index) => {
                const config = logTypeConfig[log.logType] || logTypeConfig.info;
                return (
                  <div key={log.id || index} style={{ marginBottom: 4 }}>
                    <Text type="secondary" style={{ fontSize: 10 }}>
                      [{formatTimestamp(log.timestamp)}]
                    </Text>
                    <Text style={{ fontSize: 11, marginLeft: 4, color: config.color }}>
                      [{getLogTypeLabel(log.logType)}]
                    </Text>
                    <pre style={{
                      margin: '2px 0 0 0',
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-all',
                      fontSize: 11,
                      fontFamily: 'Monaco, Menlo, monospace',
                      display: 'inline',
                      marginLeft: 4,
                    }}>
                      {log.logContent.substring(0, 200)}
                      {log.logContent.length > 200 && '...'}
                    </pre>
                  </div>
                );
              })}
              {group.logs.length > 50 && (
                <Text type="secondary" style={{ fontSize: 11 }}>
                  ... 还有 {group.logs.length - 50} 条日志
                </Text>
              )}
            </div>
          </List.Item>
        )}
      />
    );
  };

  const tabItems = [
    {
      key: 'current',
      label: (
        <span>
          <FileTextOutlined />
          当前执行日志
          {currentGroup && <Text type="secondary" style={{ fontSize: 11, marginLeft: 4 }}>#{currentGroup.executionId}</Text>}
        </span>
      ),
      children: renderCurrentLogs(),
    },
    {
      key: 'historical',
      label: (
        <span>
          <HistoryOutlined />
          历史日志 ({historicalGroups.length})
        </span>
      ),
      children: renderHistoricalLogs(),
    },
  ];

  return (
    <Drawer
      title={<><FileTextOutlined style={{ marginRight: 8 }} />节点执行日志</>}
      placement="right"
      open={open}
      onClose={onClose}
      width={600}
      styles={{ body: { padding: 0 } }}
    >
      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={tabItems}
        style={{ padding: '0 16px' }}
      />
    </Drawer>
  );
}
