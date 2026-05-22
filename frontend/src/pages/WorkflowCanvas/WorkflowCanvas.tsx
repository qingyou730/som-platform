import { useCallback, useMemo, forwardRef, useImperativeHandle, useEffect, useRef } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  addEdge,
  useNodesState,
  useEdgesState,
  type Connection,
  type Edge,
  type Node,
  type OnConnect,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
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

interface WorkflowCanvasInnerProps {
  ref: any;
  initialNodes?: Node[];
  initialEdges?: Edge[];
  executionId?: number;
  onViewNodeLogs?: (nodeId: string) => void;
}

function WorkflowCanvasInner({ ref, initialNodes = [], initialEdges = [], executionId, onViewNodeLogs }: WorkflowCanvasInnerProps) {
  const { screenToFlowPosition } = useReactFlow();

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialEdges);

  useImperativeHandle(ref, () => ({
    getCanvasData: () => ({ nodes, edges }),
  }), [nodes, edges]);

  // Sync initialNodes changes to internal state (for execution status updates)
  const isInitialMount = useRef(true);
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    // Deep compare to detect actual changes
    const hasChanges = initialNodes.some((n) => {
      const existingNode = nodes.find(en => en.id === n.id);
      if (!existingNode) return true;
      return JSON.stringify(existingNode.data) !== JSON.stringify(n.data) ||
             existingNode.position.x !== n.position.x ||
             existingNode.position.y !== n.position.y;
    });
    if (hasChanges) {
      setNodes(initialNodes);
    }
  }, [initialNodes, nodes, setNodes]);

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

      // Add node via setNodes - this is ReactFlow's state management
      setNodes((nds) => [...nds, newNode]);
    },
    [screenToFlowPosition, setNodes]
  );

  const onConnect: OnConnect = useCallback(
    (connection: Connection) => {
      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            type: 'smoothstep',
            animated: true,
          },
          eds
        )
      );
    },
    [setEdges]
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
      <div style={{ flex: 1, height: 'calc(100vh - 64px)' }}>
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
          fitView={false}
          style={{ backgroundColor: '#f5f5f5' }}
        />
      </div>
      <ConfigPanel nodes={nodes} edges={edges} setNodes={setNodes} onEdgesChange={onEdgesChange} executionId={executionId} onViewNodeLogs={onViewNodeLogs} />
    </div>
  );
}

export const WorkflowCanvas = forwardRef<{ getCanvasData: () => { nodes: any[]; edges: any[] } }, { initialNodes?: Node[]; initialEdges?: Edge[]; executionId?: number; onViewNodeLogs?: (nodeId: string) => void }>((props, ref) => {
  return (
    <ReactFlowProvider>
      <WorkflowCanvasInner ref={ref} initialNodes={props.initialNodes} initialEdges={props.initialEdges} executionId={props.executionId} onViewNodeLogs={props.onViewNodeLogs} />
    </ReactFlowProvider>
  );
});

WorkflowCanvas.displayName = 'WorkflowCanvas';
