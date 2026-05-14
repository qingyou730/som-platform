import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import { CodeOutlined } from '@ant-design/icons';

export interface ShellScriptNodeData extends Record<string, unknown> {
  label: string;
  scriptPath: string;
  parameters: Record<string, string>;
}

export type ShellScriptNodeType = Node<ShellScriptNodeData, 'shellScript'>;

export function ShellScriptNode({ data, selected }: NodeProps<ShellScriptNodeType>) {
  return (
    <div
      style={{
        border: selected ? '2px solid #1677ff' : '1px solid #d9d9d9',
        borderRadius: 8,
        padding: 12,
        minWidth: 160,
        backgroundColor: '#fff',
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
      }}
    >
      <Handle type="target" position={Position.Top} style={{ width: 8, height: 8, background: '#1677ff' }} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <CodeOutlined style={{ fontSize: 18, color: '#1677ff' }} />
        <span style={{ fontWeight: 600, fontSize: 14 }}>Shell Script</span>
      </div>

      <div style={{ fontSize: 12, color: '#666' }}>
        {data.scriptPath || 'No script configured'}
      </div>

      <Handle type="source" position={Position.Bottom} style={{ width: 8, height: 8, background: '#1677ff' }} />
    </div>
  );
}
