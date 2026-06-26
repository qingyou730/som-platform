import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import { PauseCircleOutlined, CheckCircleOutlined, CloseCircleOutlined, LoadingOutlined, ClockCircleOutlined } from '../../../components/ui/icons';
import { Tag } from '../../../components/ui/shadcn-compat';
import type { WorkflowNodeExecutionStatus } from '../../../types/workflow';

export interface ApprovalNodeData extends Record<string, unknown> {
  label: string;
  executionStatus?: WorkflowNodeExecutionStatus;
}

export type ApprovalNodeType = Node<ApprovalNodeData, 'approval'>;

const statusConfig: Record<string, { color: string; icon: React.ReactNode }> = {
  pending: { color: '#f59e0b', icon: <ClockCircleOutlined /> },
  running: { color: '#18181b', icon: <LoadingOutlined /> },
  success: { color: '#16a34a', icon: <CheckCircleOutlined /> },
  failed: { color: '#ef4444', icon: <CloseCircleOutlined /> },
};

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

// Hexagon clip-path
const hexagonClip = 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)';

export function ApprovalNode({ data, selected }: NodeProps<ApprovalNodeType>) {
  const executionStatus = data.executionStatus;
  const statusStyle = executionStatus ? statusConfig[executionStatus] : null;

  return (
    <div
      style={{
        position: 'relative',
        width: 130,
        minHeight: 70,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Hexagon background */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          clipPath: hexagonClip,
          background: selected ? '#fff6e3' : '#fff',
          border: selected ? '2px solid #f59e0b' : '1px solid #e4e4e7',
          boxShadow: selected
            ? '0 0 0 3px rgba(245, 158, 11, 0.12)'
            : '0 4px 16px rgba(17, 24, 39, 0.04)',
          transition: 'box-shadow 0.2s, border-color 0.2s, background-color 0.2s',
          zIndex: 0,
        }}
      />

      {/* Execution status badge */}
      {statusStyle && (
        <div
          style={{
            position: 'absolute',
            top: 2,
            right: 6,
            width: 16,
            height: 16,
            borderRadius: '50%',
            background: statusStyle.color,
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 10,
            zIndex: 2,
          }}
        >
          {statusStyle.icon}
        </div>
      )}

      {/* Content */}
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '12px 8px',
          gap: 4,
        }}
      >
        <div
          style={{
            width: 24,
            height: 24,
            borderRadius: 6,
            background: '#fff6e3',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <PauseCircleOutlined style={{ fontSize: 14, color: '#f59e0b' }} />
        </div>
        <div style={{ fontWeight: 600, fontSize: 11, lineHeight: 1.2, textAlign: 'center' }}>
          {data.label || '审批'}
        </div>
        <Tag color="warning" style={{ fontSize: 9, lineHeight: '14px', padding: '0 4px' }}>
          人工审批
        </Tag>
      </div>

      {/* ===== Target handle (input) - Top ===== */}
      <Handle
        type="target"
        position={Position.Top}
        id="t-center"
        style={{ ...handleStyle.target, left: '50%', top: 0 }}
        className={multiHandleClassName}
        title="输入"
      />

      {/* ===== Source handle (output) - Bottom ===== */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="s-center"
        style={{ ...handleStyle.source, left: '50%', bottom: 0 }}
        className={multiHandleClassName}
        title="输出"
      />
    </div>
  );
}
