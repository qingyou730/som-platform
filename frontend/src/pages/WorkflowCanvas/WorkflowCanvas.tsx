import React, { useCallback, useEffect, useState } from 'react';
import {
  ReactFlow,
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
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

let _getCanvasData: (() => { nodes: any[]; edges: any[] }) | null = null;
export function readCanvasData() { return _getCanvasData?.(); }

export default function WorkflowCanvas({ initialNodes = [], initialEdges = [], executionId, onViewNodeLogs, onExecuteNode }: any) {
  const [nodes, setNodes] = useState(initialNodes);
  const [edges, setEdges] = useState(initialEdges);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // edgesRef is updated synchronously via setEdges — NO useEffect needed
  const edgesRef = useRef(edges);
  edgesRef.current = edges;

  _getCanvasData = useCallback(() => ({ nodes, edges: edgesRef.current }), []);

  // sync initialEdges after save
  useEffect(() => {
    setEdges(initialEdges.map((e: any) => ({ ...e, reconnectable: true })));
  }, [initialEdges]);

  const onNodesChange = useCallback((changes: any) => {
    setNodes((nds: any) => applyNodeChanges(changes, nds));
  }, []);

  const onEdgesChange = useCallback((changes: any) => {
    setEdges((eds: any) => applyEdgeChanges(changes, eds));
  }, []);

  const onConnect = useCallback((connection: any) => {
    setEdges((eds: any) => addEdge({ ...connection, type: 'smoothstep', animated: true }, eds));
  }, []);

  // Use plain useState — setEdges is SYNCHRONOUS, no batch queue
  // edgesRef is the useState value itself (updated immediately on next render)
  const onReconnect = useCallback((oldEdge: any, newConnection: any) => {
    setEdges((prev: any[]) => {
      const withoutOld = prev.filter((e: any) => e.id !== oldEdge.id);
      return addEdge(
        { ...newConnection, type: 'smoothstep', animated: true, reconnectable: true },
        withoutOld,
      );
    });
  }, []);

  const defaultEdgeOptions = {
    type: 'smoothstep',
    animated: true,
    reconnectable: true,
    interactionWidth: 20,
    markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#b1b1b7' },
    style: { stroke: '#b1b1b7', strokeWidth: 2 },
  };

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
