import { CodeOutlined, ShrinkOutlined, ClockCircleOutlined } from '@ant-design/icons';

interface NodeTemplate {
  type: string;
  label: string;
  icon: React.ReactNode;
}

const nodeTemplates: NodeTemplate[] = [
  { type: 'shellScript', label: 'Shell Script', icon: <CodeOutlined /> },
  { type: 'condition', label: '条件分支', icon: <ShrinkOutlined /> },
  { type: 'approval', label: '人工审批', icon: <ClockCircleOutlined /> },
];

function DraggableNodeTemplate({ type, label, icon }: NodeTemplate) {
  const onDragStart = (event: React.DragEvent) => {
    event.dataTransfer.setData('application/reactflow', JSON.stringify({ type, label }));
    event.dataTransfer.effectAllowed = 'move';
  };

  return (
    <div
      draggable
      onDragStart={onDragStart}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '12px 16px',
        border: '1px solid #d9d9d9',
        borderRadius: 8,
        backgroundColor: '#fafafa',
        cursor: 'move',
        marginBottom: 8,
        transition: 'box-shadow 0.2s, border-color 0.2s',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = '#1677ff';
        e.currentTarget.style.boxShadow = '0 2px 8px rgba(22, 119, 255, 0.2)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = '#d9d9d9';
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      <span style={{ fontSize: 18, color: '#1677ff' }}>{icon}</span>
      <span style={{ fontSize: 14, fontWeight: 500 }}>{label}</span>
    </div>
  );
}

export function NodeLibrary() {
  return (
    <div
      style={{
        width: 220,
        borderRight: '1px solid #d9d9d9',
        padding: 16,
        backgroundColor: '#fafafa',
        height: '100%',
        overflowY: 'auto',
      }}
    >
      <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 16, marginTop: 0 }}>节点库</h3>
      {nodeTemplates.map((template) => (
        <DraggableNodeTemplate key={template.type} {...template} />
      ))}
    </div>
  );
}
