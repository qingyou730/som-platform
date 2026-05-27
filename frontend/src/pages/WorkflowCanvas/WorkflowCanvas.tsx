import { useCallback, useMemo, forwardRef, useImperativeHandle, useEffect, useState, useRef } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  addEdge,
  reconnectEdge,
  useNodesState,
  useEdgesState,
  MarkerType,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ShellScriptNode } from './nodes/ShellScriptNode';
import { ConditionNode } from './nodes/ConditionNode';
import { ApprovalNode } from './nodes/ApprovalNode';
import { NodeLibrary } from './NodeLibrary';
import { ConfigPanel } from './ConfigPanel';

const nodeTypes = {
  shellScript: ShellScriptNode,
  condition: ConditionNode,
  approval: ApprovalNode,
};

interface WorkflowCanvasInnerProps {
  ref: any;
  initialNodes?: Node[];
  initialEdges?: Edge[];
  executionId?: number;
  onViewNodeLogs?: (nodeId: string) => void;
  onExecuteNode?: (nodeId: string) => void;
}

function WorkflowCanvasInner({ ref, initialNodes = [], initialEdges = [], executionId, onViewNodeLogs, onExecuteNode }: WorkflowCanvasInnerProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialEdges);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const { screenToFlowPosition } = useReactFlow();

  // ref for save — updated inside setEdges so getCanvasData always has the latest
  const edgesRef = useRef(edges);
  useEffect(() => { edgesRef.current = edges; }, [edges]);

  useImperativeHandle(ref, () => ({
    getCanvasData: () => ({ nodes, edges: edgesRef.current }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  // sync initialEdges after save (backend delete+recreate)
  useEffect(() => {
    setEdges(initialEdges.map(e => ({ ...e, reconnectable: true })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEdges]);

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
      const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      const newNode: Node = {
        id: `node_${Date.now()}`,
        type,
        position,
        data: { label, ...(type === 'condition' ? { expression: '' } : {}) },
      };
      setNodes((nds) => nds.concat(newNode));
    },
    [setNodes]
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      setEdges((eds) => addEdge({ ...connection, type: 'smoothstep', animated: true }, eds));
    },
    [setEdges]
  );

  // Official reconnectEdge pattern (reactflow.dev/examples/edges/reconnect-edge)
  // plus sync edgesRef for getCanvasData
  const onReconnect = useCallback(
    (oldEdge: Edge, newConnection: Connection) => {
      setEdges((els) => {
        const next = reconnectEdge(oldEdge, newConnection, els);
        edgesRef.current = next;
        return next;
      });
    },
    [setEdges]
  );

  const handleNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node) => { setSelectedNodeId(node.id); },
    []
  );

  const handlePaneClick = useCallback(() => {
    setSelectedNodeId(null);
  }, []);

  const defaultEdgeOptions = useMemo(
    () => ({
      type: 'smoothstep',
      animated: true,
      reconnectable: true,
      interactionWidth: 20,
      markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#b1b1b7' },
      style: { stroke: '#b1b1b7', strokeWidth: 2 },
    }),
    []
  );

  return (
    <>
    <div style={{ display: 'flex', flexDirection: 'row', height: '100%' }}>
      <NodeLibrary />
      <div style={{ flex: 1, height: 'calc(100vh - 64px)', position: 'relative' }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onReconnect={onReconnect}
          onDragOver={onDragOver}
          onDrop={onDrop}
          onNodeClick={handleNodeClick}
          onPaneClick={handlePaneClick}
          nodeTypes={nodeTypes}
          edgesReconnectable={true}
          defaultEdgeOptions={defaultEdgeOptions}
          fitView={false}
          deleteKeyCode={['Backspace', 'Delete']}
          multiSelectionKeyCode="Shift"
          style={{ backgroundColor: '#f5f5f5' }}
        />
      </div>
      <ConfigPanel
        nodes={nodes}
        edges={edges}
        setNodes={setNodes}
        onEdgesChange={onEdgesChange}
        executionId={executionId}
        onViewNodeLogs={onViewNodeLogs}
        onExecuteNode={onExecuteNode}
        selectedNodeId={selectedNodeId}
        onNodeSelect={setSelectedNodeId}
      />
    </div>
    </>
  );
}

export const WorkflowCanvas = forwardRef<{ getCanvasData: () => { nodes: any[]; edges: any[] } }, { initialNodes?: Node[]; initialEdges?: Edge[]; executionId?: number; onViewNodeLogs?: (nodeId: string) => void; onExecuteNode?: (nodeId: string) => void }>((props, ref) => {
  return (
    <ReactFlowProvider>
      <WorkflowCanvasInner ref={ref} initialNodes={props.initialNodes} initialEdges={props.initialEdges} executionId={props.executionId} onViewNodeLogs={props.onViewNodeLogs} onExecuteNode={props.onExecuteNode} />
    </ReactFlowProvider>
  );
});
