import { useCallback, useMemo } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  addEdge,
  type Connection,
  type Node,
  type OnConnect,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useWorkflowStore } from '../../stores/workflowStore';
import { ShellScriptNode } from './nodes/ShellScriptNode';
import { HttpRequestNode } from './nodes/HttpRequestNode';
import { NodeLibrary } from './NodeLibrary';
import { ConfigPanel } from './ConfigPanel';

const nodeTypes = {
  shellScript: ShellScriptNode,
  httpRequest: HttpRequestNode,
};

function isValidSerialConnection(connection: Connection | { source?: string; target?: string }): boolean {
  if (!connection.source || !connection.target) return false;
  if (connection.source === connection.target) return false;
  return true;
}

function WorkflowCanvasInner() {
  const { nodes, edges, onNodesChange, onEdgesChange, addNode } = useWorkflowStore();
  const { screenToFlowPosition } = useReactFlow();

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();

      const data = event.dataTransfer.getData('application/reactflow');
      if (!data) return;

      const { type, label } = JSON.parse(data);
      const position = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      const newNode: Node = {
        id: `node-${Date.now()}`,
        type,
        position,
        data: {
          label,
          scriptPath: '',
          parameters: {},
          url: '',
          method: 'GET',
          headers: {},
          body: '',
        },
      };

      addNode(newNode);
    },
    [screenToFlowPosition, addNode]
  );

  const onConnect: OnConnect = useCallback(
    (connection: Connection) => {
      addEdge(
        {
          ...connection,
          type: 'smoothstep',
          animated: true,
        },
        edges
      );
    },
    [edges, addEdge]
  );

  const defaultEdgeOptions = useMemo(
    () => ({
      type: 'smoothstep',
      animated: true,
    }),
    []
  );

  return (
    <div style={{ display: 'flex', height: 'calc(100vh - 64px)', width: '100%' }}>
      <NodeLibrary />
      <div style={{ flex: 1, height: '100%' }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onDragOver={onDragOver}
          onDrop={onDrop}
          nodeTypes={nodeTypes}
          isValidConnection={isValidSerialConnection}
          defaultEdgeOptions={defaultEdgeOptions}
          fitView
          style={{ backgroundColor: '#f5f5f5' }}
        />
      </div>
      <ConfigPanel />
    </div>
  );
}

export function WorkflowCanvas() {
  return (
    <ReactFlowProvider>
      <WorkflowCanvasInner />
    </ReactFlowProvider>
  );
}
