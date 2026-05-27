import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import { RightOutlined, DownOutlined, TagOutlined } from '@ant-design/icons';
import { Tag } from 'antd';

export interface ConditionNodeData extends Record<string, unknown> {
  label: string;
  expression?: string;
  executionStatus?: string;
}

export type ConditionNodeType = Node<ConditionNodeData, 'condition'>;

/** Border radius for the CSS `border-radius` property */
const BORDER_RADIUS = 4;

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

export function ConditionNode({ data, selected }: NodeProps<ConditionNodeType>) {
  const expression = data.expression || '';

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
          border: selected ? '2px solid #1677ff' : '1px solid #d9d9d9',
          borderRadius: BORDER_RADIUS,
          backgroundColor: selected ? '#fffbe6' : '#fff',
          boxShadow: selected
            ? '0 4px 16px rgba(22, 119, 255, 0.25)'
            : '0 2px 8px rgba(0,0,0,0.08)',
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
            color: '#666',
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

      {/* ===== Target handles (inputs) - Top ===== */}
      <Handle
        type="target"
        position={Position.Top}
        id="t-center"
        style={{ ...handleStyle.target, left: '50%', top: -5 }}
        className={multiHandleClassName}
        title="输入"
      />

      {/* ===== Source handles (outputs) - Bottom left (true) ===== */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="true"
        style={{ ...handleStyle.source, left: '25%', bottom: -5 }}
        className={multiHandleClassName}
        title="✅ 是 (true): 条件成立时走此分支"
      />
      <div
        style={{
          position: 'absolute',
          bottom: 20,
          left: '10%',
          fontSize: 10,
          color: '#52c41a',
          fontWeight: 600,
          zIndex: 2,
          pointerEvents: 'none',
        }}
      >
        <RightOutlined /> 是
      </div>

      {/* ===== Source handles (outputs) - Bottom right (false) ===== */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="false"
        style={{ ...handleStyle.source, left: '75%', bottom: -5 }}
        className={multiHandleClassName}
        title="❌ 否 (false): 条件不成立时走此分支"
      />
      <div
        style={{
          position: 'absolute',
          bottom: 20,
          right: '10%',
          fontSize: 10,
          color: '#ff4d4f',
          fontWeight: 600,
          zIndex: 2,
          pointerEvents: 'none',
        }}
      >
        <DownOutlined /> 否
      </div>
    </div>
  );
}
