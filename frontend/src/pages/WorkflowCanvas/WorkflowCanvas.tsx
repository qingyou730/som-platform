import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  const edgesRef = useRef(edges);
  edgesRef.current = edges;

  _getCanvasData = useCallback(() => {
    const data = { nodes, edges: edgesRef.current };
    console.log('[savedata]', JSON.stringify(data.edges.map((e: any) => `${e.id}:${e.source}→${e.target}`)));
    return data;
  }, []);

  // sync initialEdges after save
  useEffect(() => {
    setEdges(initialEdges.map((e: any) => ({ ...e, reconnectable: true })));
  }, [initialEdges]);

  const onNodesChange = useCallback((changes: any) => {
    setNodes((nds: any) => applyNodeChanges(changes, nds));
  }, []);

  const onEdgesChange = useCallback((changes: any) => {
    console.log('[edgesChange]', JSON.stringify(changes.map((c: any) => ({type: c.type, id: c.id, item: c.item ? {src: c.item.source, tgt: c.item.target} : undefined}))));
    setEdges((eds: any) => applyEdgeChanges(changes, eds));
  }, []);

  const onConnect = useCallback((connection: any) => {
    setEdges((eds: any) => addEdge({ ...connection, type: 'smoothstep', animated: true }, eds));
  }, []);

  const onReconnect = useCallback((oldEdge: any, newConnection: any) => {
    console.log('[reconnect]', JSON.stringify({
      oldId: oldEdge.id, oldSrc: oldEdge.source, oldTgt: oldEdge.target, oldSH: oldEdge.sourceHandle,
      newSrc: newConnection.source, newTgt: newConnection.target, newSH: newConnection.sourceHandle,
    }));
    setEdges((prev: any[]) => {
      const withoutOld = prev.filter((e: any) => e.id !== oldEdge.id);
      const next = addEdge(
        { ...newConnection, type: 'smoothstep', animated: true, reconnectable: true },
        withoutOld,
      );
      console.log('[reconnect->done]', JSON.stringify(next.map((e: any) => `${e.id}:${e.source}→${e.target}`)));
      edgesRef.current = next;
      return next;
    });
  }, []);

  const onReconnectStart = useCallback((_event: any, _edge: any, handleType: any) => {
    console.log('[reconnectStart]', JSON.stringify({edgeId: _edge?.id, handleType}));
  }, []);

  const onReconnectEnd = useCallback((_event: any, _edge: any, handleType: any, connectionState: any) => {
    console.log('[reconnectEnd]', JSON.stringify({edgeId: _edge?.id, handleType, state: connectionState ? 'valid' : 'invalid'}));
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
        onReconnectStart={onReconnectStart}
        onReconnectEnd={onReconnectEnd}
        nodeTypes={nodeTypes}
        edgesReconnectable={true}
        connectionMode="loose"
        reconnectRadius={100}
        connectionRadius={60}
        defaultEdgeOptions={defaultEdgeOptions}
        fitView={false}
        deleteKeyCode={['Backspace', 'Delete']}
        multiSelectionKeyCode="Shift"
        style={{ backgroundColor: '#f5f5f5' }}
      />
    </div>
  );
}
