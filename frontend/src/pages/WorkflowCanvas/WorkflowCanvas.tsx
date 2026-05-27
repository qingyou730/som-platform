import React, { useCallback, useMemo, useEffect, useRef } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  reconnectEdge,
  useNodesState,
  useEdgesState,
  MarkerType,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ShellScriptNode } from './nodes/ShellScriptNode';
import { ConditionNode } from './nodes/ConditionNode';
import { ApprovalNode } from './nodes/ApprovalNode';

const nodeTypes = {
  shellScript: ShellScriptNode,
  condition: ConditionNode,
  approval: ApprovalNode,
};

// canvas state ref for parent to read via imperative handle
let _getCanvasData: (() => { nodes: any[]; edges: any[] }) | null = null;
export function readCanvasData() { return _getCanvasData?.(); }

export default function WorkflowCanvas({ initialNodes = [], initialEdges = [], executionId, onViewNodeLogs, onExecuteNode }: {
  initialNodes?: any[];
  initialEdges?: any[];
  executionId?: number;
  onViewNodeLogs?: (nodeId: string) => void;
  onExecuteNode?: (nodeId: string) => void;
}) {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [selectedNodeId, setSelectedNodeId] = React.useState<string | null>(null);

  const edgesRef = useRef(edges);
  useEffect(() => { edgesRef.current = edges; }, [edges]);

  // sync initialEdges after save
  useEffect(() => {
    setEdges(initialEdges.map((e: any) => ({ ...e, reconnectable: true })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEdges]);

  _getCanvasData = useCallback(() => ({ nodes, edges: edgesRef.current }), [nodes]);

  const onConnect = useCallback(
    (connection: any) => setEdges((els: any) => addEdge({ ...connection, type: 'smoothstep', animated: true }, els)),
    [setEdges],
  );

  const onReconnect = useCallback(
    (oldEdge: any, newConnection: any) => {
      setEdges((els: any) => {
        const next = reconnectEdge(oldEdge, newConnection, els);
        edgesRef.current = next;
        return next;
      });
    },
    [setEdges],
  );

  const defaultEdgeOptions = useMemo(
    () => ({
      type: 'smoothstep',
      animated: true,
      reconnectable: true,
      interactionWidth: 20,
      markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#b1b1b7' },
      style: { stroke: '#b1b1b7', strokeWidth: 2 },
    }),
    [],
  );

  return (
    <div style={{ width: '100%', height: '100%' }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onReconnect={onReconnect}
        nodeTypes={nodeTypes}
        edgesReconnectable={true}
        defaultEdgeOptions={defaultEdgeOptions}
        fitView={false}
        deleteKeyCode={['Backspace', 'Delete']}
        multiSelectionKeyCode="Shift"
        style={{ backgroundColor: '#f5f5f5' }}
      />
    </div>
  );
}
