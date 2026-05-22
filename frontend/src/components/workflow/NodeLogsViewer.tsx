import { useState, useEffect } from 'react';
import { Drawer, Spin, Empty, Tag, Typography, Tabs, List } from 'antd';
import { FileTextOutlined, InfoCircleOutlined, WarningOutlined, CheckCircleOutlined, HistoryOutlined } from '@ant-design/icons';
import { workflowApi } from '../../api/workflow';
import type { WorkflowExecutionLog } from '../../types/workflow';

const { Text } = Typography;

interface NodeLogsViewerProps {
  open: boolean;
  onClose: () => void;
  executionId: number;
  nodeId: string;
  workflowId?: number;
}

const logTypeConfig: Record<string, { color: string; icon: React.ReactNode }> = {
  info: { color: '#1677ff', icon: <InfoCircleOutlined /> },
  stdout: { color: '#52c41a', icon: <CheckCircleOutlined /> },
  stderr: { color: '#ff4d4f', icon: <WarningOutlined /> },
  error: { color: '#ff4d4f', icon: <WarningOutlined /> },
};

interface ExecutionGroup {
  executionId: number;
  logs: WorkflowExecutionLog[];
  timestamp: string;
}

export function NodeLogsViewer({ open, onClose, executionId, nodeId, workflowId }: NodeLogsViewerProps) {
  const [logs, setLogs] = useState<WorkflowExecutionLog[]>([]);
  const [historicalLogs, setHistoricalLogs] = useState<ExecutionGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [historicalLoading, setHistoricalLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('current');

  useEffect(() => {
    if (open && executionId && nodeId) {
      loadCurrentLogs();
      if (workflowId) {
        loadHistoricalLogs();
      }
    }
  }, [open, executionId, nodeId, workflowId]);

  const loadCurrentLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const nodeIdNum = parseInt(nodeId, 10);
      const result = await workflowApi.getNodeExecutionLogs(executionId, nodeIdNum);
      setLogs(result?.list || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load logs');
      setLogs([]);
    } finally {
      setLoading(false);
    }
  };

  const loadHistoricalLogs = async () => {
    setHistoricalLoading(true);
    try {
      const nodeIdNum = parseInt(nodeId, 10);
      const result = await workflowApi.getNodeHistoricalLogs(nodeIdNum);
      // Group logs by executionId
      const grouped = groupLogsByExecution(result?.list || []);
      setHistoricalLogs(grouped);
    } catch (err: any) {
      console.error('Failed to load historical logs:', err);
      setHistoricalLogs([]);
    } finally {
      setHistoricalLoading(false);
    }
  };

  const groupLogsByExecution = (allLogs: WorkflowExecutionLog[]): ExecutionGroup[] => {
    const map = new Map<number, WorkflowExecutionLog[]>();
    for (const log of allLogs) {
      const execId = log.executionId ?? 0;
      if (!map.has(execId)) {
        map.set(execId, []);
      }
      map.get(execId)!.push(log);
    }
    const groups: ExecutionGroup[] = [];
    map.forEach((logs, execId) => {
      const timestamp = logs[0]?.timestamp || '';
      groups.push({ executionId: execId, logs, timestamp });
    });
    // Sort by timestamp descending
    groups.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    return groups;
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
      info: '信息',
      stdout: '输出',
      stderr: '错误',
      error: '错误',
    };
    return labels[logType] || logType;
  };

  const renderCurrentLogs = () => {
    if (loading) {
      return (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 200 }}>
          <Spin />
        </div>
      );
    }
    if (error) {
      return (
        <div style={{ padding: 24, color: '#ff4d4f' }}>
          <WarningOutlined /> {error}
        </div>
      );
    }
    if (logs.length === 0) {
      return <Empty description="暂无日志" style={{ marginTop: 80 }} />;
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
                backgroundColor: '#f5f5f5',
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
              <pre
                style={{
                  margin: 0,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-all',
                  fontSize: 12,
                  fontFamily: 'Monaco, Menlo, monospace',
                  color: log.logType === 'stderr' || log.logType === 'error' ? '#ff4d4f' : '#333',
                }}
              >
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
          <Spin />
        </div>
      );
    }
    if (historicalLogs.length === 0) {
      return <Empty description="暂无历史日志" style={{ marginTop: 80 }} />;
    }
    // Filter out current execution
    const filteredGroups = historicalLogs.filter(g => g.executionId !== executionId);
    if (filteredGroups.length === 0) {
      return <Empty description="暂无其他执行的历史日志" style={{ marginTop: 80 }} />;
    }
    return (
      <List
        style={{ maxHeight: 'calc(100vh - 220px)', overflow: 'auto', padding: 16 }}
        dataSource={filteredGroups}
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
                {formatTimestamp(group.timestamp)}
              </Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                ({group.logs.length} 条日志)
              </Text>
            </div>
            <div style={{ backgroundColor: '#f5f5f5', borderRadius: 4, padding: 8, maxHeight: 200, overflow: 'auto' }}>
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
                    <pre
                      style={{
                        margin: '2px 0 0 0',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-all',
                        fontSize: 11,
                        fontFamily: 'Monaco, Menlo, monospace',
                        display: 'inline',
                        marginLeft: 4,
                      }}
                    >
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
        </span>
      ),
      children: renderCurrentLogs(),
    },
    {
      key: 'historical',
      label: (
        <span>
          <HistoryOutlined />
          历史日志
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
      {workflowId ? (
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={tabItems}
          style={{ padding: '0 16px' }}
        />
      ) : (
        renderCurrentLogs()
      )}
    </Drawer>
  );
}
