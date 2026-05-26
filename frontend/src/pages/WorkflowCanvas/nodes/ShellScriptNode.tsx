import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import { CodeOutlined, CheckCircleOutlined, CloseCircleOutlined, LoadingOutlined, ClockCircleOutlined } from '@ant-design/icons';
import type { WorkflowNodeExecutionStatus } from '../../../types/workflow';

export interface ShellScriptNodeData extends Record<string, unknown> {
  label: string;
  hostId?: number;
  scriptId?: number;
  hostName?: string;
  scriptName?: string;
  parameters: string;
  executionStatus?: WorkflowNodeExecutionStatus;
}

export type ShellScriptNodeType = Node<ShellScriptNodeData, 'shellScript'>;

const statusConfig: Record<string, { color: string; icon: React.ReactNode }> = {
  pending: { color: '#fa8c16', icon: <ClockCircleOutlined /> },
  running: { color: '#1677ff', icon: <LoadingOutlined /> },
  success: { color: '#52c41a', icon: <CheckCircleOutlined /> },
  failed: { color: '#ff4d4f', icon: <CloseCircleOutlined /> },
};

/** Border radius for the CSS `border-radius` property */
const BORDER_RADIUS = 8;

// Handle styling constants
const handleStyle = {
  target: {
    width: 10,
    height: 10,
    background: '#52c41a',
    border: '2px solid #fff',
    transition: 'transform 0.15s, box-shadow 0.15s',
    cursor: 'crosshair',
  } as React.CSSProperties,
  source: {
    width: 10,
    height: 10,
    background: '#1677ff',
    border: '2px solid #fff',
    transition: 'transform 0.15s, box-shadow 0.15s',
    cursor: 'crosshair',
  } as React.CSSProperties,
};

const multiHandleClassName = 'workflow-handle';

export function ShellScriptNode({ data, selected }: NodeProps<ShellScriptNodeType>) {
  const executionStatus = data.executionStatus;
  const statusStyle = executionStatus ? statusConfig[executionStatus] : null;

  return (
    <div
      style={{
        border: selected ? '2px solid #1677ff' : '1px solid #d9d9d9',
        borderRadius: BORDER_RADIUS,
        padding: '14px 16px',
        minWidth: 180,
        backgroundColor: selected ? '#f0f5ff' : '#fff',
        boxShadow: selected
          ? '0 4px 16px rgba(22, 119, 255, 0.25)'
          : '0 2px 8px rgba(0,0,0,0.08)',
        position: 'relative',
        transition: 'box-shadow 0.2s, border-color 0.2s, background-color 0.2s',
      }}
    >
      {/* ===== Target handles (inputs) - Top ===== */}
      <Handle
        type="target"
        position={Position.Top}
        id="t-left"
        style={{ ...handleStyle.target, left: '25%' }}
        className={multiHandleClassName}
        title="输入 (左)"
      />
      <Handle
        type="target"
        position={Position.Top}
        id="t-center"
        style={{ ...handleStyle.target, left: '50%' }}
        className={multiHandleClassName}
        title="输入 (中)"
      />
      <Handle
        type="target"
        position={Position.Top}
        id="t-right"
        style={{ ...handleStyle.target, left: '75%' }}
        className={multiHandleClassName}
        title="输入 (右)"
      />

      {/* Execution status badge */}
      {statusStyle && (
        <div
          style={{
            position: 'absolute',
            top: -8,
            right: -8,
            width: 20,
            height: 20,
            borderRadius: '50%',
            background: statusStyle.color,
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 12,
            zIndex: 1,
          }}
        >
          {statusStyle.icon}
        </div>
      )}

      {/* Node content */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <div
          style={{
            width: 28,
            height: 28,
            borderRadius: 6,
            background: '#e6f4ff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <CodeOutlined style={{ fontSize: 16, color: '#1677ff' }} />
        </div>
        <div>
          <div style={{ fontWeight: 600, fontSize: 13, lineHeight: 1.3 }}>
            {data.label || 'Shell Script'}
          </div>
          <div style={{ fontSize: 11, color: '#999' }}>shellScript</div>
        </div>
      </div>

      <div style={{ fontSize: 12, color: '#666', lineHeight: 1.6 }}>
        {data.scriptName ? (
          <div>脚本: {data.scriptName}</div>
        ) : data.hostId ? (
          <div>Host ID: {data.hostId}</div>
        ) : (
          <div style={{ color: '#bbb', fontStyle: 'italic' }}>未配置</div>
        )}
        {data.hostName && (
          <div style={{ fontSize: 11, color: '#999' }}>
            主机: {data.hostName}
          </div>
        )}
        {data.parameters && (
          <div style={{ fontSize: 11, color: '#999' }}>
            参数: {data.parameters}
          </div>
        )}
      </div>

      {/* ===== Source handles (outputs) - Bottom ===== */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="s-left"
        style={{ ...handleStyle.source, left: '25%' }}
        className={multiHandleClassName}
        title="输出 (左)"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="s-center"
        style={{ ...handleStyle.source, left: '50%' }}
        className={multiHandleClassName}
        title="输出 (中)"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="s-right"
        style={{ ...handleStyle.source, left: '75%' }}
        className={multiHandleClassName}
        title="输出 (右)"
      />
    </div>
  );
}
