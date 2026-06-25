import { useCallback } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useEdgesState,
  reconnectEdge,
  addEdge,
} from '@xyflow/react';
import type { Connection, Edge, Node } from '@xyflow/react';
import { ShellScriptNode } from './WorkflowCanvas/nodes/ShellScriptNode';
import { ConditionNode } from './WorkflowCanvas/nodes/ConditionNode';

const nodeTypes = {
  shellScript: ShellScriptNode,
  condition: ConditionNode,
};

const initialNodes: Node[] = [
  { id: 'a', type: 'shellScript', position: { x: 50, y: 200 }, data: { label: 'A' } },
  { id: 'b', type: 'condition', position: { x: 350, y: 200 }, data: { label: 'B', expression: 'true' } },
  { id: 'c', type: 'shellScript', position: { x: 650, y: 200 }, data: { label: 'C' } },
];

const initialEdges: Edge[] = [
  { id: 'a-b', source: 'a', target: 'b', type: 'smoothstep', animated: true },
  { id: 'b-c', source: 'b', target: 'c', type: 'smoothstep', animated: true },
];

export default function TestReconnect() {
  const [nodes, , onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  const onConnect = useCallback(
    (params: Connection) => setEdges((els) => addEdge(params, els)),
    [setEdges],
  );

  const onReconnect = useCallback(
    (oldEdge: Edge, newConnection: Connection) => {
      console.log('[TEST onReconnect]', JSON.stringify({
        oldId: oldEdge.id, oldSrc: oldEdge.source, oldTgt: oldEdge.target,
        newSrc: newConnection.source, newTgt: newConnection.target,
        sourceHandle: newConnection.sourceHandle,
      }));
      setEdges((els) => reconnectEdge(oldEdge, newConnection, els));
    },
    [setEdges],
  );

  return (
    <div style={{ height: 500, width: '100%' }}>
      <ReactFlowProvider>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onReconnect={onReconnect}
          edgesReconnectable={true}
          nodeTypes={nodeTypes}
          fitView
        />
      </ReactFlowProvider>
    </div>
  );
}
