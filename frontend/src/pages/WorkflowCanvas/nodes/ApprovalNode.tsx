import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import { PauseCircleOutlined, CheckCircleOutlined, CloseCircleOutlined, LoadingOutlined, ClockCircleOutlined } from '@ant-design/icons';
import { Tag } from 'antd';
import type { WorkflowNodeExecutionStatus } from '../../../types/workflow';

export interface ApprovalNodeData extends Record<string, unknown> {
  label: string;
  executionStatus?: WorkflowNodeExecutionStatus;
}

export type ApprovalNodeType = Node<ApprovalNodeData, 'approval'>;

const statusConfig: Record<string, { color: string; icon: React.ReactNode }> = {
  pending: { color: '#fa8c16', icon: <ClockCircleOutlined /> },
  running: { color: '#1677ff', icon: <LoadingOutlined /> },
  success: { color: '#52c41a', icon: <CheckCircleOutlined /> },
  failed: { color: '#ff4d4f', icon: <CloseCircleOutlined /> },
};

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

// Hexagon clip-path
const hexagonClip = 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)';

export function ApprovalNode({ data, selected }: NodeProps<ApprovalNodeType>) {
  const executionStatus = data.executionStatus;
  const statusStyle = executionStatus ? statusConfig[executionStatus] : null;

  return (
    <div
      style={{
        position: 'relative',
        width: 180,
        minHeight: 90,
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
          background: selected ? '#fff0f6' : '#fff',
          border: selected ? '2px solid #eb2f96' : '1px solid #d9d9d9',
          boxShadow: selected
            ? '0 4px 16px rgba(235, 47, 150, 0.25)'
            : '0 2px 8px rgba(0,0,0,0.08)',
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
            right: 10,
            width: 20,
            height: 20,
            borderRadius: '50%',
            background: statusStyle.color,
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 12,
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
          padding: '16px 12px',
          gap: 6,
        }}
      >
        <div
          style={{
            width: 32,
            height: 32,
            borderRadius: 8,
            background: '#fff0f6',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <PauseCircleOutlined style={{ fontSize: 18, color: '#eb2f96' }} />
        </div>
        <div style={{ fontWeight: 600, fontSize: 13, lineHeight: 1.3, textAlign: 'center' }}>
          {data.label || '审批'}
        </div>
        <Tag color="purple" style={{ fontSize: 10, lineHeight: '16px', padding: '0 6px' }}>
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
