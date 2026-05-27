import { useCallback, useMemo, forwardRef, useImperativeHandle, useEffect, useRef, useState } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useStoreApi,
  addEdge,
  useNodesState,
  useEdgesState,
  MarkerType,
  type Connection,
  type Edge,
  type Node,
  type OnConnect,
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
  const store = useStoreApi();

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialEdges);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // edgesRef is updated synchronously in onReconnect, so getCanvasData always has the latest
  const edgesRef = useRef(edges);
  useEffect(() => { edgesRef.current = edges; }, [edges]);

  useImperativeHandle(ref, () => ({
    getCanvasData: () => ({ nodes: getNodes(), edges: edgesRef.current }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  // sync initialNodes for execution-status updates
  const prevInitialNodesJson = useRef('');
  const initialNodesJson = JSON.stringify(
    initialNodes.map((n) => ({ id: n.id, data: n.data, position: n.position }))
  );
  useEffect(() => {
    if (prevInitialNodesJson.current === '') {
      prevInitialNodesJson.current = initialNodesJson;
      return;
    }
    if (initialNodesJson !== prevInitialNodesJson.current) {
      prevInitialNodesJson.current = initialNodesJson;
      setNodes(initialNodes);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialNodesJson, initialNodes, setNodes]);

  // sync initialEdges after save (backend delete+recreate gives new IDs)
  const prevInitialEdgesJson = useRef('');
  const initialEdgesJson = JSON.stringify(
    initialEdges.map((e) => ({ id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle }))
  );
  useEffect(() => {
    if (prevInitialEdgesJson.current === '') {
      prevInitialEdgesJson.current = initialEdgesJson;
      return;
    }
    if (initialEdgesJson !== prevInitialEdgesJson.current) {
      prevInitialEdgesJson.current = initialEdgesJson;
      setEdges(initialEdges.map(e => ({ ...e, reconnectable: true })));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEdgesJson, initialEdges, setEdges]);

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

  const onConnect: OnConnect = useCallback(
    (connection: Connection) => {
      setEdges((eds) =>
        addEdge({ ...connection, type: 'smoothstep', animated: true }, eds)
      );
    },
    [setEdges]
  );

  // ReactFlow fires onEdgesChange (async batch queue) before onReconnect.
  // The batch queue flushes AFTER our synchronous store.setState, overwriting it.
  // Using setTimeout(0) ensures our update runs after the batch queue has flushed.
  const onReconnect = useCallback(
    (oldEdge: Edge, newConnection: Connection) => {
      console.log('[onReconnect]', JSON.stringify({
        oldId: oldEdge.id, oldSrc: oldEdge.source, oldTgt: oldEdge.target,
        oldSH: oldEdge.sourceHandle,
        newSrc: newConnection.source, newTgt: newConnection.target,
        newSH: newConnection.sourceHandle
      }));
      setTimeout(() => {
        store.setState((s: any) => ({
          edges: s.edges.map((e: Edge) =>
            e.id === oldEdge.id
              ? { ...e, source: newConnection.source!, target: newConnection.target!, sourceHandle: newConnection.sourceHandle ?? null }
              : e,
          ),
        }));
      }, 0);
    },
    [store],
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
      active: { stroke: '#1677ff', strokeWidth: 2 },
      selected: { stroke: '#1677ff', strokeWidth: 3 },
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
          connectionRadius={30}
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
