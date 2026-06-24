import { ReactFlow, ReactFlowProvider } from '@xyflow/react';
import '@xyflow/react/dist/style.css';

const defaultNodes = [
  { id: '1', position: { x: 100, y: 100 }, data: { label: 'Node 1' } },
  { id: '2', position: { x: 300, y: 200 }, data: { label: 'Node 2' } },
];

const defaultEdges = [
  { id: 'e1-2', source: '1', target: '2' },
];

export default function TestRF() {
  return (
    <div style={{ width: '100vw', height: '100vh' }}>
      <ReactFlowProvider>
        <ReactFlow
          nodes={defaultNodes}
          edges={defaultEdges}
          fitView
        />
      </ReactFlowProvider>
    </div>
  );
}
