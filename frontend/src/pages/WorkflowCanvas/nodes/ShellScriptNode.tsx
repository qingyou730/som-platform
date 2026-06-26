import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import { CodeOutlined, CheckCircleOutlined, CloseCircleOutlined, LoadingOutlined, ClockCircleOutlined } from '../../../components/ui/icons';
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
  pending: { color: '#f59e0b', icon: <ClockCircleOutlined /> },
  running: { color: '#18181b', icon: <LoadingOutlined /> },
  success: { color: '#16a34a', icon: <CheckCircleOutlined /> },
  failed: { color: '#ef4444', icon: <CloseCircleOutlined /> },
};

/** Border radius for the CSS `border-radius` property */
const BORDER_RADIUS = 8;

// Handle styling constants
const handleStyle = {
  target: {
    width: 10,
    height: 10,
    background: '#16a34a',
    border: '2px solid #fff',
    transition: 'transform 0.15s, box-shadow 0.15s',
    cursor: 'crosshair',
  } as React.CSSProperties,
  source: {
    width: 10,
    height: 10,
    background: '#18181b',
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
        border: selected ? '2px solid #18181b' : '1px solid #e4e4e7',
        borderRadius: BORDER_RADIUS,
        padding: '14px 16px',
        minWidth: 180,
        backgroundColor: selected ? '#f4f4f5' : '#fff',
        boxShadow: selected
          ? '0 0 0 3px rgba(24, 24, 27, 0.10)'
          : '0 4px 16px rgba(17, 24, 39, 0.04)',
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
            background: '#f4f4f5',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <CodeOutlined style={{ fontSize: 16, color: '#18181b' }} />
        </div>
        <div>
          <div style={{ fontWeight: 600, fontSize: 13, lineHeight: 1.3 }}>
            {data.label || 'Shell Script'}
          </div>
          <div style={{ fontSize: 11, color: '#9ca3af' }}>shellScript</div>
        </div>
      </div>

      <div style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.6 }}>
        {data.scriptName ? (
          <div>脚本: {data.scriptName}</div>
        ) : data.hostId ? (
          <div>Host ID: {data.hostId}</div>
        ) : (
          <div style={{ color: '#bbb', fontStyle: 'italic' }}>未配置</div>
        )}
        {data.hostName && (
          <div style={{ fontSize: 11, color: '#9ca3af' }}>
            主机: {data.hostName}
          </div>
        )}
        {data.parameters && (
          <div style={{ fontSize: 11, color: '#9ca3af' }}>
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
