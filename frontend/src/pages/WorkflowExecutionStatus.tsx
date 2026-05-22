import { useRef, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button, Card, Progress, Badge, Typography, Space } from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { useWorkflowExecution } from '../hooks/useWorkflowExecution';
import type { WorkflowExecutionStatus } from '../types/workflow';

const { Title, Text } = Typography;

function statusToBadgeStatus(status: WorkflowExecutionStatus): 'success' | 'processing' | 'error' | 'default' {
  switch (status) {
    case 'completed':
      return 'success';
    case 'running':
      return 'processing';
    case 'failed':
      return 'error';
    default:
      return 'default';
  }
}

function statusToText(status: WorkflowExecutionStatus): string {
  switch (status) {
    case 'completed':
      return '成功';
    case 'running':
      return '执行中';
    case 'failed':
      return '失败';
    case 'pending':
      return '等待中';
    default:
      return status;
  }
}

function progressStatus(status: WorkflowExecutionStatus): 'success' | 'exception' | 'active' | 'normal' {
  switch (status) {
    case 'completed':
      return 'success';
    case 'failed':
      return 'exception';
    case 'running':
      return 'active';
    default:
      return 'normal';
  }
}

export default function WorkflowExecutionStatus() {
  const navigate = useNavigate();
  const params = useParams();
  const executionId = params.executionId ? parseInt(params.executionId, 10) : null;
  const workflowId = params.id ? parseInt(params.id, 10) : null;

  const { logs, status, currentNodeId, connected } = useWorkflowExecution({ executionId });
  const logContainerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll on new logs
  useEffect(() => {
    logContainerRef.current?.scrollTo({ top: logContainerRef.current.scrollHeight, behavior: 'smooth' });
  }, [logs]);

  // Calculate progress based on logs (completed nodes / total unique nodes seen)
  const uniqueNodes = new Set(logs.map(l => l.nodeId));
  const completedNodes = logs.filter(l => l.exitCode !== undefined && l.exitCode !== null).length;
  const totalUniqueNodes = uniqueNodes.size;
  const progressPercent = totalUniqueNodes > 0 ? Math.round((completedNodes / totalUniqueNodes) * 100) : (status === 'completed' ? 100 : 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      {/* Header */}
      <div
        style={{
          padding: '12px 24px',
          borderBottom: '1px solid #f0f0f0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: '#fff',
        }}
      >
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(`/workflows/${workflowId}`)}>
            返回
          </Button>
          <Title level={4} style={{ margin: 0 }}>
            工作流执行详情
          </Title>
        </Space>
        <Space>
          <Badge status={connected ? 'success' : 'default'} text={connected ? '已连接' : '未连接'} />
          <Badge status={statusToBadgeStatus(status)} text={statusToText(status)} />
        </Space>
      </div>

      {/* Progress */}
      <Card style={{ margin: 16 }}>
        <Progress percent={progressPercent} status={progressStatus(status)} format={(percent) => `${percent}%`} />
        {currentNodeId && (
          <Text type="secondary" style={{ display: 'block', marginTop: 8 }}>
            当前节点 ID: {currentNodeId}
          </Text>
        )}
      </Card>

      {/* Log Viewer */}
      <Card
        style={{ flex: 1, margin: '0 16 16 16', overflow: 'hidden' }}
        bodyStyle={{ height: '100%', padding: 0 }}
      >
        <div
          ref={logContainerRef}
          style={{
            height: '100%',
            overflow: 'auto',
            background: '#1e1e1e',
            padding: 12,
            fontFamily: 'monospace',
            fontSize: 13,
            lineHeight: 1.5,
          }}
        >
          {logs.length === 0 && (
            <div style={{ color: '#888', padding: '20px 0', textAlign: 'center' }}>
              等待日志输出...
            </div>
          )}
          {logs.map((log, i) => (
            <div
              key={i}
              style={{
                color: log.logType === 'error' ? '#f48771' : log.logType === 'info' ? '#4fc3f7' : '#d4d4d4',
                marginBottom: 4,
                wordBreak: 'break-all',
              }}
            >
              <span style={{ color: '#6a9955' }}>[{log.nodeName || 'unknown'}]</span>{' '}
              <span style={{ color: '#858585' }}>{log.logContent}</span>
              {log.exitCode !== undefined && log.exitCode !== null && (
                <span style={{ color: log.exitCode === 0 ? '#4ec9b0' : '#f48771', marginLeft: 8 }}>
                  (exit: {log.exitCode})
                </span>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
