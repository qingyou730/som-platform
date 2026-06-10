import React, { useCallback, useMemo, useEffect, useRef } from 'react';
import {
  ReactFlow,
  addEdge,
  useNodesState,
  useEdgesState,
  MarkerType,
  applyEdgeChanges,
  type EdgeChange,
  type Connection,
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

  // Track reconnection state to prevent onConnect from creating duplicate edges
  const pendingReconnectEdgeIdRef = useRef<string | null>(null);
  const isReconnectingRef = useRef(false);

  // Assign imperative getter so parent can read canvas state
  _getCanvasData = useCallback(() => ({ nodes, edges: edgesRef.current }), [nodes]);

  const onConnect = useCallback(
    (connection: any) => {
      // Skip if this is a reconnection — onReconnect will handle it
      if (isReconnectingRef.current) return;

      setEdges((eds) => addEdge({ ...connection, type: 'smoothstep', animated: true }, eds));
    },
    [setEdges],
  );

  const onReconnectStart = useCallback(
    (_event: any, _edge: any, _handleType: any) => {
      isReconnectingRef.current = true;
    },
    [],
  );

  const onReconnect = useCallback(
    (_oldEdge: any, newConnection: any) => {
      // _oldEdge.id 是原始边的 ID，直接用（无需等待 handleEdgesChange）
      if (!_oldEdge?.id) return;
      const oldEdgeId = _oldEdge.id;
      isReconnectingRef.current = false;

      setEdges((eds) => {
        // Remove orphan edges (source=0 or target=0) created by ReactFlow during drag
        const withoutOrphans = eds.filter((e) => e.source !== '0' && e.target !== '0');
        // Remove the original edge
        const withoutOld = withoutOrphans.filter((e) => e.id !== oldEdgeId);
        // Add new edge with original ID, preserving source/target handles
        const next = addEdge(
          {
            ...newConnection,
            id: oldEdgeId,
            type: 'smoothstep',
            animated: true,
            sourceHandle: newConnection.sourceHandle ?? _oldEdge.sourceHandle,
            targetHandle: newConnection.targetHandle ?? _oldEdge.targetHandle,
          },
          withoutOld,
        );
        edgesRef.current = next;
        pendingReconnectEdgeIdRef.current = null;
        return next;
      });
    },
    [setEdges],
  );

  const onReconnectEnd = useCallback(
    (_event: any, _edge: any, _handleType: any, _connectionState: any) => {
      isReconnectingRef.current = false;
    },
    [],
  );

  // handleEdgesChange: intercept 'remove' changes (orphaned edge with source=0 or target=0).
  // onReconnect handles the actual reconnection; we just capture the orphan edge ID here.
  const handleEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      const removeChange = changes.find((c) => c.type === 'remove');
      if (removeChange) {
        const orphanEdgeId = (removeChange as any).id;
        setEdges((eds) => {
          const orphan = eds.find((e) => e.id === orphanEdgeId);
          if (!orphan) return eds;

          const isOrphan = orphan.source === '0' || orphan.target === '0';
          if (!isOrphan) {
            // Real delete — apply normally
            return applyEdgeChanges(changes, eds);
          }

          // Orphan: capture its ID for onReconnect, skip remove
          pendingReconnectEdgeIdRef.current = orphanEdgeId;
          const otherChanges = changes.filter((c) => c.type !== 'remove');
          return otherChanges.length > 0 ? applyEdgeChanges(otherChanges, eds) : eds;
        });
        return;
      }

      setEdges((eds) => applyEdgeChanges(changes, eds));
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
        onEdgesChange={handleEdgesChange}
        onConnect={onConnect}
        onReconnect={onReconnect}
        onReconnectStart={onReconnectStart}
        onReconnectEnd={onReconnectEnd}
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
