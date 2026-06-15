import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  MarkerType,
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

let _getCanvasData: (() => { nodes: any[]; edges: any[] }) | null = null;
export function readCanvasData() { return _getCanvasData?.(); }

export default function WorkflowCanvas(props: any) {
  return (
    <ReactFlowProvider>
      <WorkflowCanvasInner {...props} />
    </ReactFlowProvider>
  );
}

function WorkflowCanvasInner({ initialNodes = [], initialEdges = [], executionId, onViewNodeLogs, onExecuteNode }: any) {
  const { screenToFlowPosition } = useReactFlow();

  const [nodes, setNodes] = useState(initialNodes);
  const [edges, setEdges] = useState(initialEdges);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const edgesRef = useRef(edges);
  edgesRef.current = edges;

  _getCanvasData = useCallback(() => ({ nodes, edges: edgesRef.current }), [nodes]);

  // sync initialNodes + initialEdges after save (backend delete+recreate gives new IDs)
  const prevEdgesLen = useRef(0);
  useEffect(() => {
    if (initialEdges.length === 0 && prevEdgesLen.current > 0) return; // refetch loading
    prevEdgesLen.current = initialEdges.length;
    setNodes(initialNodes);
    setEdges(initialEdges.map((e: any) => ({ ...e, reconnectable: true })));
  }, [initialEdges, initialNodes]);

  const onNodesChange = useCallback((changes: any) => {
    setNodes((nds: any) => applyNodeChanges(changes, nds));
  }, []);

  const onEdgesChange = useCallback((changes: any) => {
    setEdges((eds: any) => applyEdgeChanges(changes, eds));
  }, []);

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      const data = event.dataTransfer.getData('application/reactflow');
      if (!data || !screenToFlowPosition) return;
      const { type, label } = JSON.parse(data);
      const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      setNodes((nds: any) => nds.concat([{
        id: `node_${Date.now()}`,
        type,
        position,
        data: { label, ...(type === 'condition' ? { expression: '' } : {}) },
      }]));
    },
    [screenToFlowPosition, setNodes]
  );

  const onConnect = useCallback((connection: any) => {
    setEdges((eds: any) => addEdge({ ...connection, type: 'smoothstep', animated: true }, eds));
  }, []);

  const onReconnect = useCallback((oldEdge: any, newConnection: any) => {
    setEdges((prev: any[]) => {
      const withoutOld = prev.filter((e: any) => e.id !== oldEdge.id);
      const next = addEdge(
        { ...newConnection, type: 'smoothstep', animated: true, reconnectable: true },
        withoutOld,
      );
      edgesRef.current = next;
      return next;
    });
  }, []);

  const handleNodeClick = useCallback(
    (_event: React.MouseEvent, node: any) => { setSelectedNodeId(node.id); },
    []
  );

  const handlePaneClick = useCallback(() => { setSelectedNodeId(null); }, []);

  const defaultEdgeOptions = {
    type: 'smoothstep',
    animated: true,
    reconnectable: true,
    interactionWidth: 20,
    markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: '#b1b1b7' },
    style: { stroke: '#b1b1b7', strokeWidth: 2 },
  };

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
          style={{ backgroundColor: '#f8fafc' }}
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
