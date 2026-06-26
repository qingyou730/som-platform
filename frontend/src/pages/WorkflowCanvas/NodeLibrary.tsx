import { CodeOutlined, ShrinkOutlined, ClockCircleOutlined } from '../../components/ui/icons';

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
        border: '1px solid #e4e4e7',
        borderRadius: 8,
        backgroundColor: '#fafafa',
        cursor: 'move',
        marginBottom: 8,
        boxShadow: '0 4px 16px rgba(17, 24, 39, 0.04)',
        transition: 'box-shadow 0.2s, border-color 0.2s, background-color 0.2s',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = '#18181b';
        e.currentTarget.style.backgroundColor = '#f4f4f5';
        e.currentTarget.style.boxShadow = '0 0 0 3px rgba(24, 24, 27, 0.10)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = '#e4e4e7';
        e.currentTarget.style.backgroundColor = '#fafafa';
        e.currentTarget.style.boxShadow = '0 4px 16px rgba(17, 24, 39, 0.04)';
      }}
    >
      <span style={{ fontSize: 18, color: '#18181b' }}>{icon}</span>
      <span style={{ fontSize: 14, fontWeight: 500 }}>{label}</span>
    </div>
  );
}

export function NodeLibrary() {
  return (
    <div
      style={{
        width: 220,
        borderRight: '1px solid #e4e4e7',
        padding: 16,
        backgroundColor: '#ffffff',
        height: '100%',
        overflowY: 'auto',
      }}
    >
      <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 12, marginTop: 0 }}>节点库</h3>
      {nodeTemplates.map((template) => (
        <DraggableNodeTemplate key={template.type} {...template} />
      ))}
    </div>
  );
}
