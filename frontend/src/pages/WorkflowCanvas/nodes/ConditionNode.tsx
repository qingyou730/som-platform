import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import { CheckCircleOutlined, CloseCircleOutlined, LoadingOutlined, ClockCircleOutlined, TagOutlined } from '../../../components/ui/icons';
import { Tag } from '../../../components/ui/shadcn-compat';
import type { WorkflowNodeExecutionStatus } from '../../../types/workflow';

export interface ConditionNodeData extends Record<string, unknown> {
  label: string;
  expression?: string;
  executionStatus?: WorkflowNodeExecutionStatus;
}

export type ConditionNodeType = Node<ConditionNodeData, 'condition'>;

/** Border radius for the CSS `border-radius` property */
const BORDER_RADIUS = 4;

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

const statusConfig: Record<WorkflowNodeExecutionStatus, { color: string; icon: React.ReactNode }> = {
  pending: { color: '#f59e0b', icon: <ClockCircleOutlined /> },
  running: { color: '#18181b', icon: <LoadingOutlined /> },
  success: { color: '#16a34a', icon: <CheckCircleOutlined /> },
  failed: { color: '#ef4444', icon: <CloseCircleOutlined /> },
};

export function ConditionNode({ data, selected }: NodeProps<ConditionNodeType>) {
  const expression = data.expression || '';
  const executionStatus = data.executionStatus;
  const statusStyle = executionStatus ? statusConfig[executionStatus] : null;

  return (
    <div style={{ position: 'relative', width: 180, height: 120 }}>
      {/* Diamond shape via CSS rotate */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          transform: 'rotate(45deg)',
          border: selected ? '2px solid #18181b' : '1px solid #e4e4e7',
          borderRadius: BORDER_RADIUS,
          backgroundColor: selected ? '#fff6e3' : '#fff',
          boxShadow: selected
            ? '0 0 0 3px rgba(245, 158, 11, 0.12)'
            : '0 4px 16px rgba(17, 24, 39, 0.04)',
          transition: 'box-shadow 0.2s, border-color 0.2s, background-color 0.2s',
          pointerEvents: 'none',
        }}
      />

      {/* Content container (un-rotated) */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '8px 12px',
          zIndex: 1,
          pointerEvents: 'none',
        }}
      >
        <Tag icon={<TagOutlined />} color="orange" style={{ marginBottom: 4, fontSize: 11, pointerEvents: 'auto' }}>
          条件
        </Tag>
        <div
          style={{
            fontSize: 11,
            color: '#6b7280',
            textAlign: 'center',
            lineHeight: 1.4,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            display: '-webkit-box',
            WebkitLineClamp: 3,
            WebkitBoxOrient: 'vertical',
            maxWidth: 140,
            pointerEvents: 'auto',
          }}
        >
          {expression || <span style={{ color: '#bbb', fontStyle: 'italic' }}>未配置</span>}
        </div>
      </div>

      {/* Execution status badge */}
      {statusStyle && (
        <div
          style={{
            position: 'absolute',
            top: -8,
            right: 6,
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

      {/* ===== Target handles (inputs) - Top ===== */}
      <Handle
        type="target"
        position={Position.Top}
        id="t-center"
        style={{ ...handleStyle.target, left: '50%', top: -5 }}
        className={multiHandleClassName}
        title="输入"
      />

      {/* ===== Source handles (outputs) - True / False branches ===== */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="output"
        isConnectable={false}
        style={{ ...handleStyle.source, left: '50%', bottom: -5, opacity: 0, pointerEvents: 'none' }}
        className={multiHandleClassName}
        title="旧版输出，请改用是/否分支"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="true"
        style={{ ...handleStyle.source, left: '36%', bottom: -5, background: '#16a34a' }}
        className={multiHandleClassName}
        title="True 分支"
      />
      <div
        style={{
          position: 'absolute',
          left: 42,
          bottom: -26,
          color: '#16a34a',
          fontSize: 11,
          fontWeight: 600,
          pointerEvents: 'none',
        }}
      >
        是
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        id="false"
        style={{ ...handleStyle.source, left: '64%', bottom: -5, background: '#ef4444' }}
        className={multiHandleClassName}
        title="False 分支"
      />
      <div
        style={{
          position: 'absolute',
          right: 42,
          bottom: -26,
          color: '#ef4444',
          fontSize: 11,
          fontWeight: 600,
          pointerEvents: 'none',
        }}
      >
        否
      </div>
    </div>
  );
}
