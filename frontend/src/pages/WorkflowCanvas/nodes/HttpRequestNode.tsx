import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import { ApiOutlined } from '@ant-design/icons';
import { CheckCircleOutlined, CloseCircleOutlined, LoadingOutlined, ClockCircleOutlined } from '@ant-design/icons';
import type { WorkflowNodeExecutionStatus } from '../../../types/workflow';

export interface HttpRequestNodeData extends Record<string, unknown> {
  label: string;
  url: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  headers: Record<string, string>;
  body: string;
  executionStatus?: WorkflowNodeExecutionStatus;
}

export type HttpRequestNodeType = Node<HttpRequestNodeData, 'httpRequest'>;

const statusConfig: Record<string, { color: string; icon: React.ReactNode }> = {
  pending: { color: '#d9d9d9', icon: <ClockCircleOutlined /> },
  running: { color: '#1677ff', icon: <LoadingOutlined /> },
  success: { color: '#52c41a', icon: <CheckCircleOutlined /> },
  failed: { color: '#ff4d4f', icon: <CloseCircleOutlined /> },
};

export function HttpRequestNode({ data, selected }: NodeProps<HttpRequestNodeType>) {
  const methodColors: Record<string, string> = {
    GET: '#52c41a',
    POST: '#1677ff',
    PUT: '#faad14',
    DELETE: '#ff4d4f',
    PATCH: '#722ed1',
  };

  const executionStatus = data.executionStatus;
  const statusStyle = executionStatus ? statusConfig[executionStatus] : null;

  return (
    <div
      style={{
        border: selected ? '2px solid #1677ff' : '1px solid #d9d9d9',
        borderRadius: 8,
        padding: 12,
        minWidth: 180,
        backgroundColor: '#fff',
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
        position: 'relative',
      }}
    >
      <Handle type="target" position={Position.Top} style={{ width: 8, height: 8, background: '#1677ff' }} />

      {statusStyle && (
        <div style={{ position: 'absolute', top: -8, right: -8, color: statusStyle.color }}>
          {statusStyle.icon}
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <ApiOutlined style={{ fontSize: 18, color: '#722ed1' }} />
        <span style={{ fontWeight: 600, fontSize: 14 }}>HTTP Request</span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
        <span
          style={{
            fontSize: 10,
            fontWeight: 700,
            padding: '2px 6px',
            borderRadius: 4,
            backgroundColor: methodColors[data.method] || '#d9d9d9',
            color: '#fff',
          }}
        >
          {data.method || 'GET'}
        </span>
        <span style={{ fontSize: 12, color: '#666', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {data.url || 'No URL configured'}
        </span>
      </div>

      <Handle type="source" position={Position.Bottom} style={{ width: 8, height: 8, background: '#1677ff' }} />
    </div>
  );
}
