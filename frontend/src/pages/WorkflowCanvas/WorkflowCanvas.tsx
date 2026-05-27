import { useCallback, useMemo, forwardRef, useImperativeHandle, useEffect, useRef, useState } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  ConnectionMode,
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
  const { screenToFlowPosition, getNodes } = useReactFlow();

  // plain React state instead of useNodesState/useEdgesState to avoid batch queue conflicts
  const [nodes, setNodes] = useState(initialNodes);
  const [edges, setEdges] = useState(initialEdges);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const edgesRef = useRef(edges);
  useEffect(() => { edgesRef.current = edges; }, [edges]);

  useImperativeHandle(ref, () => ({
    getCanvasData: () => {
      const data = { nodes: getNodes(), edges: edgesRef.current };
      const edgeInfo = data.edges.map((e: any) => `${e.id}:${e.source}→${e.target}${e.sourceHandle ? '('+e.sourceHandle+')' : ''}`);
      console.log('[getCanvasData]', edgeInfo.join(', '));
      return data;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  // sync initialNodes on workflow load
  useEffect(() => {
    setNodes(initialNodes);
  }, [initialNodes]);

  // sync initialEdges on workflow load, preserving reconnectable
  useEffect(() => {
    setEdges(initialEdges.map(e => ({ ...e, reconnectable: true })));
  }, [initialEdges]);

  const onNodesChange = useCallback((changes: any[]) => {
    setNodes((nds) => applyNodeChanges(changes, nds));
  }, []);

  const onEdgesChange = useCallback((changes: any[]) => {
    console.log('[onEdgesChange]', JSON.stringify(changes.map((c: any) => ({type: c.type, id: c.id}))));
    setEdges((eds) => applyEdgeChanges(changes, eds));
  }, []);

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
    [screenToFlowPosition, setNodes]
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      setEdges((eds) => addEdge({ ...connection, type: 'smoothstep', animated: true }, eds));
    },
    []
  );

  const onReconnect = useCallback(
    (oldEdge: Edge, newConnection: Connection) => {
      console.log('[onReconnect] filter+add', JSON.stringify({
        oldId: oldEdge.id, oldSrc: oldEdge.source, oldTgt: oldEdge.target, oldSH: oldEdge.sourceHandle,
        newSrc: newConnection.source, newTgt: newConnection.target, newSH: newConnection.sourceHandle
      }));
      setEdges((prev) => {
        const next = [
          ...prev.filter((e) => e.id !== oldEdge.id),
          {
            ...oldEdge,
            source: newConnection.source!,
            target: newConnection.target!,
            sourceHandle: newConnection.sourceHandle ?? null,
            targetHandle: newConnection.targetHandle ?? null,
          },
        ];
        edgesRef.current = next;
        console.log('[edgesRef] synced to', next.map((e:any) => `${e.id}:${e.source}→${e.target}`).join(', '));
        return next;
      });
    },
    [],
  );

  const handleNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node) => { setSelectedNodeId(node.id); },
    []
  );

  const handlePaneClick = useCallback(() => { setSelectedNodeId(null); }, []);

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
          connectionRadius={60}
          reconnectRadius={5}
          connectionMode={ConnectionMode.Loose}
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
