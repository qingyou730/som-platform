import { useState, useEffect } from 'react';
import { Drawer, Spin, Empty, Tag, Typography } from 'antd';
import { FileTextOutlined, InfoCircleOutlined, WarningOutlined, CheckCircleOutlined } from '@ant-design/icons';
import { workflowApi } from '../../api/workflow';
import type { WorkflowExecutionLog } from '../../types/workflow';

const { Text } = Typography;

interface NodeLogsViewerProps {
  open: boolean;
  onClose: () => void;
  executionId: number;
  nodeId: string;
}

const logTypeConfig: Record<string, { color: string; icon: React.ReactNode }> = {
  info: { color: '#1677ff', icon: <InfoCircleOutlined /> },
  stdout: { color: '#52c41a', icon: <CheckCircleOutlined /> },
  stderr: { color: '#ff4d4f', icon: <WarningOutlined /> },
  error: { color: '#ff4d4f', icon: <WarningOutlined /> },
};

export function NodeLogsViewer({ open, onClose, executionId, nodeId }: NodeLogsViewerProps) {
  const [logs, setLogs] = useState<WorkflowExecutionLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && executionId && nodeId) {
      loadLogs();
    }
  }, [open, executionId, nodeId]);

  const loadLogs = async () => {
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

  const formatTimestamp = (timestamp?: string) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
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

  return (
    <Drawer
      title={<><FileTextOutlined style={{ marginRight: 8 }} />节点执行日志</>}
      placement="right"
      open={open}
      onClose={onClose}
      width={600}
      styles={{ body: { padding: 0 } }}
    >
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 200 }}>
          <Spin />
        </div>
      ) : error ? (
        <div style={{ padding: 24, color: '#ff4d4f' }}>
          <WarningOutlined /> {error}
        </div>
      ) : logs.length === 0 ? (
        <Empty description="暂无日志" style={{ marginTop: 80 }} />
      ) : (
        <div style={{ overflow: 'auto', maxHeight: 'calc(100vh - 120px)', padding: 16 }}>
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
      )}
    </Drawer>
  );
}
