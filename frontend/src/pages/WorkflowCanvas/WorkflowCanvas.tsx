import { useCallback, useMemo, forwardRef, useImperativeHandle, useEffect, useRef, useState } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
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
  onExecuteNode?: (nodeId: string) => void;
}

function WorkflowCanvasInner({ ref, initialNodes = [], initialEdges = [], executionId, onViewNodeLogs, onExecuteNode }: WorkflowCanvasInnerProps) {
  const { screenToFlowPosition } = useReactFlow();

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialEdges);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // Refs that always track latest state — getCanvasData uses these to avoid
  // reading stale state before React commits a setEdges/setNodes call
  const latestNodesRef = useRef(nodes);
  const latestEdgesRef = useRef(edges);
  latestNodesRef.current = nodes;
  latestEdgesRef.current = edges;

  useImperativeHandle(ref, () => ({
    getCanvasData: () => ({ nodes: latestNodesRef.current, edges: latestEdgesRef.current }),
  }), [latestNodesRef, latestEdgesRef]);

  // Sync initialNodes changes to internal state (for execution status updates)
  const prevInitialNodesJson = useRef('');
  const initialNodesJson = JSON.stringify(
    initialNodes.map((n) => ({
      id: n.id,
      data: n.data,
      position: n.position,
    }))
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

  // Sync initialEdges when node IDs change after save (delete+recreate in backend)
  // Does NOT overwrite user reconnections because getCanvasData now uses refs
  const prevInitialEdgesJson = useRef('');
  const initialEdgesJson = JSON.stringify(
    initialEdges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle,
    }))
  );
  useEffect(() => {
    if (prevInitialEdgesJson.current === '') {
      prevInitialEdgesJson.current = initialEdgesJson;
      return;
    }
    if (initialEdgesJson !== prevInitialEdgesJson.current) {
      prevInitialEdgesJson.current = initialEdgesJson;
      setEdges(initialEdges);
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
          parameters: '',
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

  const onReconnect = useCallback(
    (oldEdge: Edge, newConnection: Connection) => {
      setEdges((eds) =>
        eds.map((edge) => {
          if (edge.id === oldEdge.id) {
            return {
              ...edge,
              source: newConnection.source,
              target: newConnection.target,
              sourceHandle: newConnection.sourceHandle,
              targetHandle: newConnection.targetHandle,
            };
          }
          return edge;
        })
      );
    },
    [setEdges]
  );

  const handleNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      setSelectedNodeId(node.id);
    },
    []
  );

  const handlePaneClick = useCallback(
    () => {
      setSelectedNodeId(null);
    },
    []
  );

  const defaultEdgeOptions = useMemo(
    () => ({
      type: 'smoothstep',
      animated: true,
      reconnectable: true,
      interactionWidth: 20,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 20,
        height: 20,
        color: '#b1b1b7',
      },
      style: { stroke: '#b1b1b7', strokeWidth: 2 },
      active: { stroke: '#1677ff', strokeWidth: 2 },
      selected: { stroke: '#1677ff', strokeWidth: 3 },
    }),
    []
  );

  return (
    <>
      <style>{`
        .workflow-handle:hover {
          transform: scale(1.5) !important;
          box-shadow: 0 0 8px rgba(22, 119, 255, 0.6) !important;
          z-index: 10 !important;
        }
        .workflow-handle {
          opacity: 0.7;
        }
        .workflow-handle:hover,
        .react-flow__node.selected .workflow-handle {
          opacity: 1;
        }
        .react-flow__edge-path {
          cursor: pointer;
        }
        .react-flow__edge:hover .react-flow__edge-path {
          stroke: #1677ff !important;
          stroke-width: 3 !important;
        }
        .react-flow__edge.selected .react-flow__edge-path {
          stroke: #1677ff !important;
          stroke-width: 3 !important;
          stroke-dasharray: 5 3;
        }
      `}</style>
      <div style={{ display: 'flex', height: 'calc(100vh - 64px)', width: '100%' }}>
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
          isValidConnection={isValidSerialConnection}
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

WorkflowCanvas.displayName = 'WorkflowCanvas';
